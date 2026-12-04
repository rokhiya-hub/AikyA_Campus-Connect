require("dotenv").config();
const mongoose = require("mongoose");

const MODEL_NAMES = [
  "AcademicYear",
  "Semester",
  "ClassSection",
  "Student",
  "Subject",
  "SubjectAssignment",
  "ProblemStatement",
  "ProjectTeam",
  "TeamMember",
  "TeamInvitation",
  "TeamProblemSelection",
  "ProjectSubmission",
  "ReviewConfig",
  "ReviewSchedule",
  "ReviewEvaluation",
  "StudentMark",
  "MarksAuditHistory",
  "FacultyFeedback",
  "ConsultationRequest",
];

async function main() {
  if (process.argv.slice(2).join(" ") !== "--confirm-indexes" || !process.env.MONGODB_URI) {
    throw new Error("Explicit --confirm-indexes confirmation and MONGODB_URI required");
  }
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  try {
    for (const name of MODEL_NAMES) {
      await require(`../src/models/${name}`).createIndexes();
    }
    console.log("Project management indexes created additively; no existing records modified.");
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Project index setup failed:", err?.message || "unknown error");
    process.exitCode = 1;
  });
}
