const bcrypt = require("bcryptjs");
const { HttpError } = require("../../middleware/errors");
const { buildWorkbookBuffer } = require("./xlsxBuilder");

function mapById(rows) {
  return new Map((rows || []).map((row) => [String(row._id), row]));
}

function actorLabel(principal) {
  return principal.username || principal.sub;
}

function createAcademicService({ models }) {
  const {
    Department,
    Faculty,
    AcademicYear,
    Semester,
    ClassSection,
    Student,
    Subject,
    SubjectAssignment,
    ProjectTeam,
    TeamMember,
    ProblemStatement,
    ReviewEvaluation,
    ReviewSchedule,
    StudentMark,
    ProjectSubmission,
  } = models;

  async function requireRecord(Model, id, label) {
    const doc = await Model.findById(id).maxTimeMS(3000);
    if (!doc) throw new HttpError(404, `${label} not found`);
    return doc;
  }

  function coordinatorDepartmentIdsFor(principal, facultyDoc) {
    const raw = facultyDoc?.coordinatorDepartmentIds || principal?.coordinatorDepartmentIds || [];
    return raw.map(String);
  }

  async function assertCoordinatorScope(principal, departmentId) {
    if (principal.role === "admin") return { scopedDepartments: null };
    if (principal.role !== "coordinator" && !(principal.role === "faculty" && principal.isCoordinator)) {
      throw new HttpError(403, "Administrator or course coordinator access required");
    }
    const faculty = await Faculty.findById(principal.sub).maxTimeMS(2000);
    if (!faculty?.isCoordinator) {
      throw new HttpError(403, "Course coordinator access is not enabled for your account");
    }
    const deptIds = coordinatorDepartmentIdsFor(principal, faculty);
    if (departmentId && deptIds.length && !deptIds.includes(String(departmentId))) {
      throw new HttpError(403, "You are only authorized for your assigned department(s)");
    }
    return { scopedDepartments: deptIds, faculty };
  }

  async function resolveAssignment(assignmentId) {
    const assignment = await requireRecord(SubjectAssignment, assignmentId, "Subject assignment");
    const [subject, classSection, department, academicYear, semester, faculty] = await Promise.all([
      Subject.findById(assignment.subjectId).maxTimeMS(2000),
      ClassSection.findById(assignment.classSectionId).maxTimeMS(2000),
      Department.findById(assignment.departmentId).maxTimeMS(2000),
      AcademicYear.findById(assignment.academicYearId).maxTimeMS(2000),
      Semester.findById(assignment.semesterId).maxTimeMS(2000),
      Faculty.findById(assignment.facultyId).maxTimeMS(2000),
    ]);
    return { assignment, subject, classSection, department, academicYear, semester, faculty };
  }

  async function assertAssignmentFacultyAccess(principal, assignmentId, { allowCoordinatorRead = false } = {}) {
    const ctx = await resolveAssignment(assignmentId);
    const { assignment } = ctx;
    if (principal.role === "admin") return ctx;
    if (principal.role === "faculty" && String(assignment.facultyId) === String(principal.sub)) {
      return ctx;
    }
    if (allowCoordinatorRead && (principal.role === "coordinator" || (principal.role === "faculty" && principal.isCoordinator))) {
      const { scopedDepartments } = await assertCoordinatorScope(principal, assignment.departmentId);
      if (!scopedDepartments.length || scopedDepartments.includes(String(assignment.departmentId)) || String(assignment.coordinatorId) === String(principal.sub)) {
        return ctx;
      }
    }
    throw new HttpError(403, "You are not assigned to this subject and class workspace");
  }

  async function assertStudentAssignmentAccess(principal, assignmentId) {
    if (principal.role !== "student") {
      throw new HttpError(403, "Student account required");
    }
    const student = await Student.findById(principal.sub).maxTimeMS(2000);
    if (!student || student.status !== "active") {
      throw new HttpError(403, "Active student account required");
    }
    const ctx = await resolveAssignment(assignmentId);
    if (String(student.classSectionId) !== String(ctx.assignment.classSectionId)) {
      throw new HttpError(403, "You can only access projects assigned to your own class and section");
    }
    return { ...ctx, student };
  }

  async function enrichAssignments(assignments) {
    if (!assignments.length) return [];
    const [subjects, classes, departments, years, semesters, faculties, students, teams, statements, evals] = await Promise.all([
      Subject.find({}).maxTimeMS(3000),
      ClassSection.find({}).maxTimeMS(3000),
      Department.find({}).maxTimeMS(3000),
      AcademicYear.find({}).maxTimeMS(3000),
      Semester.find({}).maxTimeMS(3000),
      Faculty.find({}).maxTimeMS(3000),
      Student.find({ status: "active" }).maxTimeMS(3000),
      ProjectTeam.find({}).maxTimeMS(3000),
      ProblemStatement.find({ status: "published" }).maxTimeMS(3000),
      ReviewEvaluation.find({}).maxTimeMS(3000),
    ]);
    const subjectMap = mapById(subjects);
    const classMap = mapById(classes);
    const deptMap = mapById(departments);
    const yearMap = mapById(years);
    const semMap = mapById(semesters);
    const facMap = mapById(faculties);

    const studentsByClass = new Map();
    for (const s of students) {
      const k = String(s.classSectionId);
      studentsByClass.set(k, (studentsByClass.get(k) || 0) + 1);
    }
    const teamsByAssignment = new Map();
    for (const t of teams) {
      const k = String(t.subjectAssignmentId);
      if (!teamsByAssignment.has(k)) teamsByAssignment.set(k, []);
      teamsByAssignment.get(k).push(t);
    }
    const psByAssignment = new Map();
    for (const p of statements) {
      const k = String(p.subjectAssignmentId);
      psByAssignment.set(k, (psByAssignment.get(k) || 0) + 1);
    }
    const evalsByAssignment = new Map();
    for (const e of evals) {
      const k = String(e.subjectAssignmentId);
      if (!evalsByAssignment.has(k)) evalsByAssignment.set(k, []);
      evalsByAssignment.get(k).push(e);
    }

    return assignments.map((item) => {
      const raw = typeof item.toObject === "function" ? item.toObject() : item;
      const subject = subjectMap.get(String(raw.subjectId));
      const classSection = classMap.get(String(raw.classSectionId));
      const department = deptMap.get(String(raw.departmentId));
      const academicYear = yearMap.get(String(raw.academicYearId));
      const semester = semMap.get(String(raw.semesterId));
      const faculty = facMap.get(String(raw.facultyId));

      const aId = String(raw._id);
      const studentCount = studentsByClass.get(String(raw.classSectionId)) || 0;
      const aTeams = teamsByAssignment.get(aId) || [];
      const teamCount = aTeams.length;
      const activeTeams = aTeams.filter((t) => t.status === "approved").length;
      const problemCount = psByAssignment.get(aId) || 0;
      const aEvals = evalsByAssignment.get(aId) || [];
      const completedReviews = aEvals.filter((e) => e.status === "completed").length;
      const expectedReviews = teamCount * 3;
      const pendingReviews = Math.max(0, expectedReviews - completedReviews);
      const pendingEvaluations = aEvals.filter((e) => e.status !== "completed").length + Math.max(0, teamCount - Math.floor(aEvals.length / 3));

      return {
        ...raw,
        subject: subject ? { _id: subject._id, code: subject.code, name: subject.name, credits: subject.credits } : null,
        classSection: classSection ? { _id: classSection._id, label: classSection.label, program: classSection.program, yearOfStudy: classSection.yearOfStudy, section: classSection.section, maxStudents: classSection.maxStudents || 60 } : null,
        department: department ? { _id: department._id, name: department.name, code: department.code } : null,
        academicYear: academicYear ? { _id: academicYear._id, name: academicYear.name, code: academicYear.code } : null,
        semester: semester ? { _id: semester._id, name: semester.name, number: semester.number } : null,
        faculty: faculty ? { _id: faculty._id, name: faculty.name, designation: faculty.designation, departmentName: faculty.departmentName } : null,
        stats: {
          studentCount,
          teamCount,
          activeProjects: activeTeams,
          publishedProblemStatements: problemCount,
          completedReviews,
          pendingReviews,
          pendingEvaluations,
        },
      };
    });
  }

  async function listAcademicCatalog(principal) {
    const isAdmin = principal.role === "admin";
    let deptFilter = null;
    if (!isAdmin) {
      const { scopedDepartments } = await assertCoordinatorScope(principal);
      if (scopedDepartments.length) deptFilter = scopedDepartments;
    }

    const [departments, years, semesters, classes, subjects, faculties, students, assignments] = await Promise.all([
      Department.find({}).sort({ name: 1 }).maxTimeMS(3000),
      AcademicYear.find({}).sort({ code: -1 }).maxTimeMS(3000),
      Semester.find({}).sort({ number: 1 }).maxTimeMS(3000),
      ClassSection.find({}).sort({ yearOfStudy: 1, section: 1 }).maxTimeMS(3000),
      Subject.find({}).sort({ code: 1 }).maxTimeMS(3000),
      Faculty.find({}).sort({ name: 1 }).maxTimeMS(3000),
      Student.find({}).sort({ rollNumber: 1 }).maxTimeMS(3000),
      SubjectAssignment.find({}).sort({ createdAt: -1 }).maxTimeMS(3000),
    ]);

    const inScope = (deptId) => !deptFilter || deptFilter.includes(String(deptId));
    const filteredClasses = classes.filter((c) => inScope(c.departmentId));
    const filteredSubjects = subjects.filter((s) => inScope(s.departmentId));
    const filteredStudents = students.filter((s) => inScope(s.departmentId));
    const filteredAssignments = assignments.filter((a) => inScope(a.departmentId));

    return {
      departments,
      academicYears: years,
      semesters,
      classSections: filteredClasses,
      subjects: filteredSubjects,
      faculty: faculties.map((f) => ({
        _id: f._id,
        name: f.name,
        departmentId: f.departmentId,
        departmentName: f.departmentName,
        designation: f.designation,
        email: f.email,
        isCoordinator: !!f.isCoordinator,
        coordinatorDepartmentIds: f.coordinatorDepartmentIds || [],
      })),
      students: filteredStudents.map((s) => s.toJSON()),
      subjectAssignments: await enrichAssignments(filteredAssignments),
    };
  }

  async function createAcademicYear(body) {
    if (body.isCurrent) {
      const prev = await AcademicYear.find({ isCurrent: true }).maxTimeMS(2000);
      for (const row of prev) await AcademicYear.updateOne({ _id: row._id }, { $set: { isCurrent: false } });
    }
    return AcademicYear.create(body);
  }

  async function createSemester(body) {
    await requireRecord(AcademicYear, body.academicYearId, "Academic year");
    if (body.isCurrent) {
      const prev = await Semester.find({ academicYearId: body.academicYearId, isCurrent: true }).maxTimeMS(2000);
      for (const row of prev) await Semester.updateOne({ _id: row._id }, { $set: { isCurrent: false } });
    }
    return Semester.create(body);
  }

  async function createClassSection(body) {
    const dept = await requireRecord(Department, body.departmentId, "Department");
    await requireRecord(AcademicYear, body.academicYearId, "Academic year");
    if (body.semesterId) await requireRecord(Semester, body.semesterId, "Semester");
    if (body.coordinatorId) await requireRecord(Faculty, body.coordinatorId, "Coordinator faculty");
    const yearSuffix = body.yearOfStudy === 1 ? "1st" : body.yearOfStudy === 2 ? "2nd" : body.yearOfStudy === 3 ? "3rd" : `${body.yearOfStudy}th`;
    const label = body.label || `${yearSuffix} Year – ${dept.code} – Section ${body.section.toUpperCase()}`;
    return ClassSection.create({ ...body, label });
  }

  async function createSubject(body) {
    await requireRecord(Department, body.departmentId, "Department");
    return Subject.create(body);
  }

  async function assertClassCapacity(cls, additional = 1, excludeStudentId = null) {
    const cap = Math.min(60, cls.maxStudents || 60);
    const active = await Student.find({ classSectionId: cls._id, status: "active" }).maxTimeMS(2000);
    const count = excludeStudentId ? active.filter((s) => String(s._id) !== String(excludeStudentId)).length : active.length;
    if (count + additional > cap) {
      throw new HttpError(409, `Class "${cls.label}" cannot exceed maximum capacity of ${cap} students (currently ${count})`);
    }
  }

  async function createStudent(body) {
    await requireRecord(Department, body.departmentId, "Department");
    const cls = await requireRecord(ClassSection, body.classSectionId, "Class section");
    if (String(cls.departmentId) !== String(body.departmentId)) {
      throw new HttpError(400, "Student class section does not belong to the selected department");
    }
    if ((body.status || "active") === "active") {
      await assertClassCapacity(cls, 1);
    }
    const existing = await Student.findOne({ $or: [{ email: body.email.toLowerCase() }, { rollNumber: body.rollNumber.toUpperCase() }] }).maxTimeMS(2000);
    if (existing) throw new HttpError(409, "A student with this email or roll number already exists");

    const { password, ...rest } = body;
    const effectivePassword = password || body.rollNumber.trim().toUpperCase();
    if (Buffer.byteLength(effectivePassword) < 8 || Buffer.byteLength(effectivePassword) > 72) {
      throw new HttpError(400, "Student password must be 8–72 bytes (supply an explicit password for shorter roll numbers)");
    }
    const passwordHash = await bcrypt.hash(effectivePassword, 12);
    return Student.create({
      ...rest,
      academicYearId: body.academicYearId || cls.academicYearId,
      semesterId: body.semesterId || cls.semesterId,
      passwordHash,
    });
  }

  async function bulkCreateStudents(body) {
    await requireRecord(Department, body.departmentId, "Department");
    const cls = await requireRecord(ClassSection, body.classSectionId, "Class section");
    if (String(cls.departmentId) !== String(body.departmentId)) {
      throw new HttpError(400, "Class section does not belong to the selected department");
    }
    const cap = Math.min(60, cls.maxStudents || 60);
    let currentCount = await Student.countDocuments({ classSectionId: cls._id, status: "active" });
    const sharedHash = body.defaultPassword ? await bcrypt.hash(body.defaultPassword, 12) : null;
    const created = [];
    const skipped = [];

    for (const row of body.students) {
      const roll = row.rollNumber.trim().toUpperCase();
      const email = (row.email || `${roll.toLowerCase()}@adityauniversity.in`).trim().toLowerCase();
      const existing = await Student.findOne({ $or: [{ email }, { rollNumber: roll }] }).maxTimeMS(2000);
      if (existing) {
        skipped.push({ rollNumber: roll, reason: "Already exists" });
        continue;
      }
      if (currentCount >= cap) {
        skipped.push({ rollNumber: roll, reason: `Class maximum capacity (${cap}) reached` });
        continue;
      }
      if (!sharedHash && (Buffer.byteLength(roll) < 8 || Buffer.byteLength(roll) > 72)) {
        skipped.push({ rollNumber: roll, reason: "Roll number is under 8 chars; supply an initial password" });
        continue;
      }
      const passwordHash = sharedHash || (await bcrypt.hash(roll, 10));
      const doc = await Student.create({
        rollNumber: roll,
        name: row.name.trim(),
        email,
        passwordHash,
        departmentId: body.departmentId,
        classSectionId: body.classSectionId,
        academicYearId: cls.academicYearId,
        semesterId: cls.semesterId,
        status: "active",
      });
      currentCount += 1;
      created.push(doc.toJSON());
    }
    return { createdCount: created.length, skippedCount: skipped.length, created, skipped };
  }

  async function updateStudent(studentId, changes) {
    const student = await requireRecord(Student, studentId, "Student");
    const targetClassId = changes.classSectionId || student.classSectionId;
    const targetStatus = changes.status || student.status;
    if (changes.classSectionId) {
      const cls = await requireRecord(ClassSection, changes.classSectionId, "Class section");
      const deptId = changes.departmentId || student.departmentId;
      if (String(cls.departmentId) !== String(deptId)) {
        throw new HttpError(400, "Class section must belong to the student's department");
      }
    }
    if (targetStatus === "active") {
      const targetCls = await requireRecord(ClassSection, targetClassId, "Class section");
      await assertClassCapacity(targetCls, 1, student._id);
    }
    if (changes.email) {
      const dup = await Student.findOne({ email: changes.email.toLowerCase() }).maxTimeMS(2000);
      if (dup && String(dup._id) !== String(studentId)) throw new HttpError(409, "Email already assigned to another student");
    }
    if (changes.rollNumber) {
      const dup = await Student.findOne({ rollNumber: changes.rollNumber.toUpperCase() }).maxTimeMS(2000);
      if (dup && String(dup._id) !== String(studentId)) throw new HttpError(409, "Roll number already assigned to another student");
    }
    const { password, ...rest } = changes;
    student.set(rest);
    if (password) {
      student.passwordHash = await bcrypt.hash(password, 12);
      student.tokenVersion = (student.tokenVersion || 0) + 1;
    }
    if (changes.status && changes.status !== "active") {
      student.tokenVersion = (student.tokenVersion || 0) + 1;
    }
    await student.save();
    return student;
  }

  async function createSubjectAssignment(body) {
    const [subject, cls, semester, faculty] = await Promise.all([
      requireRecord(Subject, body.subjectId, "Subject"),
      requireRecord(ClassSection, body.classSectionId, "Class section"),
      requireRecord(Semester, body.semesterId, "Semester"),
      requireRecord(Faculty, body.facultyId, "Faculty"),
    ]);
    if (body.coordinatorId) await requireRecord(Faculty, body.coordinatorId, "Coordinator");
    const assignment = await SubjectAssignment.create({
      ...body,
      departmentId: body.departmentId || cls.departmentId || subject.departmentId,
      academicYearId: body.academicYearId || cls.academicYearId || semester.academicYearId,
    });
    const [enriched] = await enrichAssignments([assignment]);
    return enriched;
  }

  async function updateFacultyCoordinator(facultyId, body) {
    const faculty = await requireRecord(Faculty, facultyId, "Faculty");
    for (const deptId of body.coordinatorDepartmentIds || []) {
      await requireRecord(Department, deptId, "Department");
    }
    faculty.isCoordinator = body.isCoordinator;
    faculty.coordinatorDepartmentIds = body.isCoordinator ? body.coordinatorDepartmentIds : [];
    await faculty.save();
    return {
      _id: faculty._id,
      name: faculty.name,
      isCoordinator: faculty.isCoordinator,
      coordinatorDepartmentIds: faculty.coordinatorDepartmentIds,
    };
  }

  async function getOverviewReport(principal, filters = {}) {
    let allowedDepts = null;
    if (principal.role !== "admin") {
      const { scopedDepartments } = await assertCoordinatorScope(principal, filters.departmentId);
      if (scopedDepartments.length) allowedDepts = scopedDepartments;
    }

    const [departments, subjects, classes, assignments, teams, evals, schedules, marks, faculties, students, submissions] = await Promise.all([
      Department.find({}).maxTimeMS(3000),
      Subject.find({}).maxTimeMS(3000),
      ClassSection.find({}).maxTimeMS(3000),
      SubjectAssignment.find({}).maxTimeMS(3000),
      ProjectTeam.find({}).maxTimeMS(3000),
      ReviewEvaluation.find({}).maxTimeMS(3000),
      ReviewSchedule.find({}).maxTimeMS(3000),
      StudentMark.find({}).maxTimeMS(3000),
      Faculty.find({}).maxTimeMS(3000),
      Student.find({ status: "active" }).maxTimeMS(3000),
      ProjectSubmission.find({}).maxTimeMS(3000),
    ]);

    const classMap = mapById(classes);
    const deptMap = mapById(departments);
    const subjectMap = mapById(subjects);
    const facultyMap = mapById(faculties);

    const matchingAssignments = assignments.filter((a) => {
      if (allowedDepts && !allowedDepts.includes(String(a.departmentId))) return false;
      if (filters.departmentId && String(a.departmentId) !== String(filters.departmentId)) return false;
      if (filters.academicYearId && String(a.academicYearId) !== String(filters.academicYearId)) return false;
      if (filters.semesterId && String(a.semesterId) !== String(filters.semesterId)) return false;
      if (filters.subjectId && String(a.subjectId) !== String(filters.subjectId)) return false;
      if (filters.classSectionId && String(a.classSectionId) !== String(filters.classSectionId)) return false;
      if (filters.facultyId && String(a.facultyId) !== String(filters.facultyId)) return false;
      const cls = classMap.get(String(a.classSectionId));
      if (filters.section && cls?.section?.toUpperCase() !== filters.section.trim().toUpperCase()) return false;
      if (filters.q) {
        const q = filters.q.toLowerCase();
        const subj = subjectMap.get(String(a.subjectId));
        const fac = facultyMap.get(String(a.facultyId));
        const hay = `${subj?.name || ""} ${subj?.code || ""} ${cls?.label || ""} ${fac?.name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const assignmentIds = new Set(matchingAssignments.map((a) => String(a._id)));
    const matchingTeams = teams.filter((t) => assignmentIds.has(String(t.subjectAssignmentId)));
    const teamIds = new Set(matchingTeams.map((t) => String(t._id)));
    const matchingEvals = evals.filter((e) => assignmentIds.has(String(e.subjectAssignmentId)));
    const matchingMarks = marks.filter((m) => assignmentIds.has(String(m.subjectAssignmentId)));
    const matchingSubmissions = submissions.filter((s) => teamIds.has(String(s.teamId)));

    const assignedFacultyIds = new Set(matchingAssignments.map((a) => String(a.facultyId)));
    const participatingClassIds = new Set(matchingAssignments.map((a) => String(a.classSectionId)));
    const participatingSubjectIds = new Set(matchingAssignments.map((a) => String(a.subjectId)));
    const participatingDeptIds = new Set(matchingAssignments.map((a) => String(a.departmentId)));

    const completedTeams = matchingTeams.filter((t) => t.progressStage === "completed").length;
    const activeTeams = matchingTeams.filter((t) => t.status === "approved" && t.progressStage !== "completed").length;
    const completedReviews = matchingEvals.filter((e) => e.status === "completed").length;
    const totalExpectedReviews = matchingTeams.length * 3;
    const pendingReviews = Math.max(0, totalExpectedReviews - completedReviews);

    // Faculty workload aggregation
    const workloadMap = new Map();
    for (const assignment of matchingAssignments) {
      const fId = String(assignment.facultyId);
      const fac = facultyMap.get(fId);
      if (!workloadMap.has(fId)) {
        workloadMap.set(fId, {
          facultyId: fId,
          facultyName: fac?.name || "Unknown",
          departmentName: deptMap.get(String(assignment.departmentId))?.name || fac?.departmentName || "",
          subjectCount: 0,
          classCount: new Set(),
          teamCount: 0,
          studentCount: 0,
          completedReviews: 0,
          pendingReviews: 0,
        });
      }
      const row = workloadMap.get(fId);
      row.subjectCount += 1;
      row.classCount.add(String(assignment.classSectionId));
      const aTeams = matchingTeams.filter((t) => String(t.subjectAssignmentId) === String(assignment._id));
      row.teamCount += aTeams.length;
      row.studentCount += students.filter((s) => String(s.classSectionId) === String(assignment.classSectionId)).length;
      const aDone = matchingEvals.filter((e) => String(e.subjectAssignmentId) === String(assignment._id) && e.status === "completed").length;
      row.completedReviews += aDone;
      row.pendingReviews += Math.max(0, aTeams.length * 3 - aDone);
    }

    const facultyWorkload = [...workloadMap.values()].map((row) => ({
      ...row,
      classCount: row.classCount.size,
    }));

    // Department breakdown
    const deptBreakdownMap = new Map();
    for (const assignment of matchingAssignments) {
      const dId = String(assignment.departmentId);
      const dept = deptMap.get(dId);
      if (!deptBreakdownMap.has(dId)) {
        deptBreakdownMap.set(dId, {
          departmentId: dId,
          departmentName: dept?.name || "Department",
          departmentCode: dept?.code || "",
          assignments: 0,
          teams: 0,
          completedProjects: 0,
          submissions: 0,
          completedReviews: 0,
          expectedReviews: 0,
        });
      }
      const dRow = deptBreakdownMap.get(dId);
      dRow.assignments += 1;
      const aTeams = matchingTeams.filter((t) => String(t.subjectAssignmentId) === String(assignment._id));
      dRow.teams += aTeams.length;
      dRow.completedProjects += aTeams.filter((t) => t.progressStage === "completed").length;
      dRow.submissions += matchingSubmissions.filter((s) => String(s.subjectAssignmentId) === String(assignment._id)).length;
      dRow.completedReviews += matchingEvals.filter((e) => String(e.subjectAssignmentId) === String(assignment._id) && e.status === "completed").length;
      dRow.expectedReviews += aTeams.length * 3;
    }

    const departmentReports = [...deptBreakdownMap.values()].map((row) => ({
      ...row,
      reviewCompletionPct: row.expectedReviews ? Math.round((row.completedReviews / row.expectedReviews) * 100) : 0,
    }));

    // Class-wise analytics
    const classProgress = [...participatingClassIds].map((cId) => {
      const cls = classMap.get(cId);
      const cTeams = matchingTeams.filter((t) => String(t.classSectionId) === cId);
      const cDone = matchingEvals.filter((e) => cTeams.some((t) => String(t._id) === String(e.teamId)) && e.status === "completed").length;
      const cExp = cTeams.length * 3;
      const teamsWithSubs = new Set(matchingSubmissions.filter((s) => cTeams.some((t) => String(t._id) === String(s.teamId))).map((s) => String(s.teamId))).size;
      return {
        classSectionId: cId,
        label: cls?.label || "Class",
        teamCount: cTeams.length,
        approvedTeams: cTeams.filter((t) => t.status === "approved").length,
        completedProjects: cTeams.filter((t) => t.progressStage === "completed").length,
        reviewCompletionPct: cExp ? Math.round((cDone / cExp) * 100) : 0,
        submissionRatePct: cTeams.length ? Math.round((teamsWithSubs / cTeams.length) * 100) : 0,
      };
    });

    const enrichedAssignments = await enrichAssignments(matchingAssignments);

    return {
      cards: {
        totalDepartments: allowedDepts ? allowedDepts.length : participatingDeptIds.size || departments.length,
        totalSubjects: participatingSubjectIds.size,
        totalAssignedFaculty: assignedFacultyIds.size,
        totalParticipatingClasses: participatingClassIds.size,
        totalStudentTeams: matchingTeams.length,
        activeProjects: activeTeams,
        completedProjects: completedTeams,
        pendingReviews,
        completedReviews,
        reviewCompletionPct: totalExpectedReviews ? Math.round((completedReviews / totalExpectedReviews) * 100) : 0,
        publishedMarksCount: matchingMarks.filter((m) => m.status === "published").length,
      },
      assignments: enrichedAssignments,
      facultyWorkload,
      departmentReports,
      classProgress,
      recentTeams: matchingTeams.slice(0, 20).map((t) => ({
        _id: t._id,
        teamCode: t.teamCode,
        name: t.name,
        status: t.status,
        progressStage: t.progressStage,
        subjectName: subjectMap.get(String(t.subjectId))?.name || "",
        classLabel: classMap.get(String(t.classSectionId))?.label || "",
        facultyName: facultyMap.get(String(t.facultyId))?.name || "",
      })),
      upcomingSchedulesCount: schedules.filter((s) => assignmentIds.has(String(s.subjectAssignmentId)) && s.status === "scheduled").length,
    };
  }

  async function exportOverviewWorkbook(principal, filters = {}) {
    const report = await getOverviewReport(principal, filters);
    const {
      Department: DeptModel,
      ClassSection: ClassModel,
      Subject: SubModel,
      Faculty: FacModel,
      Student: StuModel,
      ProjectTeam: TeamModel,
      TeamMember: MemModel,
      ProblemStatement: PsModel,
      StudentMark: MarkModel,
    } = models;

    const assignmentIds = new Set(report.assignments.map((a) => String(a._id)));
    const [teams, members, students, statements, marks, classes, subjects, faculties, departments] = await Promise.all([
      TeamModel.find({}).maxTimeMS(3000),
      MemModel.find({ status: "active" }).maxTimeMS(3000),
      StuModel.find({}).maxTimeMS(3000),
      PsModel.find({}).maxTimeMS(3000),
      MarkModel.find({}).maxTimeMS(3000),
      ClassModel.find({}).maxTimeMS(3000),
      SubModel.find({}).maxTimeMS(3000),
      FacModel.find({}).maxTimeMS(3000),
      DeptModel.find({}).maxTimeMS(3000),
    ]);

    const filteredTeams = teams.filter((t) => assignmentIds.has(String(t.subjectAssignmentId)));
    const studentMap = mapById(students);
    const psMap = mapById(statements);
    const classMap = mapById(classes);
    const subMap = mapById(subjects);
    const facMap = mapById(faculties);
    const deptMap = mapById(departments);

    const marksRows = [];
    for (const team of filteredTeams) {
      const tMembers = members.filter((m) => String(m.teamId) === String(team._id));
      const cls = classMap.get(String(team.classSectionId));
      const sub = subMap.get(String(team.subjectId));
      const fac = facMap.get(String(team.facultyId));
      const dept = deptMap.get(String(cls?.departmentId));
      const ps = team.problemStatementId ? psMap.get(String(team.problemStatementId)) : null;

      for (const mem of tMembers) {
        const stu = studentMap.get(String(mem.studentId));
        if (!stu) continue;
        const r1 = marks.find((m) => String(m.teamId) === String(team._id) && String(m.studentId) === String(stu._id) && m.stage === 1);
        const r2 = marks.find((m) => String(m.teamId) === String(team._id) && String(m.studentId) === String(stu._id) && m.stage === 2);
        const r3 = marks.find((m) => String(m.teamId) === String(team._id) && String(m.studentId) === String(stu._id) && m.stage === 3);
        const totalObtained = (r1?.obtainedMarks || 0) + (r2?.obtainedMarks || 0) + (r3?.obtainedMarks || 0);
        const totalMax = (r1?.maxMarks || 0) + (r2?.maxMarks || 0) + (r3?.maxMarks || 0);
        const pct = totalMax > 0 ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : 0;
        marksRows.push([
          dept?.code || "",
          sub?.code || "",
          sub?.name || "",
          cls?.label || "",
          fac?.name || "",
          team.teamCode,
          team.name,
          ps?.title || "Not selected",
          stu.rollNumber,
          stu.name,
          mem.role,
          r1 ? r1.obtainedMarks : "Pending",
          r1 ? r1.maxMarks : "",
          r1?.status || "pending",
          r2 ? r2.obtainedMarks : "Pending",
          r2 ? r2.maxMarks : "",
          r2?.status || "pending",
          r3 ? r3.obtainedMarks : "Pending",
          r3 ? r3.maxMarks : "",
          r3?.status || "pending",
          totalObtained,
          totalMax,
          pct,
        ]);
      }
    }

    const deptRows = report.departmentReports.map((d) => [
      d.departmentCode,
      d.departmentName,
      d.assignments,
      d.teams,
      d.completedProjects,
      d.submissions,
      d.completedReviews,
      d.expectedReviews,
      `${d.reviewCompletionPct}%`,
    ]);

    const workloadRows = report.facultyWorkload.map((w) => [
      w.facultyName,
      w.departmentName,
      w.subjectCount,
      w.classCount,
      w.teamCount,
      w.studentCount,
      w.completedReviews,
      w.pendingReviews,
    ]);

    return buildWorkbookBuffer([
      {
        name: "Department Summary",
        headers: ["Dept Code", "Department", "Assignments", "Teams", "Completed Projects", "Submissions", "Completed Reviews", "Expected Reviews", "Completion %"],
        rows: deptRows,
      },
      {
        name: "Faculty Workload",
        headers: ["Faculty", "Department", "Assigned Subjects", "Classes", "Teams", "Students", "Completed Reviews", "Pending Reviews"],
        rows: workloadRows,
      },
      {
        name: "Student Marksheet",
        headers: [
          "Dept", "Subject Code", "Subject", "Class", "Faculty", "Team ID", "Team Name", "Problem Statement",
          "Roll Number", "Student Name", "Role",
          "R1 Marks", "R1 Max", "R1 Status",
          "R2 Marks", "R2 Max", "R2 Status",
          "R3 Marks", "R3 Max", "R3 Status",
          "Total Obtained", "Total Max", "Percentage %",
        ],
        rows: marksRows,
      },
    ]);
  }

  return {
    actorLabel,
    assertCoordinatorScope,
    resolveAssignment,
    assertAssignmentFacultyAccess,
    assertStudentAssignmentAccess,
    enrichAssignments,
    listAcademicCatalog,
    createAcademicYear,
    createSemester,
    createClassSection,
    createSubject,
    createStudent,
    bulkCreateStudents,
    updateStudent,
    createSubjectAssignment,
    updateFacultyCoordinator,
    getOverviewReport,
    exportOverviewWorkbook,
  };
}

module.exports = { createAcademicService };
