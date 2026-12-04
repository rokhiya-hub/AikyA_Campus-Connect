const mongoose = require("mongoose");

const criteriaScoreSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, maxlength: 60 },
    label: { type: String, required: true, maxlength: 140 },
    score: { type: Number, required: true, min: 0, max: 1000 },
    maxMarks: { type: Number, required: true, min: 0, max: 1000 },
    comment: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const reviewEvaluationSchema = new mongoose.Schema(
  {
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    stage: { type: Number, required: true, enum: [1, 2, 3] },
    scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: "ReviewSchedule" },
    evaluatorId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    criteriaScores: { type: [criteriaScoreSchema], default: [] },
    teamFeedback: { type: String, trim: true, maxlength: 4000 },
    improvementSuggestions: { type: String, trim: true, maxlength: 4000 },
    status: { type: String, enum: ["pending", "in_progress", "completed", "missed"], default: "pending" },
    evaluatedAt: { type: Date },
  },
  { timestamps: true }
);

reviewEvaluationSchema.index({ teamId: 1, stage: 1 }, { unique: true, name: "team_review_stage_unique" });
reviewEvaluationSchema.index({ subjectAssignmentId: 1, stage: 1, status: 1 }, { name: "assignment_review_status" });

module.exports = mongoose.model("ReviewEvaluation", reviewEvaluationSchema);
