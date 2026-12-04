const mongoose = require("mongoose");

const semesterSchema = new mongoose.Schema(
  {
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicYear", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    number: { type: Number, required: true, min: 1, max: 12 },
    startDate: { type: String, trim: true, maxlength: 20 },
    endDate: { type: String, trim: true, maxlength: 20 },
    isCurrent: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { timestamps: true }
);

semesterSchema.index({ academicYearId: 1, number: 1 }, { unique: true, name: "semester_year_number_unique" });

module.exports = mongoose.model("Semester", semesterSchema);
