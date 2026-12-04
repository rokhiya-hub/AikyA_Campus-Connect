const fs = require("node:fs");
const express = require("express");
const { requireAuth, adminOnly } = require("../middleware/auth");
const { asyncRoute, HttpError } = require("../middleware/errors");
const { parse, validateId, validateQuery, z } = require("../validation");
const v = require("../validation/projects");
const { createAcademicService } = require("../services/projects/academicService");
const { createWorkflowService } = require("../services/projects/workflowService");
const { createEvaluationService } = require("../services/projects/evaluationService");
const { readMultipartSubmission, safeDisplayName } = require("../services/projects/fileStorage");
const { createAuditor } = require("../services/auditService");

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.admin) return next(new HttpError(401, "Authentication required"));
    const isCoordFaculty = roles.includes("coordinator") && req.admin.role === "faculty" && req.admin.isCoordinator;
    if (!roles.includes(req.admin.role) && !isCoordFaculty) {
      return next(new HttpError(403, "You do not have permission for this project operation"));
    }
    next();
  };
}

function createProjectRouter({ models, audit = createAuditor() }) {
  const router = express.Router();
  const academic = createAcademicService({ models });
  const workflow = createWorkflowService({ models, academic });
  const evaluation = createEvaluationService({ models, academic, workflow });

  router.use(requireAuth);

  // Admin & Course Coordinator academic catalog, reports, and configuration
  router.get("/admin/catalog", requireRoles("admin", "coordinator"), validateQuery(), asyncRoute(async (req, res) => {
    res.json(await academic.listAcademicCatalog(req.admin));
  }));

  router.get("/admin/overview", requireRoles("admin", "coordinator"), validateQuery(v.overviewQuery), asyncRoute(async (req, res) => {
    res.json(await academic.getOverviewReport(req.admin, req.validQuery));
  }));

  router.get("/admin/export", requireRoles("admin", "coordinator"), validateQuery(v.overviewQuery), asyncRoute(async (req, res) => {
    const buffer = await audit(req, "ProjectReport", "export", Object.keys(req.validQuery), () =>
      academic.exportOverviewWorkbook(req.admin, req.validQuery)
    );
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="AIKYA_Academic_Projects_Report.xlsx"',
      "X-Content-Type-Options": "nosniff",
    });
    res.send(buffer);
  }));

  router.post("/admin/academic-years", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.academicYearBody, req.body);
    const created = await audit(req, "AcademicYear", "create", Object.keys(body), () => academic.createAcademicYear(body));
    res.status(201).json(created);
  }));

  router.post("/admin/semesters", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.semesterBody, req.body);
    const created = await audit(req, "Semester", "create", Object.keys(body), () => academic.createSemester(body));
    res.status(201).json(created);
  }));

  router.post("/admin/class-sections", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.classSectionBody, req.body);
    const created = await audit(req, "ClassSection", "create", Object.keys(body), () => academic.createClassSection(body));
    res.status(201).json(created);
  }));

  router.post("/admin/subjects", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.subjectBody, req.body);
    const created = await audit(req, "Subject", "create", Object.keys(body), () => academic.createSubject(body));
    res.status(201).json(created);
  }));

  router.post("/admin/students", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.studentBody, req.body);
    const created = await audit(req, "Student", "create", Object.keys(body), () => academic.createStudent(body));
    res.status(201).json(created.toJSON());
  }));

  router.post("/admin/students/bulk", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.bulkStudentsBody, req.body);
    const result = await audit(req, "Student", "create", ["departmentId", "classSectionId", "students"], () => academic.bulkCreateStudents(body));
    res.status(201).json(result);
  }));

  router.put("/admin/students/:id", adminOnly, validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.studentUpdateBody, req.body);
    const updated = await audit(req, "Student", "update", Object.keys(body), () => academic.updateStudent(req.params.id, body));
    res.json(updated.toJSON());
  }));

  router.post("/admin/assignments", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.subjectAssignmentBody, req.body);
    const created = await audit(req, "SubjectAssignment", "create", Object.keys(body), () => academic.createSubjectAssignment(body));
    res.status(201).json(created);
  }));

  router.put("/admin/faculty/:id/coordinator", adminOnly, validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.coordinatorScopeBody, req.body);
    const updated = await audit(req, "Faculty", "update", ["isCoordinator", "coordinatorDepartmentIds"], () =>
      academic.updateFacultyCoordinator(req.params.id, body)
    );
    res.json(updated);
  }));

  // Role dashboards & isolated subject-class workspace
  router.get("/faculty/dashboard", requireRoles("faculty", "admin", "coordinator"), validateQuery(), asyncRoute(async (req, res) => {
    res.json(await workflow.getFacultyDashboard(req.admin));
  }));

  router.get("/student/dashboard", requireRoles("student"), validateQuery(), asyncRoute(async (req, res) => {
    res.json(await workflow.getStudentDashboard(req.admin));
  }));

  router.get("/assignments/:id/workspace", validateId, validateQuery(), asyncRoute(async (req, res) => {
    res.json(await workflow.getAssignmentWorkspace(req.admin, req.params.id));
  }));

  // Problem statements
  router.post("/problem-statements", requireRoles("faculty", "admin"), validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.problemStatementBody, req.body);
    const created = await audit(req, "ProblemStatement", "create", Object.keys(body), () =>
      workflow.createProblemStatement(req.admin, body)
    );
    res.status(201).json(created);
  }));

  router.put("/problem-statements/:id", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.problemStatementUpdateBody, req.body);
    const updated = await audit(req, "ProblemStatement", "update", Object.keys(body), () =>
      workflow.updateProblemStatement(req.admin, req.params.id, body)
    );
    res.json(updated);
  }));

  router.delete("/problem-statements/:id", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const result = await audit(req, "ProblemStatement", "delete", [], () =>
      workflow.deleteProblemStatement(req.admin, req.params.id)
    );
    res.json(result);
  }));

  // Team creation, invitations, problem selection & faculty modifications
  router.post("/teams", requireRoles("student"), validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.createTeamBody, req.body);
    const team = await audit(req, "ProjectTeam", "create", Object.keys(body), () =>
      workflow.createTeam(req.admin, body)
    );
    res.status(201).json(team);
  }));

  router.get("/teams/:id", validateId, validateQuery(), asyncRoute(async (req, res) => {
    const { team } = await workflow.assertTeamAccess(req.admin, req.params.id, { allowStudentMember: true });
    res.json(await workflow.enrichTeam(team));
  }));

  router.post("/teams/:id/invite", requireRoles("student"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.inviteMemberBody, req.body);
    const inv = await audit(req, "TeamInvitation", "create", Object.keys(body), () =>
      workflow.inviteToTeam(req.admin, req.params.id, body)
    );
    res.status(201).json(inv);
  }));

  router.post("/invitations/:id/respond", requireRoles("student"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.respondInvitationBody, req.body);
    const result = await audit(req, "TeamInvitation", "update", ["status"], () =>
      workflow.respondToInvitation(req.admin, req.params.id, body.action)
    );
    res.json(result);
  }));

  router.post("/teams/:id/select-problem", requireRoles("student"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.selectProblemBody, req.body);
    const team = await audit(req, "TeamProblemSelection", "create", Object.keys(body), () =>
      workflow.selectProblemStatement(req.admin, req.params.id, body)
    );
    res.json(team);
  }));

  router.post("/teams/:id/problem-review", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.reviewSelectionBody, req.body);
    const team = await audit(req, "TeamProblemSelection", "update", Object.keys(body), () =>
      workflow.reviewProblemSelection(req.admin, req.params.id, body)
    );
    res.json(team);
  }));

  router.put("/teams/:id/faculty", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.facultyUpdateTeamBody, req.body);
    const team = await audit(req, "ProjectTeam", "update", Object.keys(body), () =>
      workflow.facultyUpdateTeam(req.admin, req.params.id, body)
    );
    res.json(team);
  }));

  // Project submissions & authorized file downloads
  router.post("/teams/:id/submissions", requireRoles("student"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.submissionJsonBody, req.body);
    const sub = await audit(req, "ProjectSubmission", "submit", Object.keys(body), () =>
      workflow.createSubmission(req.admin, req.params.id, body, [])
    );
    res.status(201).json(sub);
  }));

  router.post("/teams/:id/submissions/upload", requireRoles("student"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    await workflow.assertTeamAccess(req.admin, req.params.id, { allowStudentMember: true });
    const { fields, files } = await readMultipartSubmission(req);
    const body = parse(v.submissionJsonBody, {
      title: fields.title || "",
      description: fields.description || "",
      submissionType: fields.submissionType || "combined",
      githubUrl: fields.githubUrl || "",
      demoVideoUrl: fields.demoVideoUrl || "",
    });
    const sub = await audit(req, "ProjectSubmission", "submit", [...Object.keys(body), "files"], () =>
      workflow.createSubmission(req.admin, req.params.id, body, files)
    );
    res.status(201).json(sub);
  }));

  router.put("/submissions/:id/status", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.submissionStatusBody, req.body);
    const updated = await audit(req, "ProjectSubmission", "update", Object.keys(body), () =>
      workflow.updateSubmissionStatus(req.admin, req.params.id, body)
    );
    res.json(updated);
  }));

  router.get("/submissions/:id/files/:fileId", validateId, validateQuery(), asyncRoute(async (req, res) => {
    const fileId = z.string().regex(/^[a-fA-F0-9-]{8,64}$/).parse(req.params.fileId);
    const { file, diskPath } = await workflow.authorizeSubmissionDownload(req.admin, req.params.id, fileId);
    if (!fs.existsSync(diskPath)) throw new HttpError(404, "Uploaded file is no longer available on disk");
    res.set({
      "Content-Type": file.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeDisplayName(file.originalName)}"`,
      "X-Content-Type-Options": "nosniff",
    });
    res.sendFile(diskPath);
  }));

  // Reviews, scheduling, evaluations, marks & Excel export
  router.get("/assignments/:id/reviews/config", validateId, validateQuery(), asyncRoute(async (req, res) => {
    res.json(await evaluation.getReviewConfigs(req.admin, req.params.id));
  }));

  router.put("/assignments/:id/reviews/config/:stage", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.reviewConfigBody, req.body);
    const updated = await audit(req, "ReviewConfig", "update", Object.keys(body), () =>
      evaluation.updateReviewConfig(req.admin, req.params.id, req.params.stage, body)
    );
    res.json(updated);
  }));

  router.get("/assignments/:id/reviews/matrix", requireRoles("faculty", "admin", "coordinator"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    res.json(await evaluation.getTeamReviewMatrix(req.admin, req.params.id));
  }));

  router.post("/schedules", requireRoles("faculty", "admin"), validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.createScheduleSlotsBody, req.body);
    const slots = await audit(req, "ReviewSchedule", "schedule", Object.keys(body), () =>
      evaluation.createScheduleSlots(req.admin, body)
    );
    res.status(201).json(slots);
  }));

  router.put("/schedules/:id", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.updateScheduleBody, req.body);
    const updated = await audit(req, "ReviewSchedule", "schedule", Object.keys(body), () =>
      evaluation.updateScheduleSlot(req.admin, req.params.id, body)
    );
    res.json(updated);
  }));

  router.get("/teams/:id/reviews/:stage", validateId, validateQuery(), asyncRoute(async (req, res) => {
    res.json(await evaluation.getTeamEvaluationDetail(req.admin, req.params.id, req.params.stage));
  }));

  router.put("/teams/:id/reviews/:stage/evaluate", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.evaluationBody, { ...req.body, stage: req.params.stage });
    const saved = await audit(req, "ReviewEvaluation", "evaluate", Object.keys(body), () =>
      evaluation.saveReviewEvaluation(req.admin, req.params.id, body)
    );
    res.json(saved);
  }));

  router.put("/teams/:id/marks", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.marksEntryBody, req.body);
    const saved = await audit(req, "StudentMark", "evaluate", ["stage", "entries"], () =>
      evaluation.saveStudentMarks(req.admin, req.params.id, body)
    );
    res.json(saved);
  }));

  router.post("/teams/:id/marks/publish", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.publishMarksBody, req.body);
    const published = await audit(req, "StudentMark", "publish", Object.keys(body), () =>
      evaluation.publishStudentMarks(req.admin, req.params.id, body)
    );
    res.json(published);
  }));

  router.get("/assignments/:id/export", requireRoles("faculty", "admin", "coordinator"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const { filename, buffer } = await audit(req, "StudentMark", "export", ["assignmentId"], () =>
      evaluation.exportSubjectMarksheet(req.admin, req.params.id)
    );
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    });
    res.send(buffer);
  }));

  // Faculty feedback & student consultation requests
  router.post("/feedback", requireRoles("faculty", "admin"), validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.feedbackBody, req.body);
    const entry = await audit(req, "FacultyFeedback", "create", Object.keys(body), () =>
      workflow.addFeedback(req.admin, body)
    );
    res.status(201).json(entry);
  }));

  router.post("/consultations", requireRoles("student"), validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.consultationBody, req.body);
    const entry = await audit(req, "ConsultationRequest", "create", Object.keys(body), () =>
      workflow.createConsultationRequest(req.admin, body)
    );
    res.status(201).json(entry);
  }));

  router.put("/consultations/:id/reply", requireRoles("faculty", "admin"), validateId, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.consultationReplyBody, req.body);
    const entry = await audit(req, "ConsultationRequest", "update", Object.keys(body), () =>
      workflow.replyConsultationRequest(req.admin, req.params.id, body)
    );
    res.json(entry);
  }));

  return router;
}

module.exports = createProjectRouter;
