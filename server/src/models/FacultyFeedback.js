const mongoose = require("mongoose");

const facultyFeedbackSchema = new mongoose.Schema(
  {
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", default: null },
    stage: { type: Number, enum: [1, 2, 3, null], default: null },
    authorId: { type: String, required: true },
    authorRole: { type: String, enum: ["faculty", "coordinator", "admin"], required: true },
    authorName: { type: String, required: true, maxlength: 160 },
    scope: { type: String, enum: ["team", "individual"], required: true },
    comment: { type: String, required: true, trim: true, maxlength: 4000 },
    suggestions: { type: String, trim: true, maxlength: 4000 },
  },
  { timestamps: true }
);

facultyFeedbackSchema.index({ teamId: 1, createdAt: -1 }, { name: "feedback_team_timeline" });
facultyFeedbackSchema.index({ studentId: 1, createdAt: -1 }, { name: "feedback_student_timeline" });

module.exports = mongoose.model("FacultyFeedback", facultyFeedbackSchema);
