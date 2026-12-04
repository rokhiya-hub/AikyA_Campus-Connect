const mongoose = require("mongoose");

const reviewScheduleSchema = new mongoose.Schema(
  {
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    stage: { type: Number, required: true, enum: [1, 2, 3] },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", default: null },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    endTime: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    venue: { type: String, trim: true, maxlength: 200 },
    meetingLink: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ["available", "scheduled", "completed", "missed", "rescheduled", "cancelled"],
      default: "available",
    },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

reviewScheduleSchema.pre("validate", function () {
  if (this.startTime && this.endTime && this.startTime >= this.endTime) {
    this.invalidate("endTime", "End time must be after start time");
  }
});

reviewScheduleSchema.index({ facultyId: 1, date: 1, startTime: 1, endTime: 1 }, { name: "schedule_faculty_conflict_lookup" });
reviewScheduleSchema.index({ subjectAssignmentId: 1, stage: 1, date: 1 }, { name: "schedule_assignment_stage" });
reviewScheduleSchema.index({ teamId: 1, stage: 1 }, { name: "schedule_team_stage" });

module.exports = mongoose.model("ReviewSchedule", reviewScheduleSchema);
