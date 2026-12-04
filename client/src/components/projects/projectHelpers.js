export const LIFECYCLE_STEPS = [
  { key: "problem_selected", label: "Problem Selected" },
  { key: "team_formed", label: "Team Formed" },
  { key: "project_approved", label: "Approved" },
  { key: "review_1", label: "Review 1" },
  { key: "review_2", label: "Review 2" },
  { key: "review_3", label: "Review 3" },
  { key: "completed", label: "Completed" },
];

export function statusTone(status) {
  const s = String(status || "").toLowerCase();
  if (["approved", "published", "completed", "evaluated", "released", "accepted", "active", "resolved"].includes(s)) return "success";
  if (["pending", "pending_approval", "forming", "in_progress", "under_review", "rescheduled", "scheduled", "available", "needs_revision", "open", "draft"].includes(s)) return "warning";
  if (["rejected", "missed", "cancelled", "archived", "not released"].includes(s)) return "danger";
  return "info";
}

export function formatLabel(value) {
  return String(value || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

const ROLL_BRANCH_TO_DEPT = {
  AI: "AIML",
  DS: "AI&DS",
  IT: "IT",
  CS: "CSE",
  EC: "ECE",
  EE: "EEE",
  ME: "ME",
  CE: "CE",
  MN: "MIN",
  PT: "PET",
  AG: "AG",
};

/**
 * Parses Aditya University roll numbers such as 24B11AI016 (AIML),
 * 24B11DS001 (Data Science), 24B11IT001 (IT), 24B11CS001 (CSE) to suggest
 * the matching department code and university email.
 */
export function parseRollNumberHint(rollNumber) {
  const clean = String(rollNumber || "").trim().toUpperCase();
  const match = clean.match(/^(\d{2})[A-Z]\d{2}([A-Z]{2})[A-Z0-9]{1,5}$/);
  if (!match) return null;
  const deptCode = ROLL_BRANCH_TO_DEPT[match[2]] || null;
  return {
    rollNumber: clean,
    batchYear: match[1],
    branchCode: match[2],
    departmentCode: deptCode,
    suggestedEmail: `${clean.toLowerCase()}@adityauniversity.in`,
  };
}
