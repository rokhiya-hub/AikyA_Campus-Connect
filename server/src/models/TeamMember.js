const mongoose = require("mongoose");

const teamMemberSchema = new mongoose.Schema(
  {
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    role: { type: String, enum: ["leader", "member"], default: "member" },
    status: { type: String, enum: ["active", "removed"], default: "active" },
    joinedAt: { type: Date, default: Date.now },
    removedAt: { type: Date },
  },
  { timestamps: true }
);

teamMemberSchema.index(
  { subjectAssignmentId: 1, studentId: 1 },
  { unique: true, partialFilterExpression: { status: "active" }, name: "one_active_team_per_student_subject" }
);
teamMemberSchema.index({ teamId: 1, status: 1 }, { name: "team_members_lookup" });
teamMemberSchema.index({ studentId: 1, status: 1 }, { name: "student_memberships_lookup" });

module.exports = mongoose.model("TeamMember", teamMemberSchema);
