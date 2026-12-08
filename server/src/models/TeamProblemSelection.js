const mongoose = require("mongoose");

const teamProblemSelectionSchema = new mongoose.Schema(
  {
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    problemStatementId: { type: mongoose.Schema.Types.ObjectId, ref: "ProblemStatement", required: true },
    previousProblemStatementId: { type: mongoose.Schema.Types.ObjectId, ref: "ProblemStatement" },
    requestedById: { type: String, required: true },
    requestedByRole: { type: String, enum: ["student", "faculty", "coordinator", "admin"], required: true },
    status: { type: String, enum: ["pending", "approved", "rejected", "modified"], default: "pending" },
    reviewedById: { type: String },
    reviewedByRole: { type: String },
    reviewedAt: { type: Date },
    remarks: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

teamProblemSelectionSchema.index({ teamId: 1, createdAt: -1 }, { name: "team_selection_history" });
teamProblemSelectionSchema.index({ subjectAssignmentId: 1, problemStatementId: 1 }, { name: "assignment_ps_selections" });

module.exports = mongoose.model("TeamProblemSelection", teamProblemSelectionSchema);
