const mongoose = require("mongoose");

const teamInvitationSchema = new mongoose.Schema(
  {
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    classSectionId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassSection", required: true },
    inviterId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    inviteeId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    message: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: ["pending", "accepted", "rejected", "cancelled"], default: "pending" },
    respondedAt: { type: Date },
  },
  { timestamps: true }
);

teamInvitationSchema.index(
  { teamId: 1, inviteeId: 1 },
  { unique: true, partialFilterExpression: { status: "pending" }, name: "pending_invitation_unique" }
);
teamInvitationSchema.index({ inviteeId: 1, status: 1, createdAt: -1 }, { name: "invitee_invitations_lookup" });

module.exports = mongoose.model("TeamInvitation", teamInvitationSchema);
