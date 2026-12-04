const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    rollNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    passwordHash: { type: String, select: false },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    classSectionId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassSection", required: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicYear" },
    semesterId: { type: mongoose.Schema.Types.ObjectId, ref: "Semester" },
    status: { type: String, enum: ["active", "inactive", "graduated"], default: "active" },
    tokenVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, result) => {
        delete result.passwordHash;
        delete result.tokenVersion;
        return result;
      },
    },
    toObject: {
      transform: (_doc, result) => {
        delete result.passwordHash;
        delete result.tokenVersion;
        return result;
      },
    },
  }
);

studentSchema.index({ rollNumber: 1 }, { unique: true, name: "student_roll_unique" });
studentSchema.index({ email: 1 }, { unique: true, name: "student_email_unique" });
studentSchema.index({ classSectionId: 1, status: 1 }, { name: "student_class_lookup" });

module.exports = mongoose.model("Student", studentSchema);
