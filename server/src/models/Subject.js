const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    credits: { type: Number, default: 3, min: 0, max: 20 },
    description: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { timestamps: true }
);

subjectSchema.index({ code: 1 }, { unique: true, name: "subject_code_unique" });
subjectSchema.index({ departmentId: 1, status: 1 }, { name: "subject_department_lookup" });

module.exports = mongoose.model("Subject", subjectSchema);
