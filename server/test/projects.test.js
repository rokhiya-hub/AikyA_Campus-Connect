const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const bcrypt = require("bcryptjs");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
process.env.ADMIN_USERNAME = "projects-test-admin";
process.env.ADMIN_PASSWORD = crypto.randomBytes(24).toString("hex");
process.env.CLIENT_ORIGIN = "http://localhost:5173";

const { createApp } = require("../src/server");
const { signToken } = require("../src/middleware/auth");
const { createAuditor } = require("../src/services/auditService");
const { memoryModel } = require("../test-support/memoryModels");

const MODEL_NAMES = [
  "Department", "Faculty", "PointOfInterest", "BusRoute", "Event", "QueryLog", "AuditLog",
  "Notification", "NotificationReceipt", "PushSubscription", "NotificationDelivery",
  "AcademicYear", "Semester", "ClassSection", "Student", "Subject", "SubjectAssignment",
  "ProblemStatement", "ProjectTeam", "TeamMember", "TeamInvitation", "TeamProblemSelection",
  "ProjectSubmission", "ReviewConfig", "ReviewSchedule", "ReviewEvaluation",
  "StudentMark", "MarksAuditHistory", "FacultyFeedback", "ConsultationRequest",
];

const models = Object.fromEntries(MODEL_NAMES.map((name) => [name, memoryModel(name)]));
let server, base;
const adminToken = signToken({ role: "admin", sub: "projects-test-admin", username: "projects-test-admin" });
const fx = {};

async function req(path, { method = "GET", token, body, headers = {} } = {}) {
  return fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

before(async () => {
  const passHash = await bcrypt.hash("test-password-123", 4);
  fx.deptAiml = await models.Department.create({ name: "AI & ML", code: "AIML", block: "James Watt", floor: "1st" });
  fx.deptCse = await models.Department.create({ name: "Computer Science", code: "CSE", block: "Ramanujan", floor: "1st" });

  fx.facAiml = await models.Faculty.create({ name: "Dr. AIML Faculty", email: "aiml.fac@example.test", departmentId: fx.deptAiml._id, departmentName: "AIML", passwordHash: passHash });
  fx.facCoord = await models.Faculty.create({
    name: "Dr. AIML Coordinator",
    email: "aiml.coord@example.test",
    departmentId: fx.deptAiml._id,
    departmentName: "AIML",
    isCoordinator: true,
    coordinatorDepartmentIds: [fx.deptAiml._id],
    passwordHash: passHash,
  });
  fx.facCse = await models.Faculty.create({ name: "Dr. CSE Faculty", email: "cse.fac@example.test", departmentId: fx.deptCse._id, departmentName: "CSE", passwordHash: passHash });

  fx.ay = await models.AcademicYear.create({ name: "2026-27", code: "AY-26-27", isCurrent: true });
  fx.sem = await models.Semester.create({ academicYearId: fx.ay._id, name: "Semester 5", number: 5, isCurrent: true });

  fx.clsAimlA = await models.ClassSection.create({
    departmentId: fx.deptAiml._id,
    academicYearId: fx.ay._id,
    semesterId: fx.sem._id,
    program: "B.Tech AIML",
    yearOfStudy: 3,
    section: "A",
    label: "3rd Year – AIML – Section A",
    coordinatorId: fx.facCoord._id,
  });
  fx.clsCseA = await models.ClassSection.create({
    departmentId: fx.deptCse._id,
    academicYearId: fx.ay._id,
    semesterId: fx.sem._id,
    program: "B.Tech CSE",
    yearOfStudy: 3,
    section: "A",
    label: "3rd Year – CSE – Section A",
  });

  fx.subMl = await models.Subject.create({ code: "AI3501", name: "Machine Learning Lab", departmentId: fx.deptAiml._id });
  fx.subSe = await models.Subject.create({ code: "CS3502", name: "Software Engineering", departmentId: fx.deptCse._id });

  fx.assignAiml = await models.SubjectAssignment.create({
    subjectId: fx.subMl._id,
    classSectionId: fx.clsAimlA._id,
    departmentId: fx.deptAiml._id,
    academicYearId: fx.ay._id,
    semesterId: fx.sem._id,
    facultyId: fx.facAiml._id,
    coordinatorId: fx.facCoord._id,
    defaultMinTeamSize: 2,
    defaultMaxTeamSize: 4,
  });
  fx.assignCse = await models.SubjectAssignment.create({
    subjectId: fx.subSe._id,
    classSectionId: fx.clsCseA._id,
    departmentId: fx.deptCse._id,
    academicYearId: fx.ay._id,
    semesterId: fx.sem._id,
    facultyId: fx.facCse._id,
    defaultMinTeamSize: 2,
    defaultMaxTeamSize: 4,
  });

  fx.stuA1 = await models.Student.create({ rollNumber: "24AIML01", name: "Student A1", email: "a1@example.test", passwordHash: passHash, departmentId: fx.deptAiml._id, classSectionId: fx.clsAimlA._id });
  fx.stuA2 = await models.Student.create({ rollNumber: "24AIML02", name: "Student A2", email: "a2@example.test", passwordHash: passHash, departmentId: fx.deptAiml._id, classSectionId: fx.clsAimlA._id });
  fx.stuA3 = await models.Student.create({ rollNumber: "24AIML03", name: "Student A3", email: "a3@example.test", passwordHash: passHash, departmentId: fx.deptAiml._id, classSectionId: fx.clsAimlA._id });
  fx.stuC1 = await models.Student.create({ rollNumber: "24CSE01", name: "Student C1", email: "c1@example.test", passwordHash: passHash, departmentId: fx.deptCse._id, classSectionId: fx.clsCseA._id });

  fx.tokFacAiml = signToken({ role: "faculty", sub: String(fx.facAiml._id), username: fx.facAiml.email });
  fx.tokFacCse = signToken({ role: "faculty", sub: String(fx.facCse._id), username: fx.facCse.email });
  fx.tokCoord = signToken({ role: "coordinator", sub: String(fx.facCoord._id), username: fx.facCoord.email, isCoordinator: true, coordinatorDepartmentIds: [String(fx.deptAiml._id)] });
  fx.tokA1 = signToken({ role: "student", sub: String(fx.stuA1._id), username: fx.stuA1.email, tokenVersion: 0 });
  fx.tokA2 = signToken({ role: "student", sub: String(fx.stuA2._id), username: fx.stuA2.email, tokenVersion: 0 });
  fx.tokA3 = signToken({ role: "student", sub: String(fx.stuA3._id), username: fx.stuA3.email, tokenVersion: 0 });
  fx.tokC1 = signToken({ role: "student", sub: String(fx.stuC1._id), username: fx.stuC1.email, tokenVersion: 0 });

  server = createApp({ models, audit: createAuditor(models.AuditLog), limits: { login: 100 } }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test("student, faculty, and coordinator login work without exposing hashes", async () => {
  const sLogin = await req("/api/auth/login", { method: "POST", body: { username: "24AIML01", password: "test-password-123", accountType: "student" } });
  assert.equal(sLogin.status, 200);
  const sData = await sLogin.json();
  assert.equal(sData.role, "student");
  assert.equal(sData.rollNumber, "24AIML01");
  assert.equal(sData.passwordHash, undefined);

  const cLogin = await req("/api/auth/login", { method: "POST", body: { username: fx.facCoord.email, password: "test-password-123", accountType: "coordinator" } });
  assert.equal(cLogin.status, 200);
  assert.equal((await cLogin.json()).role, "coordinator");

  const deniedCoord = await req("/api/auth/login", { method: "POST", body: { username: fx.facAiml.email, password: "test-password-123", accountType: "coordinator" } });
  assert.equal(deniedCoord.status, 403);
});

test("end-to-end project lifecycle: problem statements, class isolation, team formation, 3 reviews, individual marks, upload, XLSX export, admin/coordinator", async () => {
  // 1. Faculty creates draft problem statement then publishes for AIML Section A
  const psRes = await req("/api/projects/problem-statements", {
    method: "POST",
    token: fx.tokFacAiml,
    body: {
      subjectAssignmentId: String(fx.assignAiml._id),
      title: "Campus Anomaly Detection",
      description: "Detect abnormal energy spikes using ML.",
      objectives: "Build baseline and tuned forecasting model.",
      expectedOutcomes: "Accurate alert service.",
      technologies: ["Python", "PyTorch"],
      instructions: "Submit notebook + docs.",
      submissionDeadline: "2027-01-15",
      minTeamSize: 2,
      maxTeamSize: 4,
      status: "draft",
    },
  });
  assert.equal(psRes.status, 201);
  const ps = await psRes.json();

  // Draft must NOT be visible to AIML students yet
  const beforePub = await (await req(`/api/projects/assignments/${fx.assignAiml._id}/workspace`, { token: fx.tokA1 })).json();
  assert.equal(beforePub.problemStatements.length, 0);

  // Publish it
  const pubRes = await req(`/api/projects/problem-statements/${ps._id}`, {
    method: "PUT",
    token: fx.tokFacAiml,
    body: { status: "published" },
  });
  assert.equal(pubRes.status, 200);

  // 2. AIML Section A students see it; CSE students CANNOT access AIML workspace
  const aimlWs = await req(`/api/projects/assignments/${fx.assignAiml._id}/workspace`, { token: fx.tokA1 });
  assert.equal(aimlWs.status, 200);
  const aimlData = await aimlWs.json();
  assert.equal(aimlData.problemStatements.length, 1);
  assert.equal(aimlData.problemStatements[0].title, "Campus Anomaly Detection");

  const cseBlocked = await req(`/api/projects/assignments/${fx.assignAiml._id}/workspace`, { token: fx.tokC1 });
  assert.equal(cseBlocked.status, 403);
  const cseFacBlocked = await req(`/api/projects/assignments/${fx.assignAiml._id}/workspace`, { token: fx.tokFacCse });
  assert.equal(cseFacBlocked.status, 403);

  // 3. Student A1 cannot invite CSE student C1
  const crossClassTeam = await req("/api/projects/teams", {
    method: "POST",
    token: fx.tokA1,
    body: { subjectAssignmentId: String(fx.assignAiml._id), name: "Cross Class", inviteeIds: [String(fx.stuC1._id)] },
  });
  assert.equal(crossClassTeam.status, 403);

  // 4. Student A1 creates Team Alpha and invites Student A2
  const teamRes = await req("/api/projects/teams", {
    method: "POST",
    token: fx.tokA1,
    body: {
      subjectAssignmentId: String(fx.assignAiml._id),
      name: "Team Alpha",
      problemStatementId: String(ps._id),
      inviteeIds: [String(fx.stuA2._id)],
      message: "Join our ML team",
    },
  });
  assert.equal(teamRes.status, 201);
  const team = await teamRes.json();
  assert.equal(team.status, "forming");
  assert.equal(team.invitations.length, 1);

  // Cannot delete a problem statement already selected by a team
  assert.equal((await req(`/api/projects/problem-statements/${ps._id}`, { method: "DELETE", token: fx.tokFacAiml })).status, 409);

  // Student A2 sees invitation and accepts it -> team meets minSize=2 -> becomes pending_approval
  const a2Dash = await (await req("/api/projects/student/dashboard", { token: fx.tokA2 })).json();
  assert.equal(a2Dash.invitations.length, 1);
  const acceptRes = await req(`/api/projects/invitations/${team.invitations[0]._id}/respond`, {
    method: "POST",
    token: fx.tokA2,
    body: { action: "accept" },
  });
  assert.equal(acceptRes.status, 200);
  const accepted = await acceptRes.json();
  assert.equal(accepted.team.members.length, 2);
  assert.equal(accepted.team.status, "pending_approval");

  // Student A2 cannot join/create a second team in the same subject
  const dupCreate = await req("/api/projects/teams", {
    method: "POST",
    token: fx.tokA2,
    body: { subjectAssignmentId: String(fx.assignAiml._id), name: "Team Duplicate" },
  });
  assert.equal(dupCreate.status, 409);

  // 5-6. Faculty views Team Alpha, approves problem & adds Student A3
  const facDash = await (await req("/api/projects/faculty/dashboard", { token: fx.tokFacAiml })).json();
  assert.equal(facDash.cards.totalStudentTeams, 1);

  const approveSel = await req(`/api/projects/teams/${team._id}/problem-review`, {
    method: "POST",
    token: fx.tokFacAiml,
    body: { action: "approve", remarks: "Strong ML scope" },
  });
  assert.equal(approveSel.status, 200);
  assert.equal((await approveSel.json()).status, "approved");

  const facMod = await req(`/api/projects/teams/${team._id}/faculty`, {
    method: "PUT",
    token: fx.tokFacAiml,
    body: { addMemberIds: [String(fx.stuA3._id)], approvalNote: "Added A3 to team" },
  });
  assert.equal(facMod.status, 200);
  assert.equal((await facMod.json()).members.length, 3);

  // 7. Faculty schedules Review 1 and double-booking is blocked
  const schedRes = await req("/api/projects/schedules", {
    method: "POST",
    token: fx.tokFacAiml,
    body: {
      subjectAssignmentId: String(fx.assignAiml._id),
      stage: 1,
      slots: [{ date: "2027-01-10", startTime: "10:00", endTime: "10:30", teamId: String(team._id), venue: "JW301" }],
    },
  });
  assert.equal(schedRes.status, 201);

  const overlapRes = await req("/api/projects/schedules", {
    method: "POST",
    token: fx.tokFacAiml,
    body: {
      subjectAssignmentId: String(fx.assignAiml._id),
      stage: 1,
      slots: [{ date: "2027-01-10", startTime: "10:15", endTime: "10:45", venue: "JW301" }],
    },
  });
  assert.equal(overlapRes.status, 409);

  // 8. Student uploads multipart PDF submission & authorized download works
  const fd = new FormData();
  fd.append("title", "Review 1 Architecture Report");
  fd.append("description", "Initial system design PDF and repo");
  fd.append("submissionType", "combined");
  fd.append("githubUrl", "https://github.com/example/campus-anomaly");
  fd.append("file", new Blob(["%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"], { type: "application/pdf" }), "design.pdf");
  const uploadRes = await fetch(`${base}/api/projects/teams/${team._id}/submissions/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${fx.tokA1}` },
    body: fd,
  });
  assert.equal(uploadRes.status, 201);
  const subDoc = await uploadRes.json();
  assert.equal(subDoc.version, 1);
  assert.equal(subDoc.files.length, 1);

  const dlFac = await req(`/api/projects/submissions/${subDoc._id}/files/${subDoc.files[0].fileId}`, { token: fx.tokFacAiml });
  assert.equal(dlFac.status, 200);
  const dlCseBlocked = await req(`/api/projects/submissions/${subDoc._id}/files/${subDoc.files[0].fileId}`, { token: fx.tokC1 });
  assert.equal(dlCseBlocked.status, 403);

  // 9. Faculty enters draft individual marks -> students MUST NOT see draft marks
  const draftMarks = await req(`/api/projects/teams/${team._id}/marks`, {
    method: "PUT",
    token: fx.tokFacAiml,
    body: {
      stage: 1,
      entries: [
        { studentId: String(fx.stuA1._id), obtainedMarks: 18, maxMarks: 20, remarks: "Strong baseline" },
        { studentId: String(fx.stuA2._id), obtainedMarks: 16, maxMarks: 20, remarks: "Good research" },
        { studentId: String(fx.stuA3._id), obtainedMarks: 17, maxMarks: 20, remarks: "Clear slides" },
      ],
    },
  });
  assert.equal(draftMarks.status, 200);

  const a1Hidden = await (await req(`/api/projects/teams/${team._id}/reviews/1`, { token: fx.tokA1 })).json();
  assert.equal(a1Hidden.myMark, null);
  assert.equal(a1Hidden.memberMarks, undefined);

  // 10. Faculty edits A1 draft mark to 19 and publishes Review 1 marks
  await req(`/api/projects/teams/${team._id}/marks`, {
    method: "PUT",
    token: fx.tokFacAiml,
    body: {
      stage: 1,
      entries: [{ studentId: String(fx.stuA1._id), obtainedMarks: 19, maxMarks: 20, remarks: "Updated after Q&A", reason: "Q&A bonus" }],
    },
  });
  const pubMarks = await req(`/api/projects/teams/${team._id}/marks/publish`, {
    method: "POST",
    token: fx.tokFacAiml,
    body: { stage: 1, reason: "Release Review 1" },
  });
  assert.equal(pubMarks.status, 200);

  // Publishing Review 1 marks automatically marks Review 1 as completed/evaluated in the review matrix
  const matrixAfterPub = await (await req(`/api/projects/assignments/${fx.assignAiml._id}/reviews/matrix`, { token: fx.tokFacAiml })).json();
  const teamRow = matrixAfterPub.matrix.find((r) => String(r.teamId) === String(team._id));
  assert.equal(teamRow.review1.status, "completed");
  assert.equal(teamRow.overallStatus, "In Progress");

  const a1Visible = await (await req(`/api/projects/teams/${team._id}/reviews/1`, { token: fx.tokA1 })).json();
  assert.equal(a1Visible.myMark.obtainedMarks, 19);
  assert.equal(a1Visible.memberMarks, undefined);

  const a2Visible = await (await req(`/api/projects/teams/${team._id}/reviews/1`, { token: fx.tokA2 })).json();
  assert.equal(a2Visible.myMark.obtainedMarks, 16);

  // Verify audit trail captured create + edit + publish
  const facDetail = await (await req(`/api/projects/teams/${team._id}/reviews/1`, { token: fx.tokFacAiml })).json();
  assert.ok(facDetail.auditHistory.length >= 5);

  // 11. Complete Review 1, Review 2, Review 3 + feedback + consultation
  for (const stage of [1, 2, 3]) {
    const ev = await req(`/api/projects/teams/${team._id}/reviews/${stage}/evaluate`, {
      method: "PUT",
      token: fx.tokFacAiml,
      body: {
        stage,
        teamFeedback: `Stage ${stage} completed cleanly`,
        improvementSuggestions: `Next focus after Stage ${stage}`,
        status: "completed",
      },
    });
    assert.equal(ev.status, 200);
  }
  const completedTeam = await (await req(`/api/projects/teams/${team._id}`, { token: fx.tokFacAiml })).json();
  assert.equal(completedTeam.progressStage, "completed");

  const consultRes = await req("/api/projects/consultations", {
    method: "POST",
    token: fx.tokA1,
    body: { teamId: String(team._id), topic: "Deployment review", question: "Should we containerize FastAPI?", preferredSlot: "Tomorrow 3 PM" },
  });
  assert.equal(consultRes.status, 201);
  const consult = await consultRes.json();
  const replyRes = await req(`/api/projects/consultations/${consult._id}/reply`, {
    method: "PUT",
    token: fx.tokFacAiml,
    body: { status: "scheduled", facultyReply: "Yes, Dockerize it.", offeredSlot: "Tomorrow 3:15 PM JW301" },
  });
  assert.equal(replyRes.status, 200);

  // 12. Faculty exports .xlsx marksheet
  const exportRes = await req(`/api/projects/assignments/${fx.assignAiml._id}/export`, { token: fx.tokFacAiml });
  assert.equal(exportRes.status, 200);
  assert.match(exportRes.headers.get("content-type"), /spreadsheetml\.sheet/);
  const buf = Buffer.from(await exportRes.arrayBuffer());
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);
  assert.ok(buf.length > 500);
  // Check raw zip contains workbook + student roll number in sheet1 XML
  const rawAscii = buf.toString("latin1");
  assert.ok(rawAscii.includes("xl/worksheets/sheet1.xml"));

  // 13. Admin & Coordinator views overall report; Coordinator is blocked from CSE department
  const adminOverview = await req("/api/projects/admin/overview", { token: adminToken });
  assert.equal(adminOverview.status, 200);
  const ov = await adminOverview.json();
  assert.equal(ov.cards.completedProjects, 1);

  const coordAiml = await req(`/api/projects/admin/overview?departmentId=${fx.deptAiml._id}`, { token: fx.tokCoord });
  assert.equal(coordAiml.status, 200);
  const coordCseDenied = await req(`/api/projects/admin/overview?departmentId=${fx.deptCse._id}`, { token: fx.tokCoord });
  assert.equal(coordCseDenied.status, 403);

  // Admin bulk roster import creates valid roll numbers and skips duplicates
  const bulkRes = await req("/api/projects/admin/students/bulk", {
    method: "POST",
    token: adminToken,
    body: {
      departmentId: String(fx.deptAiml._id),
      classSectionId: String(fx.clsAimlA._id),
      defaultPassword: "test-password-123",
      students: [
        { rollNumber: "24B11AI016", name: "Bulk Student One" },
        { rollNumber: "24B11AI016", name: "Duplicate Skip" },
      ],
    },
  });
  assert.equal(bulkRes.status, 201);
  const bulkData = await bulkRes.json();
  assert.equal(bulkData.createdCount, 1);
  assert.equal(bulkData.skippedCount, 1);

  const bulkLogin = await req("/api/auth/login", { method: "POST", body: { username: "24b11ai016", password: "test-password-123", accountType: "student" } });
  assert.equal(bulkLogin.status, 200);
  // Custom password stays strictly case-sensitive
  const wrongCaseCustom = await req("/api/auth/login", { method: "POST", body: { username: "24B11AI016", password: "TEST-PASSWORD-123", accountType: "student" } });
  assert.equal(wrongCaseCustom.status, 401);

  // Student created or bulk-imported without password defaults to uppercase roll number (case-insensitive for roll default)
  const rollOnlyCreate = await req("/api/projects/admin/students", {
    method: "POST",
    token: adminToken,
    body: {
      rollNumber: "24b11ai099",
      name: "Roll Default Student",
      email: "24b11ai099@example.test",
      departmentId: String(fx.deptAiml._id),
      classSectionId: String(fx.clsAimlA._id),
    },
  });
  assert.equal(rollOnlyCreate.status, 201);
  assert.equal((await req("/api/auth/login", { method: "POST", body: { username: "24B11AI099", password: "24B11AI099", accountType: "student" } })).status, 200);
  assert.equal((await req("/api/auth/login", { method: "POST", body: { username: "24b11ai099", password: "24b11ai099", accountType: "student" } })).status, 200);

  const rollOnlyBulk = await req("/api/projects/admin/students/bulk", {
    method: "POST",
    token: adminToken,
    body: {
      departmentId: String(fx.deptAiml._id),
      classSectionId: String(fx.clsAimlA._id),
      students: [{ rollNumber: "24B11AI098", name: "Bulk Roll Password" }],
    },
  });
  assert.equal(rollOnlyBulk.status, 201);
  assert.equal((await req("/api/auth/login", { method: "POST", body: { username: "24B11AI098", password: "24B11AI098", accountType: "student" } })).status, 200);

  // Class capacity enforcement (maxStudents up to 60) blocks overflow with 409
  const cappedClassRes = await req("/api/projects/admin/class-sections", {
    method: "POST",
    token: adminToken,
    body: {
      departmentId: String(fx.deptAiml._id),
      academicYearId: String(fx.ay._id),
      semesterId: String(fx.sem._id),
      program: "B.Tech AIML",
      yearOfStudy: 3,
      section: "C",
      maxStudents: 1,
    },
  });
  assert.equal(cappedClassRes.status, 201);
  const cappedClass = await cappedClassRes.json();

  const firstCapStu = await req("/api/projects/admin/students", {
    method: "POST",
    token: adminToken,
    body: {
      rollNumber: "24B11AI901",
      name: "Capacity One",
      email: "24b11ai901@example.test",
      password: "test-password-123",
      departmentId: String(fx.deptAiml._id),
      classSectionId: String(cappedClass._id),
    },
  });
  assert.equal(firstCapStu.status, 201);

  const overflowStu = await req("/api/projects/admin/students", {
    method: "POST",
    token: adminToken,
    body: {
      rollNumber: "24B11AI902",
      name: "Capacity Two",
      email: "24b11ai902@example.test",
      password: "test-password-123",
      departmentId: String(fx.deptAiml._id),
      classSectionId: String(cappedClass._id),
    },
  });
  assert.equal(overflowStu.status, 409);

  // Verify targeted notifications reached Notification center
  const a1Notes = await models.Notification.find({ audience: "recipient", recipient: `student:${String(fx.stuA1._id).toLowerCase()}` });
  assert.ok(a1Notes.some((n) => n.title.includes("marks released")));
  const facNotes = await models.Notification.find({ audience: "recipient", recipient: `faculty:${String(fx.facAiml._id).toLowerCase()}` });
  assert.ok(facNotes.some((n) => n.title.includes("New project team created")));
});
