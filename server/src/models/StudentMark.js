const mongoose = require("mongoose");

const markCriterionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, maxlength: 60 },
    label: { type: String, required: true, maxlength: 140 },
    score: { type: Number, required: true, min: 0, max: 1000 },
    maxMarks: { type: Number, required: true, min: 0, max: 1000 },
  },
  { _id: false }
);

const studentMarkSchema = new mongoose.Schema(
  {
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    stage: { type: Number, required: true, enum: [1, 2, 3] },
    evaluationId: { type: mongoose.Schema.Types.ObjectId, ref: "ReviewEvaluation" },
    criteriaBreakdown: { type: [markCriterionSchema], default: [] },
    obtainedMarks: { type: Number, required: true, min: 0, max: 1000 },
    maxMarks: { type: Number, required: true, min: 1, max: 1000 },
    remarks: { type: String, trim: true, maxlength: 1000 },
    status: { type: String, enum: ["draft", "published"], default: "draft" },
    enteredBy: { type: String, required: true },
    publishedBy: { type: String },
    publishedAt: { type: Date },
  },
  { timestamps: true }
);

studentMarkSchema.pre("validate", function () {
  if (this.obtainedMarks > this.maxMarks) {
    this.invalidate("obtainedMarks", "Obtained marks cannot exceed maximum marks");
  }
});

studentMarkSchema.index({ teamId: 1, studentId: 1, stage: 1 }, { unique: true, name: "student_mark_stage_unique" });
studentMarkSchema.index({ subjectAssignmentId: 1, studentId: 1, status: 1 }, { name: "student_assignment_marks_lookup" });

module.exports = mongoose.model("StudentMark", studentMarkSchema);
