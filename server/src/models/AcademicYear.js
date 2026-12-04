const mongoose = require("mongoose");

const academicYearSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    startDate: { type: String, trim: true, maxlength: 20 },
    endDate: { type: String, trim: true, maxlength: 20 },
    isCurrent: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { timestamps: true }
);

academicYearSchema.index({ code: 1 }, { unique: true, name: "academic_year_code_unique" });

module.exports = mongoose.model("AcademicYear", academicYearSchema);
