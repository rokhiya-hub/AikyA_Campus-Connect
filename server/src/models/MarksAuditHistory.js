const mongoose = require("mongoose");

const marksAuditHistorySchema = new mongoose.Schema(
  {
    markId: { type: mongoose.Schema.Types.ObjectId, ref: "StudentMark", required: true },
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    stage: { type: Number, required: true, enum: [1, 2, 3] },
    previousMarks: { type: Number, default: null },
    newMarks: { type: Number, required: true },
    previousMaxMarks: { type: Number, default: null },
    newMaxMarks: { type: Number, required: true },
    previousStatus: { type: String, default: null },
    newStatus: { type: String, required: true },
    previousRemarks: { type: String, default: null },
    newRemarks: { type: String, default: "" },
    changedById: { type: String, required: true },
    changedByRole: { type: String, required: true },
    changedByName: { type: String, required: true },
    reason: { type: String, trim: true, maxlength: 400 },
    changedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

marksAuditHistorySchema.index({ markId: 1, changedAt: -1 }, { name: "marks_audit_by_mark" });
marksAuditHistorySchema.index({ subjectAssignmentId: 1, changedAt: -1 }, { name: "marks_audit_by_assignment" });

module.exports = mongoose.model("MarksAuditHistory", marksAuditHistorySchema);
