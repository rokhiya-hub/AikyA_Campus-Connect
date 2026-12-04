const mongoose = require("mongoose");

const classSectionSchema = new mongoose.Schema(
  {
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicYear", required: true },
    semesterId: { type: mongoose.Schema.Types.ObjectId, ref: "Semester" },
    program: { type: String, required: true, trim: true, maxlength: 80 },
    yearOfStudy: { type: Number, required: true, min: 1, max: 6 },
    section: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    label: { type: String, required: true, trim: true, maxlength: 140 },
    maxStudents: { type: Number, default: 60, min: 1, max: 60 },
    coordinatorId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty" },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { timestamps: true }
);

classSectionSchema.index(
  { departmentId: 1, academicYearId: 1, program: 1, yearOfStudy: 1, section: 1 },
  { unique: true, name: "class_section_unique" }
);

module.exports = mongoose.model("ClassSection", classSectionSchema);
