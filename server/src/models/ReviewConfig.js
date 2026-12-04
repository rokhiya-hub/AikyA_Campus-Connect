const mongoose = require("mongoose");

const criterionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 60 },
    label: { type: String, required: true, trim: true, maxlength: 140 },
    maxMarks: { type: Number, required: true, min: 0, max: 500 },
    description: { type: String, trim: true, maxlength: 400 },
  },
  { _id: false }
);

const reviewConfigSchema = new mongoose.Schema(
  {
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    stage: { type: Number, required: true, enum: [1, 2, 3] },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000 },
    maxMarks: { type: Number, required: true, min: 1, max: 1000, default: 20 },
    deadline: { type: Date },
    criteria: { type: [criterionSchema], default: [] },
    updatedBy: { type: String },
  },
  { timestamps: true }
);

reviewConfigSchema.index({ subjectAssignmentId: 1, stage: 1 }, { unique: true, name: "review_config_unique" });

module.exports = mongoose.model("ReviewConfig", reviewConfigSchema);
