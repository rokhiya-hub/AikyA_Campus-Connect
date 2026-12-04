const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Publishes targeted in-app notifications into AIKYA's existing Notification
 * model so project updates appear both in the Notification Center and Projects.
 */
async function emitProjectNotifications(models, {
  title,
  body,
  type = "project",
  recipients = [],
  occursAt = null,
  createdBy = "project-system",
}) {
  const Notification = models?.Notification;
  if (!Notification || !recipients.length) return [];

  const now = new Date();
  const expiresAt = occursAt && new Date(occursAt) > now
    ? new Date(new Date(occursAt).getTime() + 7 * 86400000)
    : new Date(now.getTime() + THIRTY_DAYS_MS);

  const uniqueRecipients = [...new Set(recipients.filter(Boolean))];
  const docs = [];
  for (const recipient of uniqueRecipients) {
    try {
      const doc = await Notification.create({
        title: String(title).slice(0, 160),
        body: String(body).slice(0, 2000),
        type,
        audience: "recipient",
        recipient,
        status: "scheduled",
        scheduledAt: now,
        expiresAt,
        ...(occursAt ? { occursAt: new Date(occursAt) } : {}),
        timezone: "Asia/Kolkata",
        verification: {
          status: "verified",
          source: "AIKYA Project Management",
          verifiedAt: now,
        },
        createdBy: String(createdBy),
      });
      docs.push(doc);
    } catch {
      // Do not fail primary project workflows if a non-critical notification fails.
    }
  }
  return docs;
}

function studentRecipients(studentIds) {
  return (studentIds || []).map((id) => `student:${String(id).toLowerCase()}`);
}

function facultyRecipient(facultyId) {
  return facultyId ? [`faculty:${String(facultyId).toLowerCase()}`] : [];
}

module.exports = {
  emitProjectNotifications,
  studentRecipients,
  facultyRecipient,
};
