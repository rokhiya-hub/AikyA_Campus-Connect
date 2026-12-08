const mongoose = require("mongoose");

const consultationRequestSchema = new mongoose.Schema(
  {
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    topic: { type: String, required: true, trim: true, maxlength: 200 },
    question: { type: String, required: true, trim: true, maxlength: 3000 },
    preferredSlot: { type: String, trim: true, maxlength: 200 },
    status: { type: String, enum: ["open", "replied", "scheduled", "resolved"], default: "open" },
    facultyReply: { type: String, trim: true, maxlength: 3000 },
    offeredSlot: { type: String, trim: true, maxlength: 200 },
    repliedAt: { type: Date },
    repliedBy: { type: String },
  },
  { timestamps: true }
);

consultationRequestSchema.index({ facultyId: 1, status: 1, createdAt: -1 }, { name: "consultation_faculty_queue" });
consultationRequestSchema.index({ teamId: 1, createdAt: -1 }, { name: "consultation_team_lookup" });

module.exports = mongoose.model("ConsultationRequest", consultationRequestSchema);
