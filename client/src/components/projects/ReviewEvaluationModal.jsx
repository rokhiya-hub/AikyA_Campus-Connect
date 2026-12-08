import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, History, Save } from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { SkeletonGrid } from "../ui.jsx";
import { formatDateTime, formatLabel, statusTone } from "./projectHelpers.js";

export default function ReviewEvaluationModal({ teamId, stage, onClose, onSaved }) {
  const { toast } = useToast();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [evalStatus, setEvalStatus] = useState("completed");
  const [teamFeedback, setTeamFeedback] = useState("");
  const [suggestions, setSuggestions] = useState("");
  const [criteriaScores, setCriteriaScores] = useState([]);
  const [markInputs, setMarkInputs] = useState({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.getTeamReviewDetail(teamId, stage);
      setDetail(data);
      const cfg = data.config;
      const ev = data.evaluation;
      setEvalStatus(ev?.status && ev.status !== "pending" ? ev.status : "completed");
      setTeamFeedback(ev?.teamFeedback || "");
      setSuggestions(ev?.improvementSuggestions || "");
      const existingScores = new Map((ev?.criteriaScores || []).map((c) => [c.key, c]));
      setCriteriaScores(
        (cfg?.criteria || []).map((c) => ({
          key: c.key,
          label: c.label,
          maxMarks: c.maxMarks,
          score: existingScores.get(c.key)?.score ?? 0,
          comment: existingScores.get(c.key)?.comment ?? "",
        }))
      );
      const inputs = {};
      for (const row of data.memberMarks || []) {
        inputs[row.studentId] = {
          obtainedMarks: row.mark ? String(row.mark.obtainedMarks) : "",
          maxMarks: String(row.mark?.maxMarks || cfg?.maxMarks || 20),
          remarks: row.mark?.remarks || "",
          status: row.mark?.status || "not_entered",
        };
      }
      setMarkInputs(inputs);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [teamId, stage]);

  useEffect(() => { load(); }, [load]);

  async function handleSaveEvaluation(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.saveReviewEvaluation(teamId, stage, {
        stage,
        criteriaScores: criteriaScores.map((c) => ({
          key: c.key,
          label: c.label,
          score: Number(c.score || 0),
          maxMarks: Number(c.maxMarks || 0),
          comment: c.comment || "",
        })),
        teamFeedback,
        improvementSuggestions: suggestions,
        status: evalStatus,
      });
      toast(`Review ${stage} evaluation saved`, "success");
      await load();
      onSaved?.();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  const criteriaTotal = criteriaScores.reduce((sum, c) => sum + Number(c.score || 0), 0);

  function applyCriteriaTotalToAll() {
    const cap = Number(detail?.config?.maxMarks || 20);
    const val = String(Math.min(cap, Math.max(0, criteriaTotal)));
    setMarkInputs((prev) => {
      const next = { ...prev };
      for (const sid of Object.keys(next)) {
        next[sid] = { ...next[sid], obtainedMarks: val };
      }
      return next;
    });
  }

  function buildMarkEntries() {
    return Object.entries(markInputs)
      .filter(([, val]) => val.obtainedMarks !== "")
      .map(([studentId, val]) => ({
        studentId,
        obtainedMarks: Number(val.obtainedMarks),
        maxMarks: Number(val.maxMarks || detail?.config?.maxMarks || 20),
        remarks: val.remarks || "",
        reason: reason.trim() || undefined,
      }));
  }

  async function handleSaveDraftMarks(e) {
    e.preventDefault();
    const entries = buildMarkEntries();
    if (!entries.length) {
      toast("Enter marks for at least one student first", "warning");
      return;
    }
    setBusy(true);
    try {
      await api.saveStudentMarks(teamId, { stage, entries });
      toast(`Review ${stage} individual marks saved as draft (not yet visible to students)`, "success");
      setReason("");
      await load();
      onSaved?.();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishMarks() {
    const entries = buildMarkEntries();
    if (!entries.length) {
      toast("Enter marks for at least one student before publishing", "warning");
      return;
    }
    if (!window.confirm(`Publish Review ${stage} marks to students in ${detail?.team?.name}? Students will be notified and will only see their own marks.`)) {
      return;
    }
    setBusy(true);
    try {
      await api.saveStudentMarks(teamId, { stage, entries });
      await api.publishStudentMarks(teamId, { stage, reason: reason.trim() || `Published Review ${stage} marks` });
      toast(`Review ${stage} marks published and marked as Evaluated`, "success");
      setReason("");
      await load();
      onSaved?.();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="prj-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Review ${stage} evaluation`}>
      <div className="prj-modal" style={{ maxWidth: 920 }}>
        <div className="prj-panel-head">
          <div>
            <span className="prj-badge info">Review {stage} Evaluation</span>
            <h3 style={{ marginTop: 6 }}>{detail?.team?.name || "Team"} ({detail?.team?.teamCode})</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {detail?.config?.title} · Max Marks: {detail?.config?.maxMarks}
            </p>
          </div>
          <button type="button" className="admin-btn" onClick={onClose}>Close</button>
        </div>

        {loading && <SkeletonGrid count={2} height={120} />}
        {error && <div className="admin-error" role="alert">{error}</div>}

        {!loading && detail && (
          <div className="prj-wrap">
            {/* Evaluation Criteria & Feedback */}
            <form className="prj-panel" onSubmit={handleSaveEvaluation}>
              <div className="prj-panel-head">
                <h4>Evaluation Criteria & Team Feedback</h4>
                <select value={evalStatus} onChange={(e) => setEvalStatus(e.target.value)} aria-label="Evaluation status">
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed / Evaluated</option>
                  <option value="missed">Missed</option>
                </select>
              </div>
              {criteriaScores.length > 0 && (
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead>
                      <tr><th>Criterion</th><th>Max</th><th>Score</th><th>Note</th></tr>
                    </thead>
                    <tbody>
                      {criteriaScores.map((c, idx) => (
                        <tr key={c.key}>
                          <td><strong>{c.label}</strong></td>
                          <td>{c.maxMarks}</td>
                          <td style={{ width: 95 }}>
                            <input
                              type="number"
                              min="0"
                              max={c.maxMarks}
                              step="0.5"
                              value={c.score}
                              onChange={(e) => setCriteriaScores((prev) => prev.map((row, i) => (i === idx ? { ...row, score: e.target.value } : row)))}
                              style={{ width: "100%", padding: "5px 8px", borderRadius: 8 }}
                            />
                          </td>
                          <td>
                            <input
                              value={c.comment}
                              onChange={(e) => setCriteriaScores((prev) => prev.map((row, i) => (i === idx ? { ...row, comment: e.target.value } : row)))}
                              placeholder="Criterion observation..."
                              style={{ width: "100%", padding: "5px 8px", borderRadius: 8 }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="prj-form-grid">
                <label className="admin-field">
                  <span>Team Feedback</span>
                  <textarea rows={2} value={teamFeedback} onChange={(e) => setTeamFeedback(e.target.value)} placeholder="Evaluation feedback for the team..." />
                </label>
                <label className="admin-field">
                  <span>Improvement Suggestions</span>
                  <textarea rows={2} value={suggestions} onChange={(e) => setSuggestions(e.target.value)} placeholder="Action items before next review..." />
                </label>
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <CheckCircle2 size={15} /> {busy ? "Saving..." : "Save Review Evaluation"}
                </button>
              </div>
            </form>

            {/* Individual Student Marks */}
            <form className="prj-panel" onSubmit={handleSaveDraftMarks}>
              <div className="prj-panel-head">
                <div>
                  <h4><Award size={16} /> Individual Student Marks (Review {stage})</h4>
                  <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                    Save as Draft or click Publish Marks directly to release each student's own mark and mark Review {stage} as Evaluated.
                  </p>
                </div>
                {criteriaScores.length > 0 && (
                  <button type="button" className="admin-btn small" onClick={applyCriteriaTotalToAll}>
                    Apply Criteria Total ({criteriaTotal}/{detail.config?.maxMarks || 20}) to All
                  </button>
                )}
              </div>
              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead>
                    <tr><th>Roll No</th><th>Student</th><th>Marks</th><th>Max</th><th>Remarks</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {(detail.memberMarks || []).map((row) => {
                      const st = markInputs[row.studentId] || { obtainedMarks: "", maxMarks: String(detail.config?.maxMarks || 20), remarks: "", status: "not_entered" };
                      return (
                        <tr key={row.studentId}>
                          <td>{row.rollNumber}</td>
                          <td><strong>{row.name}</strong> {row.role === "leader" ? <span className="prj-badge">Leader</span> : ""}</td>
                          <td style={{ width: 95 }}>
                            <input
                              type="number"
                              min="0"
                              max={st.maxMarks}
                              step="0.5"
                              aria-label={`Marks for ${row.name}`}
                              value={st.obtainedMarks}
                              onChange={(e) => setMarkInputs((prev) => ({ ...prev, [row.studentId]: { ...st, obtainedMarks: e.target.value } }))}
                              style={{ width: "100%", padding: "6px 8px", borderRadius: 8 }}
                            />
                          </td>
                          <td style={{ width: 85 }}>
                            <input
                              type="number"
                              min="1"
                              max="1000"
                              value={st.maxMarks}
                              onChange={(e) => setMarkInputs((prev) => ({ ...prev, [row.studentId]: { ...st, maxMarks: e.target.value } }))}
                              style={{ width: "100%", padding: "6px 8px", borderRadius: 8 }}
                            />
                          </td>
                          <td>
                            <input
                              value={st.remarks}
                              placeholder="Individual remarks..."
                              onChange={(e) => setMarkInputs((prev) => ({ ...prev, [row.studentId]: { ...st, remarks: e.target.value } }))}
                              style={{ width: "100%", padding: "6px 8px", borderRadius: 8 }}
                            />
                          </td>
                          <td><span className={`prj-badge ${statusTone(st.status)}`}>{formatLabel(st.status)}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="prj-inline" style={{ justifyContent: "space-between" }}>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional change reason for audit history..."
                  style={{ flex: 1, minWidth: 220, padding: "8px 10px", borderRadius: 10 }}
                />
                <div className="prj-inline">
                  <button type="submit" className="btn btn-soft" disabled={busy}>
                    <Save size={15} /> Save Draft Marks
                  </button>
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={handlePublishMarks}>
                    <Award size={15} /> Publish Marks
                  </button>
                </div>
              </div>
            </form>

            {/* Marks Audit History */}
            {(detail.auditHistory || []).length > 0 && (
              <div className="prj-panel">
                <h4><History size={16} /> Marks Modification Audit History</h4>
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead>
                      <tr><th>When</th><th>Student</th><th>Marks</th><th>Status</th><th>Changed By</th><th>Reason</th></tr>
                    </thead>
                    <tbody>
                      {detail.auditHistory.map((log) => {
                        const stu = detail.memberMarks.find((m) => String(m.studentId) === String(log.studentId));
                        return (
                          <tr key={log._id}>
                            <td>{formatDateTime(log.changedAt)}</td>
                            <td>{stu?.name || log.studentId}</td>
                            <td>{log.previousMarks ?? "—"} → <strong>{log.newMarks}/{log.newMaxMarks}</strong></td>
                            <td>{log.previousStatus || "—"} → {log.newStatus}</td>
                            <td>{log.changedByName}</td>
                            <td>{log.reason || "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
