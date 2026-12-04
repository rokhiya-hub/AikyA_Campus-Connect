const { HttpError } = require("../../middleware/errors");
const { runWithTransaction } = require("./transactionHelper");
const { emitProjectNotifications, studentRecipients, facultyRecipient } = require("./projectNotifications");
const { persistUploadedFiles, removeUploadedFiles, resolveStoredFile } = require("./fileStorage");

function mapById(rows) {
  return new Map((rows || []).map((row) => [String(row._id), row]));
}

function createWorkflowService({ models, academic }) {
  const {
    Student,
    Faculty,
    Subject,
    ClassSection,
    SubjectAssignment,
    ProblemStatement,
    ProjectTeam,
    TeamMember,
    TeamInvitation,
    TeamProblemSelection,
    ProjectSubmission,
    FacultyFeedback,
    ConsultationRequest,
    ReviewConfig,
    ReviewEvaluation,
    ReviewSchedule,
    StudentMark,
  } = models;

  async function teamSizeBounds(assignment, problemStatement) {
    return {
      minSize: problemStatement?.minTeamSize ?? assignment.defaultMinTeamSize ?? 1,
      maxSize: problemStatement?.maxTeamSize ?? assignment.defaultMaxTeamSize ?? 5,
    };
  }

  async function nextTeamCode(assignment, subject) {
    const existing = await ProjectTeam.find({ subjectAssignmentId: assignment._id }).maxTimeMS(3000);
    const prefix = `PRJ-${(subject?.code || "GEN").replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 8)}`;
    let seq = existing.length + 1;
    const used = new Set(existing.map((t) => t.teamCode));
    while (used.has(`${prefix}-${String(seq).padStart(2, "0")}`)) seq += 1;
    return `${prefix}-${String(seq).padStart(2, "0")}`;
  }

  async function teamMemberStudentIds(teamId, session = null) {
    const rows = await TeamMember.find({ teamId, status: "active" }).session(session).maxTimeMS(2000);
    return rows.map((r) => String(r.studentId));
  }

  async function enrichTeam(team, context = {}) {
    const raw = typeof team.toObject === "function" ? team.toObject() : team;
    const [members, invitations, selections, submissions, feedback, consultations, evals, schedules, ps, subj, cls, fac] = await Promise.all([
      TeamMember.find({ teamId: raw._id, status: "active" }).maxTimeMS(2000),
      TeamInvitation.find({ teamId: raw._id }).sort({ createdAt: -1 }).maxTimeMS(2000),
      TeamProblemSelection.find({ teamId: raw._id }).sort({ createdAt: -1 }).maxTimeMS(2000),
      ProjectSubmission.find({ teamId: raw._id }).sort({ version: -1 }).maxTimeMS(2000),
      FacultyFeedback.find({ teamId: raw._id }).sort({ createdAt: -1 }).maxTimeMS(2000),
      ConsultationRequest.find({ teamId: raw._id }).sort({ createdAt: -1 }).maxTimeMS(2000),
      ReviewEvaluation.find({ teamId: raw._id }).sort({ stage: 1 }).maxTimeMS(2000),
      ReviewSchedule.find({ teamId: raw._id }).sort({ stage: 1, date: 1 }).maxTimeMS(2000),
      raw.problemStatementId ? ProblemStatement.findById(raw.problemStatementId).maxTimeMS(2000) : null,
      context.subject || Subject.findById(raw.subjectId).maxTimeMS(2000),
      context.classSection || ClassSection.findById(raw.classSectionId).maxTimeMS(2000),
      context.faculty || Faculty.findById(raw.facultyId).maxTimeMS(2000),
    ]);

    const studentIds = [...new Set([
      ...members.map((m) => String(m.studentId)),
      ...invitations.map((i) => String(i.inviteeId)),
      ...invitations.map((i) => String(i.inviterId)),
      String(raw.leaderId),
    ])];
    const students = studentIds.length ? await Student.find({ classSectionId: raw.classSectionId }).maxTimeMS(3000) : [];
    const stuMap = mapById(students);

    const enrichedMembers = members.map((m) => {
      const stu = stuMap.get(String(m.studentId));
      return {
        _id: m._id,
        studentId: m.studentId,
        role: m.role,
        joinedAt: m.joinedAt,
        name: stu?.name || "Student",
        rollNumber: stu?.rollNumber || "",
        email: stu?.email || "",
      };
    });

    const enrichedInvites = invitations.map((inv) => ({
      _id: inv._id,
      teamId: inv.teamId,
      inviterId: inv.inviterId,
      inviteeId: inv.inviteeId,
      inviterName: stuMap.get(String(inv.inviterId))?.name || "Student",
      inviteeName: stuMap.get(String(inv.inviteeId))?.name || "Student",
      inviteeRollNumber: stuMap.get(String(inv.inviteeId))?.rollNumber || "",
      message: inv.message || "",
      status: inv.status,
      respondedAt: inv.respondedAt,
      createdAt: inv.createdAt,
    }));

    return {
      ...raw,
      subject: subj ? { _id: subj._id, code: subj.code, name: subj.name } : null,
      classSection: cls ? { _id: cls._id, label: cls.label, section: cls.section, program: cls.program, yearOfStudy: cls.yearOfStudy } : null,
      faculty: fac ? { _id: fac._id, name: fac.name, designation: fac.designation } : null,
      leader: stuMap.get(String(raw.leaderId)) ? { _id: raw.leaderId, name: stuMap.get(String(raw.leaderId)).name, rollNumber: stuMap.get(String(raw.leaderId)).rollNumber } : null,
      problemStatement: ps ? (typeof ps.toObject === "function" ? ps.toObject() : ps) : null,
      members: enrichedMembers,
      invitations: enrichedInvites,
      selectionHistory: selections,
      submissions,
      feedback,
      consultations,
      evaluations: evals,
      schedules,
    };
  }

  async function getFacultyDashboard(principal) {
    const assignments = await SubjectAssignment.find({ facultyId: principal.sub }).sort({ createdAt: -1 }).maxTimeMS(3000);
    const enriched = await academic.enrichAssignments(assignments);
    const classIds = new Set(assignments.map((a) => String(a.classSectionId)));

    const totalTeams = enriched.reduce((sum, a) => sum + a.stats.teamCount, 0);
    const activeProjects = enriched.reduce((sum, a) => sum + a.stats.activeProjects, 0);
    const pendingReviews = enriched.reduce((sum, a) => sum + a.stats.pendingReviews, 0);
    const completedReviews = enriched.reduce((sum, a) => sum + a.stats.completedReviews, 0);
    const pendingEvaluations = enriched.reduce((sum, a) => sum + a.stats.pendingEvaluations, 0);

    return {
      cards: {
        assignedSubjects: enriched.length,
        assignedClasses: classIds.size,
        totalStudentTeams: totalTeams,
        activeProjects,
        pendingReviews,
        completedReviews,
        pendingEvaluations,
      },
      assignments: enriched,
    };
  }

  async function getStudentDashboard(principal) {
    const student = await Student.findById(principal.sub).maxTimeMS(2000);
    if (!student || student.status !== "active") throw new HttpError(403, "Active student account required");

    const assignments = await SubjectAssignment.find({ classSectionId: student.classSectionId, status: "active" }).maxTimeMS(3000);
    const enrichedAssignments = await academic.enrichAssignments(assignments);
    const assignmentIds = new Set(assignments.map((a) => String(a._id)));

    const [memberships, incomingInvites, teams, marks, configs, classSection] = await Promise.all([
      TeamMember.find({ studentId: student._id, status: "active" }).maxTimeMS(2000),
      TeamInvitation.find({ inviteeId: student._id, status: "pending" }).sort({ createdAt: -1 }).maxTimeMS(2000),
      ProjectTeam.find({ classSectionId: student.classSectionId }).maxTimeMS(3000),
      StudentMark.find({ studentId: student._id, status: "published" }).maxTimeMS(2000),
      ReviewConfig.find({}).maxTimeMS(3000),
      ClassSection.findById(student.classSectionId).maxTimeMS(2000),
    ]);

    const myTeamIds = new Set(memberships.map((m) => String(m.teamId)));
    const myTeamsRaw = teams.filter((t) => myTeamIds.has(String(t._id)) && assignmentIds.has(String(t.subjectAssignmentId)));
    const myTeams = await Promise.all(myTeamsRaw.map((t) => enrichTeam(t)));

    // Enrich invitations with team & subject info
    const teamMap = mapById(teams);
    const assignMap = mapById(enrichedAssignments);
    const classmates = await Student.find({ classSectionId: student.classSectionId }).maxTimeMS(3000);
    const classmateMap = mapById(classmates);

    const enrichedInvites = incomingInvites
      .filter((inv) => assignmentIds.has(String(inv.subjectAssignmentId)))
      .map((inv) => {
        const team = teamMap.get(String(inv.teamId));
        const assign = assignMap.get(String(inv.subjectAssignmentId));
        return {
          _id: inv._id,
          teamId: inv.teamId,
          teamName: team?.name || "Team",
          teamCode: team?.teamCode || "",
          subjectAssignmentId: inv.subjectAssignmentId,
          subjectName: assign?.subject?.name || "Subject",
          subjectCode: assign?.subject?.code || "",
          inviterName: classmateMap.get(String(inv.inviterId))?.name || "Classmate",
          inviterRollNumber: classmateMap.get(String(inv.inviterId))?.rollNumber || "",
          message: inv.message || "",
          createdAt: inv.createdAt,
        };
      });

    // Upcoming reviews for student's teams
    const teamSchedules = await ReviewSchedule.find({ status: "scheduled" }).sort({ date: 1, startTime: 1 }).maxTimeMS(3000);
    const myUpcomingReviews = teamSchedules.filter((s) => myTeamIds.has(String(s.teamId)));

    // Released marks strictly for this student
    const marksByTeam = new Map();
    for (const m of marks) {
      const key = String(m.teamId);
      if (!marksByTeam.has(key)) marksByTeam.set(key, []);
      marksByTeam.get(key).push(m);
    }

    const myMarksSummary = myTeams.map((team) => {
      const assignConfigs = configs.filter((c) => String(c.subjectAssignmentId) === String(team.subjectAssignmentId));
      const stageRows = [1, 2, 3].map((stage) => {
        const released = (marksByTeam.get(String(team._id)) || []).find((m) => m.stage === stage);
        const cfg = assignConfigs.find((c) => c.stage === stage);
        const defaultMax = stage === 1 ? 20 : stage === 2 ? 30 : 50;
        const maxMarks = released?.maxMarks || cfg?.maxMarks || defaultMax;
        return {
          stage,
          title: cfg?.title || `Review ${stage}`,
          obtainedMarks: released ? released.obtainedMarks : null,
          maxMarks,
          status: released ? "Released" : "Not Released",
          remarks: released?.remarks || "",
          publishedAt: released?.publishedAt || null,
          criteriaBreakdown: released?.criteriaBreakdown || [],
        };
      });
      const totalObtained = stageRows.reduce((sum, r) => sum + (r.obtainedMarks ?? 0), 0);
      const releasedMax = stageRows.reduce((sum, r) => sum + (r.obtainedMarks != null ? r.maxMarks : 0), 0);
      const totalPossibleMax = stageRows.reduce((sum, r) => sum + r.maxMarks, 0);
      return {
        teamId: team._id,
        teamCode: team.teamCode,
        teamName: team.name,
        subjectAssignmentId: team.subjectAssignmentId,
        subjectName: team.subject?.name || "",
        subjectCode: team.subject?.code || "",
        stages: stageRows,
        totalObtained,
        releasedMax,
        totalPossibleMax,
        percentage: releasedMax > 0 ? Number(((totalObtained / releasedMax) * 100).toFixed(1)) : null,
      };
    });

    return {
      student: {
        ...student.toJSON(),
        classSectionLabel: classSection?.label || "",
      },
      cards: {
        mySubjects: enrichedAssignments.length,
        myTeams: myTeams.length,
        activeProjects: myTeams.filter((t) => t.status === "approved").length,
        upcomingReviews: myUpcomingReviews.length,
      },
      subjects: enrichedAssignments,
      teams: myTeams,
      invitations: enrichedInvites,
      upcomingReviews: myUpcomingReviews,
      marksSummary: myMarksSummary,
    };
  }

  async function getAssignmentWorkspace(principal, assignmentId) {
    let ctx;
    const isStudent = principal.role === "student";
    if (isStudent) {
      ctx = await academic.assertStudentAssignmentAccess(principal, assignmentId);
    } else {
      ctx = await academic.assertAssignmentFacultyAccess(principal, assignmentId, { allowCoordinatorRead: true });
    }

    const { assignment, subject, classSection, department, academicYear, semester, faculty } = ctx;

    const [statements, allTeams, allMembers, students, configs, schedules, evals] = await Promise.all([
      ProblemStatement.find({ subjectAssignmentId: assignment._id }).sort({ createdAt: -1 }).maxTimeMS(3000),
      ProjectTeam.find({ subjectAssignmentId: assignment._id }).sort({ createdAt: -1 }).maxTimeMS(3000),
      TeamMember.find({ subjectAssignmentId: assignment._id, status: "active" }).maxTimeMS(3000),
      Student.find({ classSectionId: assignment.classSectionId, status: "active" }).sort({ rollNumber: 1 }).maxTimeMS(3000),
      ReviewConfig.find({ subjectAssignmentId: assignment._id }).sort({ stage: 1 }).maxTimeMS(2000),
      ReviewSchedule.find({ subjectAssignmentId: assignment._id }).sort({ stage: 1, date: 1, startTime: 1 }).maxTimeMS(3000),
      ReviewEvaluation.find({ subjectAssignmentId: assignment._id }).maxTimeMS(3000),
    ]);

    const selectedCountByPs = new Map();
    for (const team of allTeams) {
      if (team.problemStatementId) {
        const key = String(team.problemStatementId);
        selectedCountByPs.set(key, (selectedCountByPs.get(key) || 0) + 1);
      }
    }

    const visibleStatements = (isStudent ? statements.filter((ps) => ps.status === "published") : statements).map((ps) => {
      const raw = typeof ps.toObject === "function" ? ps.toObject() : ps;
      return {
        ...raw,
        selectedTeamCount: selectedCountByPs.get(String(raw._id)) || 0,
        facultyName: faculty?.name || "",
      };
    });

    const teamedStudentIds = new Set(allMembers.map((m) => String(m.studentId)));
    const classmates = students.map((s) => ({
      _id: s._id,
      rollNumber: s.rollNumber,
      name: s.name,
      email: s.email,
      alreadyInTeam: teamedStudentIds.has(String(s._id)),
    }));

    if (isStudent) {
      const myMembership = allMembers.find((m) => String(m.studentId) === String(ctx.student._id));
      const myTeamRaw = myMembership ? allTeams.find((t) => String(t._id) === String(myMembership.teamId)) : null;
      const myTeam = myTeamRaw ? await enrichTeam(myTeamRaw, { subject, classSection, faculty }) : null;
      const myInvites = await TeamInvitation.find({
        subjectAssignmentId: assignment._id,
        inviteeId: ctx.student._id,
        status: "pending",
      }).maxTimeMS(2000);
      const teamMap = mapById(allTeams);
      const stuMap = mapById(students);

      return {
        assignment,
        subject,
        classSection,
        department,
        academicYear,
        semester,
        faculty: faculty ? { _id: faculty._id, name: faculty.name, designation: faculty.designation } : null,
        problemStatements: visibleStatements,
        classmates,
        myTeam,
        incomingInvitations: myInvites.map((inv) => ({
          _id: inv._id,
          teamId: inv.teamId,
          teamName: teamMap.get(String(inv.teamId))?.name || "Team",
          teamCode: teamMap.get(String(inv.teamId))?.teamCode || "",
          inviterName: stuMap.get(String(inv.inviterId))?.name || "Classmate",
          message: inv.message || "",
          createdAt: inv.createdAt,
        })),
        reviewConfigs: configs,
        openSlots: schedules.filter((s) => s.status === "available" || (myTeam && String(s.teamId) === String(myTeam._id))),
      };
    }

    const teams = await Promise.all(allTeams.map((t) => enrichTeam(t, { subject, classSection, faculty })));
    const marks = await StudentMark.find({ subjectAssignmentId: assignment._id }).maxTimeMS(3000);

    return {
      assignment,
      subject,
      classSection,
      department,
      academicYear,
      semester,
      faculty: faculty ? { _id: faculty._id, name: faculty.name, designation: faculty.designation } : null,
      problemStatements: visibleStatements,
      students: classmates,
      teams,
      reviewConfigs: configs,
      schedules,
      evaluations: evals,
      marks,
    };
  }

  async function createProblemStatement(principal, body) {
    const { assignment } = await academic.assertAssignmentFacultyAccess(principal, body.subjectAssignmentId);
    if (body.minTeamSize > body.maxTeamSize) {
      throw new HttpError(400, "Minimum team size cannot exceed maximum team size");
    }
    const ps = await ProblemStatement.create({
      ...body,
      facultyId: assignment.facultyId,
      subjectId: assignment.subjectId,
      classSectionId: assignment.classSectionId,
      submissionDeadline: new Date(body.submissionDeadline),
      publishedAt: body.status === "published" ? new Date() : undefined,
      createdBy: principal.sub,
    });
    if (ps.status === "published") {
      const students = await Student.find({ classSectionId: assignment.classSectionId, status: "active" }).maxTimeMS(3000);
      await emitProjectNotifications(models, {
        title: `New problem statement: ${ps.title}`,
        body: `Published for your class. Submission deadline: ${new Date(ps.submissionDeadline).toLocaleDateString("en-IN")}.`,
        recipients: studentRecipients(students.map((s) => s._id)),
        occursAt: ps.submissionDeadline,
        createdBy: principal.sub,
      });
    }
    return ps;
  }

  async function updateProblemStatement(principal, psId, changes) {
    const ps = await ProblemStatement.findById(psId).maxTimeMS(2000);
    if (!ps) throw new HttpError(404, "Problem statement not found");
    const { assignment } = await academic.assertAssignmentFacultyAccess(principal, ps.subjectAssignmentId);

    const prevStatus = ps.status;
    if (changes.submissionDeadline) changes.submissionDeadline = new Date(changes.submissionDeadline);
    ps.set(changes);
    if (ps.minTeamSize > ps.maxTeamSize) {
      throw new HttpError(400, "Minimum team size cannot exceed maximum team size");
    }
    if (prevStatus !== "published" && ps.status === "published") {
      ps.publishedAt = new Date();
    }
    await ps.save();

    if (prevStatus !== "published" && ps.status === "published") {
      const students = await Student.find({ classSectionId: assignment.classSectionId, status: "active" }).maxTimeMS(3000);
      await emitProjectNotifications(models, {
        title: `Problem statement published: ${ps.title}`,
        body: `Your faculty published a project problem statement for your subject.`,
        recipients: studentRecipients(students.map((s) => s._id)),
        occursAt: ps.submissionDeadline,
        createdBy: principal.sub,
      });
    }
    return ps;
  }

  async function deleteProblemStatement(principal, psId) {
    const ps = await ProblemStatement.findById(psId).maxTimeMS(2000);
    if (!ps) throw new HttpError(404, "Problem statement not found");
    await academic.assertAssignmentFacultyAccess(principal, ps.subjectAssignmentId);

    const [teamCount, selectionCount] = await Promise.all([
      ProjectTeam.countDocuments({ problemStatementId: ps._id }),
      TeamProblemSelection.countDocuments({ problemStatementId: ps._id }),
    ]);
    if (teamCount > 0 || selectionCount > 0) {
      throw new HttpError(409, "Cannot delete a problem statement already selected by teams; archive it instead");
    }
    await ProblemStatement.findByIdAndDelete(ps._id);
    return { success: true };
  }

  async function createTeam(principal, body) {
    const { assignment, subject, student } = await academic.assertStudentAssignmentAccess(principal, body.subjectAssignmentId);
    if (!assignment.allowStudentTeamCreation) {
      throw new HttpError(403, "Student team creation is currently disabled for this subject");
    }

    const existingMembership = await TeamMember.findOne({
      subjectAssignmentId: assignment._id,
      studentId: student._id,
      status: "active",
    }).maxTimeMS(2000);
    if (existingMembership) {
      throw new HttpError(409, "You already belong to a team for this subject");
    }

    const normalizedName = body.name.trim().toLowerCase();
    const dupTeam = await ProjectTeam.findOne({ subjectAssignmentId: assignment._id, normalizedName }).maxTimeMS(2000);
    if (dupTeam) {
      throw new HttpError(409, "A team with this name already exists in this subject");
    }

    let problemStatement = null;
    if (body.problemStatementId) {
      problemStatement = await ProblemStatement.findById(body.problemStatementId).maxTimeMS(2000);
      if (
        !problemStatement ||
        String(problemStatement.subjectAssignmentId) !== String(assignment._id) ||
        problemStatement.status !== "published"
      ) {
        throw new HttpError(400, "Selected problem statement is not published for this subject");
      }
    }

    const { minSize, maxSize } = await teamSizeBounds(assignment, problemStatement);
    const uniqueInvitees = [...new Set((body.inviteeIds || []).map(String))].filter((id) => id !== String(student._id));
    if (1 + uniqueInvitees.length > maxSize) {
      throw new HttpError(400, `Team size plus pending invitations cannot exceed maximum team size (${maxSize})`);
    }

    // Validate every invitee is an active student in the exact same classSectionId and not already in a team.
    const validInvitees = [];
    for (const inviteeId of uniqueInvitees) {
      const classmate = await Student.findById(inviteeId).maxTimeMS(2000);
      if (!classmate || classmate.status !== "active") {
        throw new HttpError(400, "Invited student account was not found or is inactive");
      }
      if (String(classmate.classSectionId) !== String(assignment.classSectionId)) {
        throw new HttpError(403, "You can only invite classmates from your own assigned class and section");
      }
      const inTeam = await TeamMember.findOne({
        subjectAssignmentId: assignment._id,
        studentId: classmate._id,
        status: "active",
      }).maxTimeMS(2000);
      if (inTeam) {
        throw new HttpError(409, `${classmate.name} already belongs to another team for this subject`);
      }
      validInvitees.push(classmate);
    }

    const teamCode = await nextTeamCode(assignment, subject);
    const initialStatus = 1 >= minSize && problemStatement ? "pending_approval" : "forming";

    const created = await runWithTransaction(async ({ session, registerRollback }) => {
      const [team] = await ProjectTeam.create([{
        teamCode,
        name: body.name.trim(),
        normalizedName,
        subjectAssignmentId: assignment._id,
        subjectId: assignment.subjectId,
        classSectionId: assignment.classSectionId,
        facultyId: assignment.facultyId,
        leaderId: student._id,
        problemStatementId: problemStatement ? problemStatement._id : null,
        selectionStatus: problemStatement ? "pending" : "none",
        status: initialStatus,
        progressStage: problemStatement ? "problem_selected" : "team_formed",
      }], session ? { session } : undefined);
      registerRollback(() => ProjectTeam.findByIdAndDelete(team._id));

      const [leaderMember] = await TeamMember.create([{
        teamId: team._id,
        studentId: student._id,
        subjectAssignmentId: assignment._id,
        role: "leader",
        status: "active",
      }], session ? { session } : undefined);
      registerRollback(() => TeamMember.findByIdAndDelete(leaderMember._id));

      for (const classmate of validInvitees) {
        const [inv] = await TeamInvitation.create([{
          teamId: team._id,
          subjectAssignmentId: assignment._id,
          classSectionId: assignment.classSectionId,
          inviterId: student._id,
          inviteeId: classmate._id,
          message: body.message || "",
          status: "pending",
        }], session ? { session } : undefined);
        registerRollback(() => TeamInvitation.findByIdAndDelete(inv._id));
      }

      if (problemStatement) {
        const [sel] = await TeamProblemSelection.create([{
          teamId: team._id,
          subjectAssignmentId: assignment._id,
          problemStatementId: problemStatement._id,
          requestedById: String(student._id),
          requestedByRole: "student",
          status: "pending",
        }], session ? { session } : undefined);
        registerRollback(() => TeamProblemSelection.findByIdAndDelete(sel._id));
      }

      return team;
    });

    if (validInvitees.length) {
      await emitProjectNotifications(models, {
        title: `Team invitation: ${created.name}`,
        body: `${student.name} invited you to join ${created.name} (${subject?.name || "Project"}).`,
        recipients: studentRecipients(validInvitees.map((c) => c._id)),
        createdBy: principal.sub,
      });
    }
    await emitProjectNotifications(models, {
      title: `New project team created: ${created.name}`,
      body: `${student.name} created team ${created.name} (${created.teamCode}) for ${subject?.name || "your subject"}.`,
      recipients: facultyRecipient(assignment.facultyId),
      createdBy: principal.sub,
    });

    return enrichTeam(created);
  }

  async function assertTeamAccess(principal, teamId, { requireLeader = false, allowStudentMember = true } = {}) {
    const team = await ProjectTeam.findById(teamId).maxTimeMS(2000);
    if (!team) throw new HttpError(404, "Project team not found");
    const assignmentCtx = await academic.resolveAssignment(team.subjectAssignmentId);

    if (principal.role === "admin") return { team, ...assignmentCtx };
    if (principal.role === "faculty" && String(team.facultyId) === String(principal.sub)) {
      return { team, ...assignmentCtx };
    }
    if (principal.role === "coordinator" || (principal.role === "faculty" && principal.isCoordinator)) {
      await academic.assertAssignmentFacultyAccess(principal, team.subjectAssignmentId, { allowCoordinatorRead: !requireLeader });
      return { team, ...assignmentCtx };
    }
    if (principal.role === "student" && allowStudentMember) {
      const member = await TeamMember.findOne({ teamId: team._id, studentId: principal.sub, status: "active" }).maxTimeMS(2000);
      if (!member) throw new HttpError(403, "You are not an active member of this team");
      if (requireLeader && String(team.leaderId) !== String(principal.sub)) {
        throw new HttpError(403, "Only the team leader can perform this action");
      }
      return { team, member, ...assignmentCtx };
    }
    throw new HttpError(403, "Unauthorized access to this project team");
  }

  async function inviteToTeam(principal, teamId, body) {
    const { team, assignment, subject } = await assertTeamAccess(principal, teamId, { requireLeader: true });
    if (String(body.inviteeId) === String(principal.sub)) {
      throw new HttpError(400, "You cannot invite yourself");
    }
    const classmate = await Student.findById(body.inviteeId).maxTimeMS(2000);
    if (!classmate || classmate.status !== "active") throw new HttpError(404, "Student not found");
    if (String(classmate.classSectionId) !== String(team.classSectionId)) {
      throw new HttpError(403, "You can only invite classmates from your own assigned class and section");
    }
    const existingMember = await TeamMember.findOne({
      subjectAssignmentId: team.subjectAssignmentId,
      studentId: classmate._id,
      status: "active",
    }).maxTimeMS(2000);
    if (existingMember) throw new HttpError(409, `${classmate.name} already belongs to a team for this subject`);

    const dupInvite = await TeamInvitation.findOne({ teamId: team._id, inviteeId: classmate._id, status: "pending" }).maxTimeMS(2000);
    if (dupInvite) throw new HttpError(409, "An invitation is already pending for this student");

    const ps = team.problemStatementId ? await ProblemStatement.findById(team.problemStatementId).maxTimeMS(2000) : null;
    const { maxSize } = await teamSizeBounds(assignment, ps);
    const activeCount = await TeamMember.countDocuments({ teamId: team._id, status: "active" });
    if (activeCount >= maxSize) {
      throw new HttpError(400, `Team has already reached the maximum size of ${maxSize} members`);
    }

    const inviter = await Student.findById(principal.sub).maxTimeMS(2000);
    const invite = await TeamInvitation.create({
      teamId: team._id,
      subjectAssignmentId: team.subjectAssignmentId,
      classSectionId: team.classSectionId,
      inviterId: principal.sub,
      inviteeId: classmate._id,
      message: body.message || "",
      status: "pending",
    });

    await emitProjectNotifications(models, {
      title: `Team invitation: ${team.name}`,
      body: `${inviter?.name || "A classmate"} invited you to join ${team.name} (${subject?.name || "Project"}).`,
      recipients: studentRecipients([classmate._id]),
      createdBy: principal.sub,
    });

    return invite;
  }

  async function respondToInvitation(principal, invitationId, action) {
    if (principal.role !== "student") throw new HttpError(403, "Student account required");
    const invite = await TeamInvitation.findById(invitationId).maxTimeMS(2000);
    if (!invite) throw new HttpError(404, "Invitation not found");
    if (invite.status !== "pending") throw new HttpError(409, "This invitation is no longer pending");

    const team = await ProjectTeam.findById(invite.teamId).maxTimeMS(2000);
    if (!team) throw new HttpError(404, "Team no longer exists");

    if (action === "cancel") {
      if (String(invite.inviterId) !== String(principal.sub) && String(team.leaderId) !== String(principal.sub)) {
        throw new HttpError(403, "Only the inviter or team leader can cancel this invitation");
      }
      invite.status = "cancelled";
      invite.respondedAt = new Date();
      await invite.save();
      return { invitation: invite, team: await enrichTeam(team) };
    }

    if (String(invite.inviteeId) !== String(principal.sub)) {
      throw new HttpError(403, "Only the invited student can accept or reject this invitation");
    }

    const responder = await Student.findById(principal.sub).maxTimeMS(2000);
    if (!responder || responder.status !== "active" || String(responder.classSectionId) !== String(team.classSectionId)) {
      throw new HttpError(403, "You must belong to the team's class and section");
    }

    if (action === "reject") {
      invite.status = "rejected";
      invite.respondedAt = new Date();
      await invite.save();
      await emitProjectNotifications(models, {
        title: `Invitation declined: ${team.name}`,
        body: `${responder.name} declined your invitation to join ${team.name}.`,
        recipients: studentRecipients([team.leaderId]),
        createdBy: principal.sub,
      });
      return { invitation: invite };
    }

    const existingMembership = await TeamMember.findOne({
      subjectAssignmentId: team.subjectAssignmentId,
      studentId: responder._id,
      status: "active",
    }).maxTimeMS(2000);
    if (existingMembership) {
      throw new HttpError(409, "You already belong to an active team for this subject");
    }

    const assignment = await SubjectAssignment.findById(team.subjectAssignmentId).maxTimeMS(2000);
    const ps = team.problemStatementId ? await ProblemStatement.findById(team.problemStatementId).maxTimeMS(2000) : null;
    const { minSize, maxSize } = await teamSizeBounds(assignment, ps);

    const activeCount = await TeamMember.countDocuments({ teamId: team._id, status: "active" });
    if (activeCount >= maxSize) {
      throw new HttpError(409, `Team ${team.name} has already reached maximum size (${maxSize})`);
    }

    await runWithTransaction(async ({ session, registerRollback }) => {
      const prevInviteStatus = invite.status;
      invite.status = "accepted";
      invite.respondedAt = new Date();
      await invite.save(session ? { session } : undefined);
      registerRollback(() => TeamInvitation.updateOne({ _id: invite._id }, { $set: { status: prevInviteStatus, respondedAt: null } }));

      const [member] = await TeamMember.create([{
        teamId: team._id,
        studentId: responder._id,
        subjectAssignmentId: team.subjectAssignmentId,
        role: "member",
        status: "active",
      }], session ? { session } : undefined);
      registerRollback(() => TeamMember.findByIdAndDelete(member._id));

      const nextCount = activeCount + 1;
      if (team.status === "forming" && nextCount >= minSize && team.problemStatementId) {
        const prevStatus = team.status;
        team.status = "pending_approval";
        await team.save(session ? { session } : undefined);
        registerRollback(() => ProjectTeam.updateOne({ _id: team._id }, { $set: { status: prevStatus } }));
      }

      // Cancel any other pending invitations for this student in this subject.
      const otherPending = await TeamInvitation.find({
        subjectAssignmentId: team.subjectAssignmentId,
        inviteeId: responder._id,
        status: "pending",
      }).session(session || null).maxTimeMS(2000);
      for (const other of otherPending) {
        if (String(other._id) !== String(invite._id)) {
          other.status = "cancelled";
          other.respondedAt = new Date();
          await other.save(session ? { session } : undefined);
        }
      }
    });

    const memberIds = await teamMemberStudentIds(team._id);
    await emitProjectNotifications(models, {
      title: `${responder.name} joined ${team.name}`,
      body: `${responder.name} (${responder.rollNumber}) accepted the team invitation.`,
      recipients: studentRecipients(memberIds.filter((id) => id !== String(responder._id))),
      createdBy: principal.sub,
    });
    if (team.status === "pending_approval") {
      await emitProjectNotifications(models, {
        title: `Team ready for approval: ${team.name}`,
        body: `${team.name} has reached minimum team size and selected a problem statement.`,
        recipients: facultyRecipient(team.facultyId),
        createdBy: principal.sub,
      });
    }

    return { invitation: invite, team: await enrichTeam(team) };
  }

  async function selectProblemStatement(principal, teamId, body) {
    const { team, assignment } = await assertTeamAccess(principal, teamId, { requireLeader: true });
    if (!assignment.allowStudentProblemSelection) {
      throw new HttpError(403, "Problem statement selection is managed by faculty for this subject");
    }
    const ps = await ProblemStatement.findById(body.problemStatementId).maxTimeMS(2000);
    if (!ps || String(ps.subjectAssignmentId) !== String(assignment._id) || ps.status !== "published") {
      throw new HttpError(400, "Selected problem statement is not published for this subject");
    }
    const activeCount = await TeamMember.countDocuments({ teamId: team._id, status: "active" });
    if (activeCount > ps.maxTeamSize) {
      throw new HttpError(400, `Your team currently has ${activeCount} members, exceeding this problem statement's max size (${ps.maxTeamSize})`);
    }

    const previousId = team.problemStatementId;
    team.problemStatementId = ps._id;
    team.selectionStatus = "pending";
    team.selectionNote = body.remarks || "";
    if (team.status === "forming" && activeCount >= ps.minTeamSize) {
      team.status = "pending_approval";
    }
    if (team.progressStage === "team_formed") {
      team.progressStage = "problem_selected";
    }
    await team.save();

    await TeamProblemSelection.create({
      teamId: team._id,
      subjectAssignmentId: assignment._id,
      problemStatementId: ps._id,
      previousProblemStatementId: previousId || undefined,
      requestedById: principal.sub,
      requestedByRole: "student",
      status: "pending",
      remarks: body.remarks || "",
    });

    await emitProjectNotifications(models, {
      title: `Problem selection submitted: ${team.name}`,
      body: `${team.name} selected "${ps.title}" for review and approval.`,
      recipients: facultyRecipient(team.facultyId),
      createdBy: principal.sub,
    });

    return enrichTeam(team);
  }

  async function reviewProblemSelection(principal, teamId, body) {
    const { team, assignment } = await assertTeamAccess(principal, teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, assignment._id);

    let targetPsId = team.problemStatementId;
    if (body.action === "modify") {
      if (!body.problemStatementId) throw new HttpError(400, "New problem statement ID is required when modifying selection");
      const ps = await ProblemStatement.findById(body.problemStatementId).maxTimeMS(2000);
      if (!ps || String(ps.subjectAssignmentId) !== String(assignment._id) || ps.status === "archived") {
        throw new HttpError(400, "Replacement problem statement does not belong to this subject");
      }
      targetPsId = ps._id;
    }
    if (!targetPsId) throw new HttpError(400, "No problem statement is associated with this team");

    const prevId = team.problemStatementId;
    const statusMap = { approve: "approved", reject: "rejected", modify: "modified" };
    team.problemStatementId = body.action === "reject" ? null : targetPsId;
    team.selectionStatus = statusMap[body.action];
    team.selectionNote = body.remarks || "";
    if (body.action === "approve" || body.action === "modify") {
      const ps = await ProblemStatement.findById(targetPsId).maxTimeMS(2000);
      const count = await TeamMember.countDocuments({ teamId: team._id, status: "active" });
      if (count >= (ps?.minTeamSize || assignment.defaultMinTeamSize || 1) && team.status !== "rejected") {
        team.status = "approved";
        if (["team_formed", "problem_selected"].includes(team.progressStage)) {
          team.progressStage = "project_approved";
        }
      }
    }
    await team.save();

    await TeamProblemSelection.create({
      teamId: team._id,
      subjectAssignmentId: assignment._id,
      problemStatementId: targetPsId,
      previousProblemStatementId: prevId || undefined,
      requestedById: principal.sub,
      requestedByRole: principal.role,
      status: statusMap[body.action],
      reviewedById: principal.sub,
      reviewedByRole: principal.role,
      reviewedAt: new Date(),
      remarks: body.remarks || "",
    });

    const memberIds = await teamMemberStudentIds(team._id);
    const labelMap = { approve: "approved", reject: "rejected", modify: "updated by faculty" };
    await emitProjectNotifications(models, {
      title: `Problem statement ${labelMap[body.action]} for ${team.name}`,
      body: body.remarks ? `Faculty note: ${body.remarks}` : `Your team's problem statement selection was ${labelMap[body.action]}.`,
      recipients: studentRecipients(memberIds),
      createdBy: principal.sub,
    });

    return enrichTeam(team);
  }

  async function facultyUpdateTeam(principal, teamId, body) {
    const { team, assignment } = await assertTeamAccess(principal, teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, assignment._id);

    await runWithTransaction(async ({ session }) => {
      if (body.name && body.name.trim().toLowerCase() !== team.normalizedName) {
        const dup = await ProjectTeam.findOne({
          subjectAssignmentId: assignment._id,
          normalizedName: body.name.trim().toLowerCase(),
        }).maxTimeMS(2000);
        if (dup && String(dup._id) !== String(team._id)) throw new HttpError(409, "Another team already uses that name");
        team.name = body.name.trim();
        team.normalizedName = team.name.toLowerCase();
      }

      for (const removeId of body.removeMemberIds || []) {
        const mem = await TeamMember.findOne({ teamId: team._id, studentId: removeId, status: "active" }).session(session || null).maxTimeMS(2000);
        if (mem) {
          mem.status = "removed";
          mem.removedAt = new Date();
          await mem.save(session ? { session } : undefined);
        }
      }

      for (const addId of body.addMemberIds || []) {
        const stu = await Student.findById(addId).maxTimeMS(2000);
        if (!stu || stu.status !== "active" || String(stu.classSectionId) !== String(team.classSectionId)) {
          throw new HttpError(400, "Added student must be an active member of this class and section");
        }
        const alreadyInSubject = await TeamMember.findOne({
          subjectAssignmentId: assignment._id,
          studentId: stu._id,
          status: "active",
        }).session(session || null).maxTimeMS(2000);
        if (alreadyInSubject && String(alreadyInSubject.teamId) !== String(team._id)) {
          throw new HttpError(409, `${stu.name} already belongs to another team in this subject`);
        }
        if (!alreadyInSubject) {
          await TeamMember.create([{
            teamId: team._id,
            studentId: stu._id,
            subjectAssignmentId: assignment._id,
            role: "member",
            status: "active",
          }], session ? { session } : undefined);
        }
      }

      if (body.leaderId) {
        const activeMembers = await TeamMember.find({ teamId: team._id, status: "active" }).session(session || null).maxTimeMS(2000);
        if (!activeMembers.some((m) => String(m.studentId) === String(body.leaderId))) {
          throw new HttpError(400, "New team leader must be an active member of the team");
        }
        team.leaderId = body.leaderId;
        for (const m of activeMembers) {
          m.role = String(m.studentId) === String(body.leaderId) ? "leader" : "member";
          await m.save(session ? { session } : undefined);
        }
      }

      if (body.problemStatementId !== undefined) {
        if (body.problemStatementId === null) {
          team.problemStatementId = null;
          team.selectionStatus = "none";
        } else {
          const ps = await ProblemStatement.findById(body.problemStatementId).maxTimeMS(2000);
          if (!ps || String(ps.subjectAssignmentId) !== String(assignment._id)) {
            throw new HttpError(400, "Problem statement does not belong to this subject");
          }
          const prevPs = team.problemStatementId;
          team.problemStatementId = ps._id;
          team.selectionStatus = body.selectionStatus || "modified";
          if (String(prevPs) !== String(ps._id)) {
            await TeamProblemSelection.create([{
              teamId: team._id,
              subjectAssignmentId: assignment._id,
              problemStatementId: ps._id,
              previousProblemStatementId: prevPs || undefined,
              requestedById: principal.sub,
              requestedByRole: principal.role,
              status: "modified",
              reviewedById: principal.sub,
              reviewedByRole: principal.role,
              reviewedAt: new Date(),
              remarks: body.selectionNote || "Updated by faculty",
            }], session ? { session } : undefined);
          }
        }
      }

      if (body.selectionStatus) team.selectionStatus = body.selectionStatus;
      if (body.selectionNote !== undefined) team.selectionNote = body.selectionNote;
      if (body.status) {
        team.status = body.status;
        if (body.status === "approved" && ["team_formed", "problem_selected"].includes(team.progressStage)) {
          team.progressStage = "project_approved";
        }
      }
      if (body.approvalNote !== undefined) team.approvalNote = body.approvalNote;

      await team.save(session ? { session } : undefined);
    });

    const memberIds = await teamMemberStudentIds(team._id);
    await emitProjectNotifications(models, {
      title: `Team updated by faculty: ${team.name}`,
      body: `Status: ${team.status}. ${body.approvalNote || body.selectionNote || "Check your team workspace for details."}`,
      recipients: studentRecipients(memberIds),
      createdBy: principal.sub,
    });

    return enrichTeam(team);
  }

  async function createSubmission(principal, teamId, payload, uploadedFiles = []) {
    const { team } = await assertTeamAccess(principal, teamId, { requireLeader: false });
    if (principal.role !== "student") throw new HttpError(403, "Only team students can submit project deliverables");

    const hasLink = Boolean(payload.githubUrl?.trim() || payload.demoVideoUrl?.trim());
    if (!uploadedFiles.length && !hasLink) {
      throw new HttpError(400, "Attach at least one document/presentation file or provide a GitHub/demo link");
    }

    const savedFiles = await persistUploadedFiles(uploadedFiles);
    try {
      const latest = await ProjectSubmission.find({ teamId: team._id }).sort({ version: -1 }).limit(1).maxTimeMS(2000);
      const version = (latest[0]?.version || 0) + 1;
      const submission = await ProjectSubmission.create({
        teamId: team._id,
        subjectAssignmentId: team.subjectAssignmentId,
        submittedBy: principal.sub,
        version,
        title: payload.title,
        description: payload.description || "",
        submissionType: payload.submissionType || "combined",
        githubUrl: payload.githubUrl || "",
        demoVideoUrl: payload.demoVideoUrl || "",
        files: savedFiles,
        status: "submitted",
        submittedAt: new Date(),
      });

      await emitProjectNotifications(models, {
        title: `New project submission (v${version}): ${team.name}`,
        body: `${team.name} submitted "${submission.title}".`,
        recipients: facultyRecipient(team.facultyId),
        createdBy: principal.sub,
      });

      return submission;
    } catch (err) {
      await removeUploadedFiles(savedFiles);
      throw err;
    }
  }

  async function updateSubmissionStatus(principal, submissionId, body) {
    const sub = await ProjectSubmission.findById(submissionId).maxTimeMS(2000);
    if (!sub) throw new HttpError(404, "Submission not found");
    const { team } = await assertTeamAccess(principal, sub.teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, team.subjectAssignmentId);

    sub.status = body.status;
    if (body.reviewRemarks !== undefined) sub.reviewRemarks = body.reviewRemarks;
    await sub.save();

    const memberIds = await teamMemberStudentIds(team._id);
    await emitProjectNotifications(models, {
      title: `Submission v${sub.version} status: ${sub.status.replace(/_/g, " ")}`,
      body: sub.reviewRemarks || `Faculty updated "${sub.title}" to ${sub.status}.`,
      recipients: studentRecipients(memberIds),
      createdBy: principal.sub,
    });

    return sub;
  }

  async function authorizeSubmissionDownload(principal, submissionId, fileId) {
    const sub = await ProjectSubmission.findById(submissionId).maxTimeMS(2000);
    if (!sub) throw new HttpError(404, "Submission not found");
    await assertTeamAccess(principal, sub.teamId, { allowStudentMember: true });
    const file = (sub.files || []).find((f) => f.fileId === fileId);
    if (!file) throw new HttpError(404, "File not found in this submission");
    return {
      file,
      diskPath: resolveStoredFile(file.storedName),
    };
  }

  async function addFeedback(principal, body) {
    const { team, faculty } = await assertTeamAccess(principal, body.teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, team.subjectAssignmentId);

    if (body.scope === "individual") {
      if (!body.studentId) throw new HttpError(400, "Student ID is required for individual feedback");
      const member = await TeamMember.findOne({ teamId: team._id, studentId: body.studentId, status: "active" }).maxTimeMS(2000);
      if (!member) throw new HttpError(400, "Selected student is not an active member of this team");
    }

    const author = principal.role === "admin" ? { name: "Campus Administrator" } : (faculty || await Faculty.findById(principal.sub).maxTimeMS(2000));
    const entry = await FacultyFeedback.create({
      subjectAssignmentId: team.subjectAssignmentId,
      teamId: team._id,
      studentId: body.scope === "individual" ? body.studentId : null,
      stage: body.stage || null,
      authorId: principal.sub,
      authorRole: principal.role,
      authorName: author?.name || principal.username || "Faculty",
      scope: body.scope,
      comment: body.comment,
      suggestions: body.suggestions || "",
    });

    const recipients = body.scope === "individual"
      ? studentRecipients([body.studentId])
      : studentRecipients(await teamMemberStudentIds(team._id));

    await emitProjectNotifications(models, {
      title: `New faculty feedback for ${team.name}`,
      body: `${entry.authorName}: ${entry.comment.slice(0, 140)}`,
      recipients,
      createdBy: principal.sub,
    });

    return entry;
  }

  async function createConsultationRequest(principal, body) {
    const { team } = await assertTeamAccess(principal, body.teamId, { allowStudentMember: true });
    if (principal.role !== "student") throw new HttpError(403, "Only students can submit consultation requests");
    const student = await Student.findById(principal.sub).maxTimeMS(2000);

    const requestDoc = await ConsultationRequest.create({
      subjectAssignmentId: team.subjectAssignmentId,
      teamId: team._id,
      studentId: student._id,
      facultyId: team.facultyId,
      topic: body.topic,
      question: body.question,
      preferredSlot: body.preferredSlot || "",
      status: "open",
    });

    await emitProjectNotifications(models, {
      title: `Consultation request from ${team.name}`,
      body: `${student.name}: ${body.topic}`,
      recipients: facultyRecipient(team.facultyId),
      createdBy: principal.sub,
    });

    return requestDoc;
  }

  async function replyConsultationRequest(principal, requestId, body) {
    const reqDoc = await ConsultationRequest.findById(requestId).maxTimeMS(2000);
    if (!reqDoc) throw new HttpError(404, "Consultation request not found");
    const { team } = await assertTeamAccess(principal, reqDoc.teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, team.subjectAssignmentId);

    reqDoc.status = body.status;
    reqDoc.facultyReply = body.facultyReply;
    if (body.offeredSlot !== undefined) reqDoc.offeredSlot = body.offeredSlot;
    reqDoc.repliedAt = new Date();
    reqDoc.repliedBy = principal.sub;
    await reqDoc.save();

    const memberIds = await teamMemberStudentIds(team._id);
    await emitProjectNotifications(models, {
      title: `Consultation reply: ${reqDoc.topic}`,
      body: reqDoc.offeredSlot ? `${reqDoc.facultyReply} (Slot: ${reqDoc.offeredSlot})` : reqDoc.facultyReply,
      recipients: studentRecipients(memberIds),
      createdBy: principal.sub,
    });

    return reqDoc;
  }

  return {
    enrichTeam,
    getFacultyDashboard,
    getStudentDashboard,
    getAssignmentWorkspace,
    createProblemStatement,
    updateProblemStatement,
    deleteProblemStatement,
    createTeam,
    assertTeamAccess,
    inviteToTeam,
    respondToInvitation,
    selectProblemStatement,
    reviewProblemSelection,
    facultyUpdateTeam,
    createSubmission,
    updateSubmissionStatus,
    authorizeSubmissionDownload,
    addFeedback,
    createConsultationRequest,
    replyConsultationRequest,
  };
}

module.exports = { createWorkflowService };
