const { z, id, text } = require("../validation");

const shortText = (max = 160) => text(max).min(1);
const optionalText = (max = 4000) => text(max).optional();
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");
const timeStr = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Time must be 24h HH:MM");
const emailStr = z.email().max(254);
const passwordStr = z.string().min(8).refine((v) => Buffer.byteLength(v) <= 72, "Password exceeds bcrypt limit");
const optionalUrl = z.union([
  z.literal(""),
  z.string().trim().max(500).refine((v) => /^https?:\/\//i.test(v), "URL must start with http:// or https://"),
]).optional();

const academicYearBody = z.strictObject({
  name: shortText(80),
  code: shortText(40),
  startDate: dateStr.optional(),
  endDate: dateStr.optional(),
  isCurrent: z.boolean().optional().default(false),
  status: z.enum(["active", "archived"]).optional().default("active"),
});

const semesterBody = z.strictObject({
  academicYearId: id,
  name: shortText(80),
  number: z.coerce.number().int().min(1).max(12),
  startDate: dateStr.optional(),
  endDate: dateStr.optional(),
  isCurrent: z.boolean().optional().default(false),
  status: z.enum(["active", "archived"]).optional().default("active"),
});

const classSectionBody = z.strictObject({
  departmentId: id,
  academicYearId: id,
  semesterId: id.optional(),
  program: shortText(80),
  yearOfStudy: z.coerce.number().int().min(1).max(6),
  section: shortText(20),
  label: shortText(140).optional(),
  maxStudents: z.coerce.number().int().min(1).max(60).optional().default(60),
  coordinatorId: id.nullable().optional(),
  status: z.enum(["active", "archived"]).optional().default("active"),
});

const studentBody = z.strictObject({
  rollNumber: shortText(40),
  name: shortText(160),
  email: emailStr,
  password: passwordStr.optional(),
  departmentId: id,
  classSectionId: id,
  academicYearId: id.optional(),
  semesterId: id.optional(),
  status: z.enum(["active", "inactive", "graduated"]).optional().default("active"),
});

const studentUpdateBody = studentBody.partial().refine((b) => Object.keys(b).length > 0, "No changes supplied");

const bulkStudentsBody = z.strictObject({
  departmentId: id,
  classSectionId: id,
  defaultPassword: passwordStr.optional(),
  students: z.array(
    z.strictObject({
      rollNumber: shortText(40),
      name: shortText(160),
      email: emailStr.optional(),
    })
  ).min(1).max(200),
});

const subjectBody = z.strictObject({
  code: shortText(40),
  name: shortText(160),
  departmentId: id,
  credits: z.coerce.number().min(0).max(20).optional().default(3),
  description: optionalText(2000),
  status: z.enum(["active", "archived"]).optional().default("active"),
});

const subjectAssignmentBody = z.strictObject({
  subjectId: id,
  classSectionId: id,
  departmentId: id.optional(),
  academicYearId: id.optional(),
  semesterId: id,
  facultyId: id,
  coordinatorId: id.nullable().optional(),
  defaultMinTeamSize: z.coerce.number().int().min(1).max(12).optional().default(2),
  defaultMaxTeamSize: z.coerce.number().int().min(1).max(12).optional().default(5),
  allowStudentTeamCreation: z.boolean().optional().default(true),
  allowStudentProblemSelection: z.boolean().optional().default(true),
  status: z.enum(["active", "completed", "archived"]).optional().default("active"),
});

const coordinatorScopeBody = z.strictObject({
  isCoordinator: z.boolean(),
  coordinatorDepartmentIds: z.array(id).max(30).optional().default([]),
});

const problemStatementBody = z.strictObject({
  subjectAssignmentId: id,
  title: shortText(220),
  description: shortText(5000),
  objectives: shortText(4000),
  expectedOutcomes: shortText(4000),
  technologies: z.array(text(80)).max(30).optional().default([]),
  instructions: optionalText(4000),
  submissionDeadline: z.iso.datetime({ offset: true }).or(dateStr),
  minTeamSize: z.coerce.number().int().min(1).max(12),
  maxTeamSize: z.coerce.number().int().min(1).max(12),
  status: z.enum(["draft", "published"]).optional().default("draft"),
});

const problemStatementUpdateBody = problemStatementBody
  .omit({ subjectAssignmentId: true })
  .partial()
  .extend({ status: z.enum(["draft", "published", "archived"]).optional() })
  .refine((b) => Object.keys(b).length > 0, "No changes supplied");

const createTeamBody = z.strictObject({
  subjectAssignmentId: id,
  name: shortText(140),
  problemStatementId: id.nullable().optional(),
  inviteeIds: z.array(id).max(11).optional().default([]),
  message: optionalText(500),
});

const inviteMemberBody = z.strictObject({
  inviteeId: id,
  message: optionalText(500),
});

const respondInvitationBody = z.strictObject({
  action: z.enum(["accept", "reject", "cancel"]),
});

const selectProblemBody = z.strictObject({
  problemStatementId: id,
  remarks: optionalText(1000),
});

const facultyUpdateTeamBody = z.strictObject({
  name: shortText(140).optional(),
  leaderId: id.optional(),
  addMemberIds: z.array(id).max(12).optional().default([]),
  removeMemberIds: z.array(id).max(12).optional().default([]),
  problemStatementId: id.nullable().optional(),
  status: z.enum(["forming", "pending_approval", "approved", "rejected"]).optional(),
  approvalNote: optionalText(1000),
  selectionStatus: z.enum(["none", "pending", "approved", "rejected", "modified"]).optional(),
  selectionNote: optionalText(1000),
});

const reviewSelectionBody = z.strictObject({
  action: z.enum(["approve", "reject", "modify"]),
  problemStatementId: id.optional(),
  remarks: optionalText(1000),
});

const criterionBody = z.strictObject({
  key: shortText(60),
  label: shortText(140),
  maxMarks: z.coerce.number().min(0).max(500),
  description: optionalText(400),
});

const reviewConfigBody = z.strictObject({
  title: shortText(120),
  description: optionalText(1000),
  maxMarks: z.coerce.number().min(1).max(1000),
  deadline: z.iso.datetime({ offset: true }).or(dateStr).nullable().optional(),
  criteria: z.array(criterionBody).max(15),
});

const createScheduleSlotsBody = z.strictObject({
  subjectAssignmentId: id,
  stage: z.coerce.number().int().min(1).max(3),
  slots: z.array(
    z.strictObject({
      date: dateStr,
      startTime: timeStr,
      endTime: timeStr,
      teamId: id.nullable().optional(),
      venue: optionalText(200),
      meetingLink: optionalUrl,
      notes: optionalText(1000),
    })
  ).min(1).max(40),
});

const updateScheduleBody = z.strictObject({
  teamId: id.nullable().optional(),
  date: dateStr.optional(),
  startTime: timeStr.optional(),
  endTime: timeStr.optional(),
  venue: optionalText(200),
  meetingLink: optionalUrl,
  status: z.enum(["available", "scheduled", "completed", "missed", "rescheduled", "cancelled"]).optional(),
  notes: optionalText(1000),
});

const evaluationBody = z.strictObject({
  stage: z.coerce.number().int().min(1).max(3),
  scheduleId: id.nullable().optional(),
  criteriaScores: z.array(
    z.strictObject({
      key: shortText(60),
      label: shortText(140),
      score: z.coerce.number().min(0).max(1000),
      maxMarks: z.coerce.number().min(0).max(1000),
      comment: optionalText(500),
    })
  ).max(15).optional().default([]),
  teamFeedback: optionalText(4000),
  improvementSuggestions: optionalText(4000),
  status: z.enum(["pending", "in_progress", "completed", "missed"]).optional().default("in_progress"),
});

const marksEntryBody = z.strictObject({
  stage: z.coerce.number().int().min(1).max(3),
  entries: z.array(
    z.strictObject({
      studentId: id,
      obtainedMarks: z.coerce.number().min(0).max(1000),
      maxMarks: z.coerce.number().min(1).max(1000).optional(),
      remarks: optionalText(1000),
      reason: optionalText(400),
      criteriaBreakdown: z.array(
        z.strictObject({
          key: shortText(60),
          label: shortText(140),
          score: z.coerce.number().min(0).max(1000),
          maxMarks: z.coerce.number().min(0).max(1000),
        })
      ).max(15).optional().default([]),
    })
  ).min(1).max(20),
});

const publishMarksBody = z.strictObject({
  stage: z.coerce.number().int().min(1).max(3),
  studentIds: z.array(id).max(20).optional(),
  reason: optionalText(400),
});

const submissionJsonBody = z.strictObject({
  title: shortText(200),
  description: optionalText(4000),
  submissionType: z.enum(["documentation", "presentation", "source_code", "demo", "combined"]).optional().default("combined"),
  githubUrl: optionalUrl,
  demoVideoUrl: optionalUrl,
});

const submissionStatusBody = z.strictObject({
  status: z.enum(["submitted", "under_review", "needs_revision", "approved"]),
  reviewRemarks: optionalText(2000),
});

const feedbackBody = z.strictObject({
  teamId: id,
  studentId: id.nullable().optional(),
  stage: z.coerce.number().int().min(1).max(3).nullable().optional(),
  scope: z.enum(["team", "individual"]),
  comment: shortText(4000),
  suggestions: optionalText(4000),
});

const consultationBody = z.strictObject({
  teamId: id,
  topic: shortText(200),
  question: shortText(3000),
  preferredSlot: optionalText(200),
});

const consultationReplyBody = z.strictObject({
  status: z.enum(["replied", "scheduled", "resolved"]).optional().default("replied"),
  facultyReply: shortText(3000),
  offeredSlot: optionalText(200),
});

const overviewQuery = z.strictObject({
  departmentId: id.optional(),
  academicYearId: id.optional(),
  semesterId: id.optional(),
  subjectId: id.optional(),
  classSectionId: id.optional(),
  facultyId: id.optional(),
  section: text(20).optional(),
  q: text(100).optional(),
});

module.exports = {
  academicYearBody,
  semesterBody,
  classSectionBody,
  studentBody,
  studentUpdateBody,
  bulkStudentsBody,
  subjectBody,
  subjectAssignmentBody,
  coordinatorScopeBody,
  problemStatementBody,
  problemStatementUpdateBody,
  createTeamBody,
  inviteMemberBody,
  respondInvitationBody,
  selectProblemBody,
  facultyUpdateTeamBody,
  reviewSelectionBody,
  reviewConfigBody,
  createScheduleSlotsBody,
  updateScheduleBody,
  evaluationBody,
  marksEntryBody,
  publishMarksBody,
  submissionJsonBody,
  submissionStatusBody,
  feedbackBody,
  consultationBody,
  consultationReplyBody,
  overviewQuery,
};
