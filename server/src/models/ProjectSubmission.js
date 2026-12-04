const mongoose = require("mongoose");

const fileSchema = new mongoose.Schema(
  {
    fileId: { type: String, required: true },
    originalName: { type: String, required: true, maxlength: 260 },
    storedName: { type: String, required: true, maxlength: 260 },
    mimeType: { type: String, required: true, maxlength: 160 },
    size: { type: Number, required: true, min: 1 },
    category: { type: String, enum: ["documentation", "presentation", "supporting"], default: "documentation" },
  },
  { _id: false }
);

const projectSubmissionSchema = new mongoose.Schema(
  {
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectTeam", required: true },
    subjectAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SubjectAssignment", required: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    version: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 4000 },
    submissionType: {
      type: String,
      enum: ["documentation", "presentation", "source_code", "demo", "combined"],
      default: "combined",
    },
    githubUrl: { type: String, trim: true, maxlength: 500 },
    demoVideoUrl: { type: String, trim: true, maxlength: 500 },
    files: [fileSchema],
    status: {
      type: String,
      enum: ["submitted", "under_review", "needs_revision", "approved"],
      default: "submitted",
    },
    reviewRemarks: { type: String, trim: true, maxlength: 2000 },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

projectSubmissionSchema.index({ teamId: 1, version: -1 }, { unique: true, name: "team_submission_version_unique" });
projectSubmissionSchema.index({ subjectAssignmentId: 1, submittedAt: -1 }, { name: "assignment_submissions_lookup" });

module.exports = mongoose.model("ProjectSubmission", projectSubmissionSchema);
