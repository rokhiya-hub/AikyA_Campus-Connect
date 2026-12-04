const mongoose = require("mongoose");

const projectTeamSchema = new mongoose.Schema(
  {
    teamCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    normalizedName: { type: String, required: true, trim: true, lowercase: true, maxlength: 140 },
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    classSectionId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassSection", required: true },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    leaderId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    problemStatementId: { type: mongoose.Schema.Types.ObjectId, ref: "ProblemStatement", default: null },
    selectionStatus: { type: String, enum: ["none", "pending", "approved", "rejected", "modified"], default: "none" },
    selectionNote: { type: String, trim: true, maxlength: 1000 },
    status: { type: String, enum: ["forming", "pending_approval", "approved", "rejected"], default: "forming" },
    approvalNote: { type: String, trim: true, maxlength: 1000 },
    progressStage: {
      type: String,
      enum: ["problem_selected", "team_formed", "project_approved", "review_1", "review_2", "review_3", "completed"],
      default: "team_formed",
    },
  },
  { timestamps: true }
);

projectTeamSchema.pre("validate", function () {
  if (this.name) this.normalizedName = this.name.trim().toLowerCase();
});

projectTeamSchema.index({ subjectAssignmentId: 1, normalizedName: 1 }, { unique: true, name: "team_name_per_subject_unique" });
projectTeamSchema.index({ subjectAssignmentId: 1, teamCode: 1 }, { unique: true, name: "team_code_per_subject_unique" });
projectTeamSchema.index({ subjectAssignmentId: 1, status: 1 }, { name: "team_assignment_status" });

module.exports = mongoose.model("ProjectTeam", projectTeamSchema);
