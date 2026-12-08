const mongoose = require("mongoose");

const subjectAssignmentSchema = new mongoose.Schema(
  {
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    classSectionId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassSection", required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicYear", required: true },
    semesterId: { type: mongoose.Schema.Types.ObjectId, ref: "Semester", required: true },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    coordinatorId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty" },
    defaultMinTeamSize: { type: Number, default: 2, min: 1, max: 12 },
    defaultMaxTeamSize: { type: Number, default: 5, min: 1, max: 12 },
    allowStudentTeamCreation: { type: Boolean, default: true },
    allowStudentProblemSelection: { type: Boolean, default: true },
    status: { type: String, enum: ["active", "completed", "archived"], default: "active" },
  },
  { timestamps: true }
);

subjectAssignmentSchema.pre("validate", function () {
  if (this.defaultMinTeamSize > this.defaultMaxTeamSize) {
    this.invalidate("defaultMinTeamSize", "Minimum team size cannot exceed maximum team size");
  }
});

subjectAssignmentSchema.index(
  { subjectId: 1, classSectionId: 1, academicYearId: 1, semesterId: 1 },
  { unique: true, name: "subject_assignment_unique" }
);
subjectAssignmentSchema.index({ facultyId: 1, status: 1 }, { name: "subject_assignment_faculty" });
subjectAssignmentSchema.index({ classSectionId: 1, status: 1 }, { name: "subject_assignment_class" });

module.exports = mongoose.model("SubjectAssignment", subjectAssignmentSchema);
