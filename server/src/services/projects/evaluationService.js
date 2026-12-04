const { HttpError } = require("../../middleware/errors");
const { runWithTransaction } = require("./transactionHelper");
const { emitProjectNotifications, studentRecipients } = require("./projectNotifications");
const { buildWorkbookBuffer } = require("./xlsxBuilder");

const DEFAULT_REVIEW_BLUEPRINTS = [
  {
    stage: 1,
    title: "Review 1 — Initial Project Evaluation",
    description: "Evaluate problem understanding, objectives, literature research, methodology, and initial progress.",
    maxMarks: 20,
    criteria: [
      { key: "problem_understanding", label: "Problem understanding", maxMarks: 4, description: "Clarity on domain and problem scope" },
      { key: "project_objectives", label: "Project objectives", maxMarks: 4, description: "Well-defined measurable goals" },
      { key: "initial_research", label: "Initial research", maxMarks: 4, description: "Literature survey and baseline study" },
      { key: "proposed_methodology", label: "Proposed methodology", maxMarks: 4, description: "Architecture and technical plan" },
      { key: "initial_progress", label: "Initial progress", maxMarks: 4, description: "Setup, prototype, or dataset readiness" },
    ],
  },
  {
    stage: 2,
    title: "Review 2 — Intermediate Project Evaluation",
    description: "Evaluate implementation progress, technical approach, module development, results, and Review 1 follow-ups.",
    maxMarks: 30,
    criteria: [
      { key: "implementation_progress", label: "Implementation progress", maxMarks: 6, description: "Working milestones achieved" },
      { key: "technical_approach", label: "Technical approach", maxMarks: 6, description: "Code quality, algorithms, and design" },
      { key: "module_development", label: "Module development", maxMarks: 6, description: "Core module completion" },
      { key: "results_obtained", label: "Results obtained", maxMarks: 6, description: "Intermediate benchmarks or outputs" },
      { key: "review1_improvements", label: "Improvements based on Review 1", maxMarks: 6, description: "Action taken on Review 1 feedback" },
    ],
  },
  {
    stage: 3,
    title: "Review 3 — Final Project Evaluation",
    description: "Evaluate final implementation, working demonstration, results, documentation, presentation, and quality.",
    maxMarks: 50,
    criteria: [
      { key: "final_implementation", label: "Final implementation", maxMarks: 10, description: "Feature completeness and stability" },
      { key: "working_demonstration", label: "Working demonstration", maxMarks: 10, description: "Live demo execution" },
      { key: "results", label: "Results", maxMarks: 8, description: "Validation, accuracy, and testing" },
      { key: "documentation", label: "Documentation", maxMarks: 8, description: "Report quality and technical docs" },
      { key: "presentation", label: "Presentation", maxMarks: 7, description: "Clarity and Q&A handling" },
      { key: "overall_quality", label: "Overall project quality", maxMarks: 7, description: "Originality and engineering rigor" },
    ],
  },
];

function mapById(rows) {
  return new Map((rows || []).map((r) => [String(r._id), r]));
}

function stagesMatchOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function createEvaluationService({ models, academic, workflow }) {
  const {
    Faculty,
    Student,
    ProblemStatement,
    ProjectTeam,
    TeamMember,
    ReviewConfig,
    ReviewSchedule,
    ReviewEvaluation,
    StudentMark,
    MarksAuditHistory,
    FacultyFeedback,
  } = models;

  async function ensureReviewConfigs(assignmentId) {
    const existing = await ReviewConfig.find({ subjectAssignmentId: assignmentId }).sort({ stage: 1 }).maxTimeMS(2000);
    if (existing.length === 3) return existing;
    const byStage = new Map(existing.map((c) => [c.stage, c]));
    for (const blueprint of DEFAULT_REVIEW_BLUEPRINTS) {
      if (!byStage.has(blueprint.stage)) {
        try {
          const created = await ReviewConfig.create({ subjectAssignmentId: assignmentId, ...blueprint });
          byStage.set(blueprint.stage, created);
        } catch (err) {
          if (err.code !== 11000) throw err;
        }
      }
    }
    return [1, 2, 3].map((stage) => byStage.get(stage)).filter(Boolean);
  }

  async function getReviewConfigs(principal, assignmentId) {
    if (principal.role === "student") {
      await academic.assertStudentAssignmentAccess(principal, assignmentId);
    } else {
      await academic.assertAssignmentFacultyAccess(principal, assignmentId, { allowCoordinatorRead: true });
    }
    return ensureReviewConfigs(assignmentId);
  }

  async function updateReviewConfig(principal, assignmentId, stage, body) {
    await academic.assertAssignmentFacultyAccess(principal, assignmentId);
    const stageNum = Number(stage);
    if (![1, 2, 3].includes(stageNum)) throw new HttpError(400, "Review stage must be 1, 2, or 3");

    const criteriaSum = (body.criteria || []).reduce((sum, c) => sum + Number(c.maxMarks || 0), 0);
    if (body.criteria.length > 0 && criteriaSum > body.maxMarks) {
      throw new HttpError(400, `Sum of criteria max marks (${criteriaSum}) cannot exceed review maximum marks (${body.maxMarks})`);
    }

    await ensureReviewConfigs(assignmentId);
    const cfg = await ReviewConfig.findOne({ subjectAssignmentId: assignmentId, stage: stageNum }).maxTimeMS(2000);
    cfg.title = body.title;
    cfg.description = body.description || "";
    cfg.maxMarks = body.maxMarks;
    cfg.deadline = body.deadline ? new Date(body.deadline) : undefined;
    cfg.criteria = body.criteria;
    cfg.updatedBy = principal.sub;
    await cfg.save();
    return cfg;
  }

  async function assertNoFacultyDoubleBooking(facultyId, date, startTime, endTime, excludeSlotId = null) {
    if (startTime >= endTime) throw new HttpError(400, "Slot end time must be after start time");
    const sameDay = await ReviewSchedule.find({ facultyId, date }).maxTimeMS(3000);
    for (const slot of sameDay) {
      if (excludeSlotId && String(slot._id) === String(excludeSlotId)) continue;
      if (["cancelled", "completed", "missed"].includes(slot.status)) continue;
      if (stagesMatchOverlap(startTime, endTime, slot.startTime, slot.endTime)) {
        throw new HttpError(
          409,
          `Faculty double-booking prevented: overlapping slot already exists on ${date} (${slot.startTime}–${slot.endTime})`
        );
      }
    }
  }

  async function createScheduleSlots(principal, body) {
    const { assignment } = await academic.assertAssignmentFacultyAccess(principal, body.subjectAssignmentId);
    const createdSlots = [];
    for (const slot of body.slots) {
      if (slot.teamId) {
        const team = await ProjectTeam.findById(slot.teamId).maxTimeMS(2000);
        if (!team || String(team.subjectAssignmentId) !== String(assignment._id)) {
          throw new HttpError(400, "Scheduled team does not belong to this subject assignment");
        }
      }
      await assertNoFacultyDoubleBooking(assignment.facultyId, slot.date, slot.startTime, slot.endTime);
      // Also check overlap against earlier slots in the same batch!
      for (const prev of createdSlots) {
        if (prev.date === slot.date && stagesMatchOverlap(slot.startTime, slot.endTime, prev.startTime, prev.endTime)) {
          throw new HttpError(409, `Duplicate overlapping time slot in batch on ${slot.date} (${slot.startTime}–${slot.endTime})`);
        }
      }
      const doc = await ReviewSchedule.create({
        subjectAssignmentId: assignment._id,
        facultyId: assignment.facultyId,
        stage: body.stage,
        teamId: slot.teamId || null,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        venue: slot.venue || "",
        meetingLink: slot.meetingLink || "",
        status: slot.teamId ? "scheduled" : "available",
        notes: slot.notes || "",
      });
      createdSlots.push(doc);

      if (doc.teamId) {
        const members = await TeamMember.find({ teamId: doc.teamId, status: "active" }).maxTimeMS(2000);
        await emitProjectNotifications(models, {
          title: `Review ${body.stage} scheduled: ${doc.date} ${doc.startTime}–${doc.endTime}`,
          body: doc.venue ? `Venue: ${doc.venue}.` : "Check your Projects dashboard for meeting details.",
          type: "deadline",
          recipients: studentRecipients(members.map((m) => m.studentId)),
          occursAt: new Date(`${doc.date}T${doc.startTime}:00+05:30`),
          createdBy: principal.sub,
        });
      }
    }
    return createdSlots;
  }

  async function updateScheduleSlot(principal, scheduleId, body) {
    const slot = await ReviewSchedule.findById(scheduleId).maxTimeMS(2000);
    if (!slot) throw new HttpError(404, "Review schedule slot not found");
    const { assignment } = await academic.assertAssignmentFacultyAccess(principal, slot.subjectAssignmentId);

    const nextDate = body.date || slot.date;
    const nextStart = body.startTime || slot.startTime;
    const nextEnd = body.endTime || slot.endTime;
    const nextStatus = body.status || (body.teamId && slot.status === "available" ? "scheduled" : slot.status);

    if (!["cancelled", "completed", "missed"].includes(nextStatus)) {
      await assertNoFacultyDoubleBooking(assignment.facultyId, nextDate, nextStart, nextEnd, slot._id);
    }

    if (body.teamId !== undefined) {
      if (body.teamId) {
        const team = await ProjectTeam.findById(body.teamId).maxTimeMS(2000);
        if (!team || String(team.subjectAssignmentId) !== String(assignment._id)) {
          throw new HttpError(400, "Team does not belong to this subject assignment");
        }
      }
      slot.teamId = body.teamId || null;
    }

    const timingChanged = body.date || body.startTime || body.endTime;
    slot.date = nextDate;
    slot.startTime = nextStart;
    slot.endTime = nextEnd;
    if (body.venue !== undefined) slot.venue = body.venue;
    if (body.meetingLink !== undefined) slot.meetingLink = body.meetingLink;
    if (body.notes !== undefined) slot.notes = body.notes;
    slot.status = timingChanged && !body.status && slot.teamId ? "rescheduled" : nextStatus;
    await slot.save();

    if (slot.status === "missed" && slot.teamId) {
      const existingEval = await ReviewEvaluation.findOne({ teamId: slot.teamId, stage: slot.stage }).maxTimeMS(2000);
      if (existingEval) {
        existingEval.status = "missed";
        await existingEval.save();
      } else {
        await ReviewEvaluation.create({
          subjectAssignmentId: slot.subjectAssignmentId,
          teamId: slot.teamId,
          stage: slot.stage,
          scheduleId: slot._id,
          evaluatorId: assignment.facultyId,
          status: "missed",
        });
      }
    }

    if (slot.teamId) {
      const members = await TeamMember.find({ teamId: slot.teamId, status: "active" }).maxTimeMS(2000);
      await emitProjectNotifications(models, {
        title: `Review ${slot.stage} ${slot.status}: ${slot.date} ${slot.startTime}`,
        body: `Review slot updated (${slot.date} ${slot.startTime}–${slot.endTime}${slot.venue ? `, ${slot.venue}` : ""}).`,
        recipients: studentRecipients(members.map((m) => m.studentId)),
        createdBy: principal.sub,
      });
    }

    return slot;
  }

  async function getTeamReviewMatrix(principal, assignmentId) {
    await academic.assertAssignmentFacultyAccess(principal, assignmentId, { allowCoordinatorRead: true });
    const [configs, teams, evals, marks, schedules] = await Promise.all([
      ensureReviewConfigs(assignmentId),
      ProjectTeam.find({ subjectAssignmentId: assignmentId }).sort({ teamCode: 1 }).maxTimeMS(3000),
      ReviewEvaluation.find({ subjectAssignmentId: assignmentId }).maxTimeMS(3000),
      StudentMark.find({ subjectAssignmentId: assignmentId }).maxTimeMS(3000),
      ReviewSchedule.find({ subjectAssignmentId: assignmentId }).maxTimeMS(3000),
    ]);

    const rows = teams.map((team) => {
      const tEvals = evals.filter((e) => String(e.teamId) === String(team._id));
      const tMarks = marks.filter((m) => String(m.teamId) === String(team._id));
      const stages = {};
      for (const stage of [1, 2, 3]) {
        const ev = tEvals.find((e) => e.stage === stage);
        const sMarks = tMarks.filter((m) => m.stage === stage);
        const sched = schedules.find((s) => String(s.teamId) === String(team._id) && s.stage === stage && s.status !== "cancelled");
        const publishedCount = sMarks.filter((m) => m.status === "published").length;
        const draftCount = sMarks.filter((m) => m.status === "draft").length;
        const effectiveStatus = ev?.status === "completed" || (publishedCount > 0 && ev?.status !== "missed")
          ? "completed"
          : (ev?.status || (draftCount > 0 ? "in_progress" : "pending"));
        stages[`review${stage}`] = {
          status: effectiveStatus,
          publishedCount,
          draftCount,
          schedule: sched || null,
        };
      }
      const completedCount = [1, 2, 3].filter((s) => stages[`review${s}`].status === "completed").length;
      const inProgressCount = [1, 2, 3].filter((s) => stages[`review${s}`].status === "in_progress" || stages[`review${s}`].draftCount > 0).length;
      const overallStatus = completedCount === 3 ? "Completed" : (completedCount > 0 || inProgressCount > 0) ? "In Progress" : "Not Started";
      return {
        teamId: team._id,
        teamCode: team.teamCode,
        teamName: team.name,
        teamStatus: team.status,
        progressStage: team.progressStage,
        ...stages,
        overallStatus,
      };
    });

    return { configs, matrix: rows };
  }

  async function getTeamEvaluationDetail(principal, teamId, stageParam) {
    const stage = Number(stageParam);
    if (![1, 2, 3].includes(stage)) throw new HttpError(400, "Review stage must be 1, 2, or 3");

    const { team } = await workflow.assertTeamAccess(principal, teamId, { allowStudentMember: true });
    const isStudent = principal.role === "student";
    const configs = await ensureReviewConfigs(team.subjectAssignmentId);
    const config = configs.find((c) => c.stage === stage);

    const [evaluation, schedules, members, marks, feedback] = await Promise.all([
      ReviewEvaluation.findOne({ teamId: team._id, stage }).maxTimeMS(2000),
      ReviewSchedule.find({ teamId: team._id, stage }).sort({ date: -1 }).maxTimeMS(2000),
      TeamMember.find({ teamId: team._id, status: "active" }).maxTimeMS(2000),
      StudentMark.find({ teamId: team._id, stage }).maxTimeMS(2000),
      FacultyFeedback.find({ teamId: team._id }).sort({ createdAt: -1 }).maxTimeMS(2000),
    ]);

    const students = await Student.find({ classSectionId: team.classSectionId }).maxTimeMS(3000);
    const stuMap = mapById(students);

    if (isStudent) {
      const ownPublished = marks.find((m) => String(m.studentId) === String(principal.sub) && m.status === "published");
      const ownFeedback = feedback.filter((f) => f.scope === "team" || String(f.studentId) === String(principal.sub));
      return {
        team: await workflow.enrichTeam(team),
        stage,
        config,
        evaluation: evaluation ? {
          _id: evaluation._id,
          stage: evaluation.stage,
          status: evaluation.status,
          teamFeedback: evaluation.teamFeedback,
          improvementSuggestions: evaluation.improvementSuggestions,
          evaluatedAt: evaluation.evaluatedAt,
        } : null,
        schedule: schedules[0] || null,
        myMark: ownPublished || null,
        feedback: ownFeedback,
      };
    }

    const auditHistory = await MarksAuditHistory.find({ teamId: team._id, stage }).sort({ changedAt: -1 }).maxTimeMS(2000);
    const memberMarks = members.map((m) => {
      const stu = stuMap.get(String(m.studentId));
      const mark = marks.find((mk) => String(mk.studentId) === String(m.studentId));
      return {
        studentId: m.studentId,
        rollNumber: stu?.rollNumber || "",
        name: stu?.name || "Student",
        role: m.role,
        mark: mark || null,
      };
    });

    return {
      team: await workflow.enrichTeam(team),
      stage,
      config,
      evaluation,
      schedules,
      memberMarks,
      auditHistory,
      feedback,
    };
  }

  async function saveReviewEvaluation(principal, teamId, body) {
    const { team } = await workflow.assertTeamAccess(principal, teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, team.subjectAssignmentId);
    const stage = Number(body.stage);

    const configs = await ensureReviewConfigs(team.subjectAssignmentId);
    const config = configs.find((c) => c.stage === stage);
    for (const item of body.criteriaScores || []) {
      if (item.score > item.maxMarks) {
        throw new HttpError(400, `Score for "${item.label}" cannot exceed ${item.maxMarks}`);
      }
    }

    let evaluation = await ReviewEvaluation.findOne({ teamId: team._id, stage }).maxTimeMS(2000);
    if (!evaluation) {
      evaluation = new ReviewEvaluation({
        subjectAssignmentId: team.subjectAssignmentId,
        teamId: team._id,
        stage,
        evaluatorId: team.facultyId,
      });
    }
    evaluation.scheduleId = body.scheduleId || evaluation.scheduleId;
    evaluation.criteriaScores = body.criteriaScores || [];
    evaluation.teamFeedback = body.teamFeedback ?? evaluation.teamFeedback;
    evaluation.improvementSuggestions = body.improvementSuggestions ?? evaluation.improvementSuggestions;
    evaluation.status = body.status;
    if (body.status === "completed") evaluation.evaluatedAt = new Date();
    await evaluation.save();

    if (body.status === "completed" && evaluation.scheduleId) {
      await ReviewSchedule.updateOne({ _id: evaluation.scheduleId }, { $set: { status: "completed" } });
    }

    // Advance team progress stage monotonically.
    const stageOrder = ["problem_selected", "team_formed", "project_approved", "review_1", "review_2", "review_3", "completed"];
    const targetStage = body.status === "completed"
      ? (stage === 3 ? "completed" : `review_${stage}`)
      : `review_${stage}`;
    if (stageOrder.indexOf(targetStage) > stageOrder.indexOf(team.progressStage)) {
      team.progressStage = targetStage;
      await team.save();
    }

    // Record review-specific feedback into FacultyFeedback history when feedback text is provided.
    if (body.teamFeedback?.trim()) {
      const fac = principal.role === "admin" ? { name: "Campus Administrator" } : await Faculty.findById(principal.sub).maxTimeMS(2000);
      await FacultyFeedback.create({
        subjectAssignmentId: team.subjectAssignmentId,
        teamId: team._id,
        stage,
        authorId: principal.sub,
        authorRole: principal.role,
        authorName: fac?.name || principal.username || "Faculty",
        scope: "team",
        comment: body.teamFeedback.trim(),
        suggestions: body.improvementSuggestions || "",
      });
    }

    const memberIds = await TeamMember.find({ teamId: team._id, status: "active" }).maxTimeMS(2000);
    await emitProjectNotifications(models, {
      title: `${config?.title || `Review ${stage}`} updated for ${team.name}`,
      body: `Status: ${body.status}. ${body.teamFeedback ? body.teamFeedback.slice(0, 120) : "Check evaluation notes in Projects."}`,
      recipients: studentRecipients(memberIds.map((m) => m.studentId)),
      createdBy: principal.sub,
    });

    return evaluation;
  }

  async function saveStudentMarks(principal, teamId, body) {
    const { team } = await workflow.assertTeamAccess(principal, teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, team.subjectAssignmentId);
    const stage = Number(body.stage);
    const configs = await ensureReviewConfigs(team.subjectAssignmentId);
    const config = configs.find((c) => c.stage === stage);

    const activeMembers = await TeamMember.find({ teamId: team._id, status: "active" }).maxTimeMS(2000);
    const activeIds = new Set(activeMembers.map((m) => String(m.studentId)));
    const actor = principal.role === "admin" ? { name: "Campus Administrator" } : await Faculty.findById(principal.sub).maxTimeMS(2000);
    const actorName = actor?.name || principal.username || "Faculty";

    const evaluation = await ReviewEvaluation.findOne({ teamId: team._id, stage }).maxTimeMS(2000);
    const saved = [];

    await runWithTransaction(async ({ session, registerRollback }) => {
      for (const entry of body.entries) {
        if (!activeIds.has(String(entry.studentId))) {
          throw new HttpError(400, "Marks can only be entered for active members of this team");
        }
        const effectiveMax = entry.maxMarks || config?.maxMarks || 20;
        if (entry.obtainedMarks > effectiveMax) {
          throw new HttpError(400, `Obtained marks (${entry.obtainedMarks}) cannot exceed maximum marks (${effectiveMax})`);
        }
        for (const cb of entry.criteriaBreakdown || []) {
          if (cb.score > cb.maxMarks) {
            throw new HttpError(400, `Criterion score for "${cb.label}" exceeds max marks (${cb.maxMarks})`);
          }
        }

        const existing = await StudentMark.findOne({ teamId: team._id, studentId: entry.studentId, stage }).session(session || null).maxTimeMS(2000);
        if (existing) {
          const prevSnap = {
            obtainedMarks: existing.obtainedMarks,
            maxMarks: existing.maxMarks,
            status: existing.status,
            remarks: existing.remarks || "",
          };
          existing.obtainedMarks = entry.obtainedMarks;
          existing.maxMarks = effectiveMax;
          existing.remarks = entry.remarks ?? existing.remarks ?? "";
          existing.criteriaBreakdown = entry.criteriaBreakdown?.length ? entry.criteriaBreakdown : existing.criteriaBreakdown;
          // Draft by default on save; already-published marks revert to draft until re-published unless explicitly published.
          existing.status = "draft";
          existing.enteredBy = principal.sub;
          if (evaluation) existing.evaluationId = evaluation._id;
          await existing.save(session ? { session } : undefined);
          registerRollback(() => StudentMark.updateOne({ _id: existing._id }, { $set: prevSnap }));

          await MarksAuditHistory.create([{
            markId: existing._id,
            subjectAssignmentId: team.subjectAssignmentId,
            teamId: team._id,
            studentId: entry.studentId,
            stage,
            previousMarks: prevSnap.obtainedMarks,
            newMarks: existing.obtainedMarks,
            previousMaxMarks: prevSnap.maxMarks,
            newMaxMarks: existing.maxMarks,
            previousStatus: prevSnap.status,
            newStatus: existing.status,
            previousRemarks: prevSnap.remarks,
            newRemarks: existing.remarks || "",
            changedById: principal.sub,
            changedByRole: principal.role,
            changedByName: actorName,
            reason: entry.reason || "Marks saved as draft",
            changedAt: new Date(),
          }], session ? { session } : undefined);

          saved.push(existing);
        } else {
          const [created] = await StudentMark.create([{
            subjectAssignmentId: team.subjectAssignmentId,
            teamId: team._id,
            studentId: entry.studentId,
            stage,
            evaluationId: evaluation?._id,
            criteriaBreakdown: entry.criteriaBreakdown || [],
            obtainedMarks: entry.obtainedMarks,
            maxMarks: effectiveMax,
            remarks: entry.remarks || "",
            status: "draft",
            enteredBy: principal.sub,
          }], session ? { session } : undefined);
          registerRollback(() => StudentMark.findByIdAndDelete(created._id));

          await MarksAuditHistory.create([{
            markId: created._id,
            subjectAssignmentId: team.subjectAssignmentId,
            teamId: team._id,
            studentId: entry.studentId,
            stage,
            previousMarks: null,
            newMarks: created.obtainedMarks,
            previousMaxMarks: null,
            newMaxMarks: created.maxMarks,
            previousStatus: null,
            newStatus: "draft",
            previousRemarks: null,
            newRemarks: created.remarks || "",
            changedById: principal.sub,
            changedByRole: principal.role,
            changedByName: actorName,
            reason: entry.reason || "Initial draft marks entered",
            changedAt: new Date(),
          }], session ? { session } : undefined);

          saved.push(created);
        }
      }
    });

    return saved;
  }

  async function publishStudentMarks(principal, teamId, body) {
    const { team } = await workflow.assertTeamAccess(principal, teamId, { allowStudentMember: false });
    await academic.assertAssignmentFacultyAccess(principal, team.subjectAssignmentId);
    const stage = Number(body.stage);

    const allStageMarks = await StudentMark.find({ teamId: team._id, stage }).maxTimeMS(2000);
    const targetFilter = body.studentIds?.length ? new Set(body.studentIds.map(String)) : null;
    const marksToPublish = allStageMarks.filter((m) => !targetFilter || targetFilter.has(String(m.studentId)));
    if (!marksToPublish.length) {
      throw new HttpError(400, "Enter and save marks before publishing");
    }

    const actor = principal.role === "admin" ? { name: "Campus Administrator" } : await Faculty.findById(principal.sub).maxTimeMS(2000);
    const actorName = actor?.name || principal.username || "Faculty";
    const now = new Date();
    const newlyReleasedStudentIds = [];

    await runWithTransaction(async ({ session, registerRollback }) => {
      for (const mark of marksToPublish) {
        const prevStatus = mark.status;
        mark.status = "published";
        mark.publishedBy = principal.sub;
        mark.publishedAt = now;
        await mark.save(session ? { session } : undefined);
        registerRollback(() => StudentMark.updateOne({ _id: mark._id }, { $set: { status: prevStatus } }));

        await MarksAuditHistory.create([{
          markId: mark._id,
          subjectAssignmentId: team.subjectAssignmentId,
          teamId: team._id,
          studentId: mark.studentId,
          stage,
          previousMarks: mark.obtainedMarks,
          newMarks: mark.obtainedMarks,
          previousMaxMarks: mark.maxMarks,
          newMaxMarks: mark.maxMarks,
          previousStatus: prevStatus,
          newStatus: "published",
          previousRemarks: mark.remarks || "",
          newRemarks: mark.remarks || "",
          changedById: principal.sub,
          changedByRole: principal.role,
          changedByName: actorName,
          reason: body.reason || `Published Review ${stage} marks`,
          changedAt: now,
        }], session ? { session } : undefined);

        newlyReleasedStudentIds.push(mark.studentId);
      }
    });

    // Publishing marks for a review stage marks the stage as evaluated/completed and advances progress.
    let evaluation = await ReviewEvaluation.findOne({ teamId: team._id, stage }).maxTimeMS(2000);
    if (!evaluation) {
      evaluation = new ReviewEvaluation({
        subjectAssignmentId: team.subjectAssignmentId,
        teamId: team._id,
        stage,
        evaluatorId: team.facultyId,
      });
    }
    if (evaluation.status !== "completed") {
      evaluation.status = "completed";
      evaluation.evaluatedAt = now;
      await evaluation.save();
    }
    const stageOrder = ["problem_selected", "team_formed", "project_approved", "review_1", "review_2", "review_3", "completed"];
    const targetStage = stage === 3 ? "completed" : `review_${stage}`;
    if (stageOrder.indexOf(targetStage) > stageOrder.indexOf(team.progressStage)) {
      team.progressStage = targetStage;
      await team.save();
    }

    await emitProjectNotifications(models, {
      title: `Review ${stage} marks released`,
      body: `Your individual marks for Review ${stage} in ${team.name} are now available.`,
      recipients: studentRecipients(newlyReleasedStudentIds),
      createdBy: principal.sub,
    });

    return marksToPublish;
  }

  async function exportSubjectMarksheet(principal, assignmentId) {
    const ctx = await academic.assertAssignmentFacultyAccess(principal, assignmentId, { allowCoordinatorRead: true });
    const { assignment, subject, classSection, faculty } = ctx;
    const configs = await ensureReviewConfigs(assignment._id);

    const [teams, members, students, statements, evals, marks, auditLogs] = await Promise.all([
      ProjectTeam.find({ subjectAssignmentId: assignment._id }).sort({ teamCode: 1 }).maxTimeMS(3000),
      TeamMember.find({ subjectAssignmentId: assignment._id, status: "active" }).maxTimeMS(3000),
      Student.find({ classSectionId: assignment.classSectionId }).sort({ rollNumber: 1 }).maxTimeMS(3000),
      ProblemStatement.find({ subjectAssignmentId: assignment._id }).maxTimeMS(3000),
      ReviewEvaluation.find({ subjectAssignmentId: assignment._id }).maxTimeMS(3000),
      StudentMark.find({ subjectAssignmentId: assignment._id }).maxTimeMS(3000),
      MarksAuditHistory.find({ subjectAssignmentId: assignment._id }).sort({ changedAt: -1 }).maxTimeMS(3000),
    ]);

    const stuMap = mapById(students);
    const teamMap = mapById(teams);
    const psMap = mapById(statements);
    const cfgMap = new Map(configs.map((c) => [c.stage, c]));

    const marksheetRows = [];
    for (const team of teams) {
      const tMembers = members.filter((m) => String(m.teamId) === String(team._id));
      const ps = team.problemStatementId ? psMap.get(String(team.problemStatementId)) : null;
      for (const mem of tMembers) {
        const stu = stuMap.get(String(mem.studentId));
        if (!stu) continue;
        const r1 = marks.find((m) => String(m.teamId) === String(team._id) && String(m.studentId) === String(stu._id) && m.stage === 1);
        const r2 = marks.find((m) => String(m.teamId) === String(team._id) && String(m.studentId) === String(stu._id) && m.stage === 2);
        const r3 = marks.find((m) => String(m.teamId) === String(team._id) && String(m.studentId) === String(stu._id) && m.stage === 3);
        const r1Max = r1?.maxMarks || cfgMap.get(1)?.maxMarks || 20;
        const r2Max = r2?.maxMarks || cfgMap.get(2)?.maxMarks || 30;
        const r3Max = r3?.maxMarks || cfgMap.get(3)?.maxMarks || 50;
        const totalObtained = (r1?.obtainedMarks || 0) + (r2?.obtainedMarks || 0) + (r3?.obtainedMarks || 0);
        const totalMax = r1Max + r2Max + r3Max;
        const pct = totalMax > 0 ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : 0;
        marksheetRows.push([
          stu.rollNumber,
          stu.name,
          classSection?.label || "",
          subject?.code || "",
          subject?.name || "",
          faculty?.name || "",
          team.teamCode,
          team.name,
          mem.role,
          ps?.title || "Not selected",
          r1 ? r1.obtainedMarks : "Pending",
          r1Max,
          r1?.status || "pending",
          r2 ? r2.obtainedMarks : "Pending",
          r2Max,
          r2?.status || "pending",
          r3 ? r3.obtainedMarks : "Pending",
          r3Max,
          r3?.status || "pending",
          totalObtained,
          totalMax,
          pct,
        ]);
      }
    }

    const teamRows = teams.map((team) => {
      const tMembers = members.filter((m) => String(m.teamId) === String(team._id));
      const leader = stuMap.get(String(team.leaderId));
      const ps = team.problemStatementId ? psMap.get(String(team.problemStatementId)) : null;
      const memberNames = tMembers.map((m) => {
        const s = stuMap.get(String(m.studentId));
        return s ? `${s.name} (${s.rollNumber})` : String(m.studentId);
      }).join("; ");
      const st = (stage) => evals.find((e) => String(e.teamId) === String(team._id) && e.stage === stage)?.status || "pending";
      return [
        team.teamCode,
        team.name,
        leader ? `${leader.name} (${leader.rollNumber})` : "",
        tMembers.length,
        memberNames,
        ps?.title || "Not selected",
        team.status,
        team.progressStage,
        st(1),
        st(2),
        st(3),
      ];
    });

    const auditRows = auditLogs.map((log) => {
      const stu = stuMap.get(String(log.studentId));
      const tm = teamMap.get(String(log.teamId));
      return [
        tm?.teamCode || "",
        stu?.rollNumber || "",
        stu?.name || "",
        `Review ${log.stage}`,
        log.previousMarks == null ? "-" : log.previousMarks,
        log.newMarks,
        log.newMaxMarks,
        log.previousStatus || "-",
        log.newStatus,
        log.changedByName,
        log.reason || "",
        log.changedAt ? new Date(log.changedAt).toISOString() : "",
      ];
    });

    const buffer = buildWorkbookBuffer([
      {
        name: "Subject Marksheet",
        headers: [
          "Roll Number", "Student Name", "Class", "Subject Code", "Subject", "Faculty",
          "Team ID", "Team Name", "Role", "Problem Statement",
          "Review 1 Marks", "Review 1 Max", "Review 1 Status",
          "Review 2 Marks", "Review 2 Max", "Review 2 Status",
          "Review 3 Marks", "Review 3 Max", "Review 3 Status",
          "Total Obtained", "Total Max", "Percentage %",
        ],
        rows: marksheetRows,
      },
      {
        name: "Team Details",
        headers: [
          "Team ID", "Team Name", "Team Leader", "Member Count", "Members",
          "Problem Statement", "Approval Status", "Progress Stage",
          "Review 1", "Review 2", "Review 3",
        ],
        rows: teamRows,
      },
      {
        name: "Marks Audit History",
        headers: [
          "Team ID", "Roll Number", "Student Name", "Stage",
          "Previous Marks", "New Marks", "Max Marks",
          "Previous Status", "New Status", "Changed By", "Reason", "Timestamp",
        ],
        rows: auditRows,
      },
    ]);

    const fileCode = (subject?.code || "SUBJECT").replace(/[^A-Za-z0-9_-]/g, "_");
    return {
      filename: `AIKYA_Marksheet_${fileCode}.xlsx`,
      buffer,
    };
  }

  return {
    DEFAULT_REVIEW_BLUEPRINTS,
    ensureReviewConfigs,
    getReviewConfigs,
    updateReviewConfig,
    createScheduleSlots,
    updateScheduleSlot,
    getTeamReviewMatrix,
    getTeamEvaluationDetail,
    saveReviewEvaluation,
    saveStudentMarks,
    publishStudentMarks,
    exportSubjectMarksheet,
  };
}

module.exports = { createEvaluationService, DEFAULT_REVIEW_BLUEPRINTS };
