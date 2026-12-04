const mongoose = require("mongoose");

const problemStatementSchema = new mongoose.Schema(
  {
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    classSectionId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassSection", required: true },
    title: { type: String, required: true, trim: true, maxlength: 220 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    objectives: { type: String, required: true, trim: true, maxlength: 4000 },
    expectedOutcomes: { type: String, required: true, trim: true, maxlength: 4000 },
    technologies: [{ type: String, trim: true, maxlength: 80 }],
    instructions: { type: String, trim: true, maxlength: 4000 },
    submissionDeadline: { type: Date, required: true },
    minTeamSize: { type: Number, required: true, min: 1, max: 12, default: 2 },
    maxTeamSize: { type: Number, required: true, min: 1, max: 12, default: 5 },
    status: { type: String, enum: ["draft", "published", "archived"], default: "draft" },
    publishedAt: { type: Date },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

problemStatementSchema.pre("validate", function () {
  if (this.minTeamSize > this.maxTeamSize) {
    this.invalidate("minTeamSize", "Minimum team size cannot exceed maximum team size");
  }
});

problemStatementSchema.index({ subjectAssignmentId: 1, status: 1, createdAt: -1 }, { name: "ps_assignment_status" });
problemStatementSchema.index({ classSectionId: 1, status: 1 }, { name: "ps_class_status" });

module.exports = mongoose.model("ProblemStatement", problemStatementSchema);
