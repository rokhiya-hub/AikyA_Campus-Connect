import { useCallback, useEffect, useState } from "react";
import {
  BarChart3, Calendar, CheckCircle2, Download, Edit3, FileSpreadsheet, FolderKanban, MessageSquare, Plus, Trash2, Users,
} from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { EmptyState, SkeletonGrid } from "../ui.jsx";
import ReviewEvaluationModal from "./ReviewEvaluationModal.jsx";
import { formatDate, formatDateTime, formatLabel, statusTone } from "./projectHelpers.js";

const emptyPsForm = () => ({
  title: "",
  description: "",
  objectives: "",
  expectedOutcomes: "",
  technologies: "",
  instructions: "",
  submissionDeadline: "",
  minTeamSize: 2,
  maxTeamSize: 4,
  status: "draft",
});

export default function FacultyProjectsDashboard() {
  const { toast } = useToast();
  const [dashboard, setDashboard] = useState(null);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [matrixData, setMatrixData] = useState(null);
  const [wsTab, setWsTab] = useState("statements");
  const [loading, setLoading] = useState(true);
  const [wsLoading, setWsLoading] = useState(false);
  const [error, setError] = useState("");

  // Problem statement modal/form
  const [psModalOpen, setPsModalOpen] = useState(false);
  const [editingPsId, setEditingPsId] = useState(null);
  const [psForm, setPsForm] = useState(emptyPsForm);

  // Team management modal
  const [editingTeam, setEditingTeam] = useState(null);
  const [teamEditState, setTeamEditState] = useState({ name: "", status: "approved", leaderId: "", problemStatementId: "", approvalNote: "", addMemberId: "" });

  // Review evaluation modal
  const [evalModal, setEvalModal] = useState(null); // { teamId, stage }

  // Schedule slot form
  const [slotForm, setSlotForm] = useState({ stage: 1, date: "", startTime: "10:00", endTime: "10:30", teamId: "", venue: "", meetingLink: "" });

  // Review config editing
  const [editingConfigStage, setEditingConfigStage] = useState(null);
  const [configDraft, setConfigDraft] = useState({ title: "", description: "", maxMarks: 20, deadline: "", criteria: [] });

  // Feedback & Consultation reply state
  const [feedbackForm, setFeedbackForm] = useState({ teamId: "", scope: "team", studentId: "", stage: "", comment: "", suggestions: "" });
  const [replyDrafts, setReplyDrafts] = useState({});

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.projectFacultyDashboard();
      setDashboard(data);
      setSelectedAssignmentId((prev) => prev || data.assignments?.[0]?._id || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWorkspace = useCallback(async (assignmentId) => {
    if (!assignmentId) return;
    setWsLoading(true);
    try {
      const [ws, mx] = await Promise.all([
        api.projectWorkspace(assignmentId),
        api.getReviewMatrix(assignmentId),
      ]);
      setWorkspace(ws);
      setMatrixData(mx);
      if (ws.teams?.length && !feedbackForm.teamId) {
        setFeedbackForm((prev) => ({ ...prev, teamId: ws.teams[0]._id }));
      }
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setWsLoading(false);
    }
  }, [toast]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);
  useEffect(() => { if (selectedAssignmentId) loadWorkspace(selectedAssignmentId); }, [selectedAssignmentId, loadWorkspace]);

  async function refreshAll() {
    await loadDashboard();
    if (selectedAssignmentId) await loadWorkspace(selectedAssignmentId);
  }

  function openNewPs() {
    setEditingPsId(null);
    setPsForm({
      ...emptyPsForm(),
      minTeamSize: workspace?.assignment?.defaultMinTeamSize || 2,
      maxTeamSize: workspace?.assignment?.defaultMaxTeamSize || 4,
    });
    setPsModalOpen(true);
  }

  function openEditPs(ps) {
    setEditingPsId(ps._id);
    setPsForm({
      title: ps.title,
      description: ps.description,
      objectives: ps.objectives,
      expectedOutcomes: ps.expectedOutcomes,
      technologies: (ps.technologies || []).join(", "),
      instructions: ps.instructions || "",
      submissionDeadline: ps.submissionDeadline ? new Date(ps.submissionDeadline).toISOString().slice(0, 10) : "",
      minTeamSize: ps.minTeamSize,
      maxTeamSize: ps.maxTeamSize,
      status: ps.status === "archived" ? "draft" : ps.status,
    });
    setPsModalOpen(true);
  }

  async function handleSavePs(e, forcedStatus) {
    e?.preventDefault?.();
    const payload = {
      ...(editingPsId ? {} : { subjectAssignmentId: workspace.assignment._id }),
      title: psForm.title.trim(),
      description: psForm.description.trim(),
      objectives: psForm.objectives.trim(),
      expectedOutcomes: psForm.expectedOutcomes.trim(),
      technologies: psForm.technologies.split(",").map((s) => s.trim()).filter(Boolean),
      instructions: psForm.instructions.trim(),
      submissionDeadline: psForm.submissionDeadline,
      minTeamSize: Number(psForm.minTeamSize),
      maxTeamSize: Number(psForm.maxTeamSize),
      status: forcedStatus || psForm.status,
    };
    try {
      if (editingPsId) await api.updateProblemStatement(editingPsId, payload);
      else await api.createProblemStatement(payload);
      toast(editingPsId ? "Problem statement updated" : "Problem statement created", "success");
      setPsModalOpen(false);
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleDeleteOrArchivePs(ps) {
    const inUse = (ps.selectedTeamCount || 0) > 0;
    const msg = inUse
      ? `"${ps.title}" is already selected by ${ps.selectedTeamCount} team(s). Archive it instead?`
      : `Delete "${ps.title}" permanently?`;
    if (!window.confirm(msg)) return;
    try {
      if (inUse) await api.updateProblemStatement(ps._id, { status: "archived" });
      else await api.deleteProblemStatement(ps._id);
      toast(inUse ? "Problem statement archived" : "Problem statement deleted", "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleProblemDecision(teamId, action) {
    let remarks = "";
    if (action === "reject") remarks = window.prompt("Reason for rejecting problem statement selection:", "") || "";
    try {
      await api.reviewTeamProblem(teamId, { action, remarks });
      toast(`Selection ${action}d`, "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function openEditTeam(team) {
    setEditingTeam(team);
    setTeamEditState({
      name: team.name,
      status: team.status,
      leaderId: team.leaderId || "",
      problemStatementId: team.problemStatementId || "",
      approvalNote: team.approvalNote || "",
      addMemberId: "",
    });
  }

  async function handleSaveTeamEdit(e) {
    e.preventDefault();
    try {
      await api.facultyUpdateTeam(editingTeam._id, {
        name: teamEditState.name.trim(),
        status: teamEditState.status,
        leaderId: teamEditState.leaderId || undefined,
        problemStatementId: teamEditState.problemStatementId || null,
        approvalNote: teamEditState.approvalNote,
        addMemberIds: teamEditState.addMemberId ? [teamEditState.addMemberId] : [],
      });
      toast("Team composition & details updated", "success");
      setEditingTeam(null);
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleRemoveTeamMember(teamId, studentId) {
    if (!window.confirm("Remove this student from the team?")) return;
    try {
      await api.facultyUpdateTeam(teamId, { removeMemberIds: [studentId] });
      toast("Member removed from team", "success");
      setEditingTeam(null);
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleCreateSchedule(e) {
    e.preventDefault();
    try {
      await api.createScheduleSlots({
        subjectAssignmentId: workspace.assignment._id,
        stage: Number(slotForm.stage),
        slots: [{
          date: slotForm.date,
          startTime: slotForm.startTime,
          endTime: slotForm.endTime,
          teamId: slotForm.teamId || null,
          venue: slotForm.venue.trim(),
          meetingLink: slotForm.meetingLink.trim(),
        }],
      });
      toast("Review slot published", "success");
      setSlotForm((prev) => ({ ...prev, teamId: "" }));
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleScheduleStatus(slotId, updates) {
    try {
      await api.updateScheduleSlot(slotId, updates);
      toast("Schedule updated", "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function startEditConfig(cfg) {
    setEditingConfigStage(cfg.stage);
    setConfigDraft({
      title: cfg.title,
      description: cfg.description || "",
      maxMarks: cfg.maxMarks,
      deadline: cfg.deadline ? new Date(cfg.deadline).toISOString().slice(0, 10) : "",
      criteria: (cfg.criteria || []).map((c) => ({ ...c })),
    });
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    try {
      await api.updateReviewConfig(workspace.assignment._id, editingConfigStage, {
        title: configDraft.title.trim(),
        description: configDraft.description.trim(),
        maxMarks: Number(configDraft.maxMarks),
        deadline: configDraft.deadline || null,
        criteria: configDraft.criteria.map((c) => ({
          key: c.key,
          label: c.label,
          maxMarks: Number(c.maxMarks),
          description: c.description || "",
        })),
      });
      toast(`Review ${editingConfigStage} configuration updated`, "success");
      setEditingConfigStage(null);
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleAddFeedback(e) {
    e.preventDefault();
    try {
      await api.addProjectFeedback({
        teamId: feedbackForm.teamId,
        scope: feedbackForm.scope,
        studentId: feedbackForm.scope === "individual" ? feedbackForm.studentId : null,
        stage: feedbackForm.stage ? Number(feedbackForm.stage) : null,
        comment: feedbackForm.comment.trim(),
        suggestions: feedbackForm.suggestions.trim(),
      });
      toast("Feedback added and student(s) notified", "success");
      setFeedbackForm((prev) => ({ ...prev, comment: "", suggestions: "" }));
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleSubmissionDecision(subId, status) {
    const reviewRemarks = window.prompt("Remarks for this submission (optional):", "") || "";
    try {
      await api.updateSubmissionStatus(subId, { status, reviewRemarks });
      toast("Submission status updated", "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleReplyConsultation(reqId) {
    const draft = replyDrafts[reqId];
    if (!draft?.facultyReply?.trim()) {
      toast("Enter a reply before sending", "warning");
      return;
    }
    try {
      await api.replyConsultation(reqId, {
        status: draft.offeredSlot?.trim() ? "scheduled" : "replied",
        facultyReply: draft.facultyReply.trim(),
        offeredSlot: draft.offeredSlot?.trim() || "",
      });
      toast("Consultation reply sent", "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  if (loading && !dashboard) return <SkeletonGrid count={7} height={120} />;
  if (error) return <div className="admin-error" role="alert">{error}</div>;
  if (!dashboard) return null;

  const { cards, assignments } = dashboard;
  const feedbackTeam = (workspace?.teams || []).find((t) => String(t._id) === String(feedbackForm.teamId));

  const totalTeamsCount = workspace?.teams?.length || 0;
  const completedReviewCount = (workspace?.evaluations || []).filter((e) => e.status === "completed").length;
  const reviewCompletionPct = totalTeamsCount ? Math.round((completedReviewCount / (totalTeamsCount * 3)) * 100) : 0;
  const teamsWithSub = new Set((workspace?.teams || []).filter((t) => (t.submissions || []).length > 0).map((t) => t._id)).size;
  const submissionRatePct = totalTeamsCount ? Math.round((teamsWithSub / totalTeamsCount) * 100) : 0;

  return (
    <div className="prj-wrap">
      {/* 7 Faculty Dashboard Overview Cards */}
      <div className="prj-kpi-grid">
        <div className="prj-kpi"><span className="prj-kpi-label">Assigned Subjects</span><span className="prj-kpi-val">{cards.assignedSubjects}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Assigned Classes</span><span className="prj-kpi-val">{cards.assignedClasses}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Total Student Teams</span><span className="prj-kpi-val">{cards.totalStudentTeams}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Active Projects</span><span className="prj-kpi-val">{cards.activeProjects}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Pending Reviews</span><span className="prj-kpi-val">{cards.pendingReviews}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Completed Reviews</span><span className="prj-kpi-val">{cards.completedReviews}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Pending Evaluations</span><span className="prj-kpi-val">{cards.pendingEvaluations}</span></div>
      </div>

      {/* Subject-Class Workspaces */}
      <div className="prj-panel">
        <div className="prj-panel-head">
          <div>
            <h3>Your Assigned Subject Workspaces</h3>
            <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>Each subject & class section maintains strict isolation of students, teams, statements, and evaluations.</p>
          </div>
        </div>
        {!assignments.length ? (
          <EmptyState icon="🎓" title="No project subjects assigned yet" subtitle="An administrator can assign subjects and class sections to your faculty profile." />
        ) : (
          <div className="prj-grid-3">
            {assignments.map((a) => {
              const selected = String(selectedAssignmentId) === String(a._id);
              return (
                <div key={a._id} className={`prj-card ${selected ? "selected" : ""}`} style={{ cursor: "pointer" }} onClick={() => setSelectedAssignmentId(a._id)}>
                  <div className="prj-panel-head">
                    <span className="prj-badge info">{a.subject?.code}</span>
                    <span className="prj-badge">{a.stats?.teamCount || 0} teams</span>
                  </div>
                  <h4>{a.subject?.name}</h4>
                  <div className="muted" style={{ fontSize: 13 }}>{a.classSection?.label}</div>
                  <div className="prj-inline" style={{ fontSize: 12.5, color: "var(--text-weak)" }}>
                    <span>Students: <strong>{a.stats?.studentCount || 0}</strong></span>
                    <span>·</span>
                    <span>Pending reviews: <strong>{a.stats?.pendingReviews || 0}</strong></span>
                  </div>
                  <div className="prj-inline">
                    <button type="button" className={`btn ${selected ? "btn-primary" : "btn-soft"}`}>
                      <FolderKanban size={14} /> {selected ? "Active Workspace" : "Open Workspace"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft"
                      onClick={(e) => { e.stopPropagation(); api.exportSubjectMarksheet(a._id, `AIKYA_${a.subject?.code || "Marksheet"}.xlsx`).catch((err) => toast(err.message, "error")); }}
                    >
                      <FileSpreadsheet size={14} /> Excel
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Subject Workspace */}
      {wsLoading && <SkeletonGrid count={4} height={140} />}
      {!wsLoading && workspace && (
        <div className="prj-panel">
          <div className="prj-panel-head">
            <div>
              <h3>{workspace.subject?.name} ({workspace.subject?.code}) — {workspace.classSection?.label}</h3>
              <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
                {workspace.students?.length || 0} enrolled students · {workspace.teams?.length || 0} teams · {workspace.problemStatements?.length || 0} problem statements
              </p>
            </div>
            <div className="prj-inline">
              <button type="button" className="btn btn-soft" onClick={() => api.exportSubjectMarksheet(workspace.assignment._id, `AIKYA_${workspace.subject?.code}.xlsx`).catch((err) => toast(err.message, "error"))}>
                <FileSpreadsheet size={15} /> Export Marksheet (.xlsx)
              </button>
              <button type="button" className="btn btn-primary" onClick={openNewPs}>
                <Plus size={15} /> Create Problem Statement
              </button>
            </div>
          </div>

          <div className="prj-tabs">
            {[
              ["statements", "Problem Statements"],
              ["teams", `Student Teams (${workspace.teams?.length || 0})`],
              ["reviews", "Reviews & Marks"],
              ["schedule", "Review Schedule"],
              ["submissions", "Submissions & Feedback"],
              ["consultations", "Consultations"],
              ["analytics", "Analytics"],
            ].map(([key, label]) => (
              <button key={key} type="button" className={`prj-tab ${wsTab === key ? "active" : ""}`} onClick={() => setWsTab(key)}>
                {label}
              </button>
            ))}
          </div>

          {/* 1. Problem Statements Tab */}
          {wsTab === "statements" && (
            !workspace.problemStatements.length ? (
              <EmptyState icon="📋" title="No problem statements yet" subtitle="Click Create Problem Statement to draft or publish one for this class." />
            ) : (
              <div className="prj-grid-2">
                {workspace.problemStatements.map((ps) => (
                  <div key={ps._id} className="prj-card">
                    <div className="prj-panel-head">
                      <h4>{ps.title}</h4>
                      <div className="prj-inline">
                        <span className={`prj-badge ${statusTone(ps.status)}`}>{formatLabel(ps.status)}</span>
                        <span className="prj-badge info">{ps.selectedTeamCount} teams</span>
                      </div>
                    </div>
                    <p style={{ margin: 0, fontSize: 13 }}>{ps.description}</p>
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      Team size: {ps.minTeamSize}–{ps.maxTeamSize} · Deadline: {formatDate(ps.submissionDeadline)}
                    </div>
                    {(ps.technologies || []).length > 0 && (
                      <div className="prj-inline">{ps.technologies.map((t) => <span key={t} className="prj-badge">{t}</span>)}</div>
                    )}
                    <div className="prj-inline">
                      <button type="button" className="btn btn-soft" onClick={() => openEditPs(ps)}><Edit3 size={14} /> Edit</button>
                      {ps.status === "draft" && (
                        <button type="button" className="btn btn-primary" onClick={() => api.updateProblemStatement(ps._id, { status: "published" }).then(() => { toast("Published to class", "success"); refreshAll(); })}>
                          Publish
                        </button>
                      )}
                      <button type="button" className="btn btn-soft" onClick={() => handleDeleteOrArchivePs(ps)}>
                        <Trash2 size={14} /> {ps.selectedTeamCount > 0 ? "Archive" : "Delete"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {/* 2. Student Teams Tab */}
          {wsTab === "teams" && (
            !workspace.teams.length ? (
              <EmptyState icon="👥" title="No student teams formed yet" subtitle="Students in this class section will appear here as they form teams." />
            ) : (
              <div className="prj-grid-2">
                {workspace.teams.map((t) => (
                  <div key={t._id} className="prj-card">
                    <div className="prj-panel-head">
                      <div>
                        <span className="prj-badge info">{t.teamCode}</span>
                        <h4 style={{ marginTop: 4 }}>{t.name}</h4>
                      </div>
                      <span className={`prj-badge ${statusTone(t.status)}`}>{formatLabel(t.status)}</span>
                    </div>
                    <div style={{ fontSize: 13 }}>
                      <strong>Leader:</strong> {t.leader?.name} ({t.leader?.rollNumber})
                    </div>
                    <div>
                      <strong style={{ fontSize: 12, display: "block", marginBottom: 4 }}>Active Members ({(t.members || []).length})</strong>
                      <div className="prj-inline">
                        {(t.members || []).map((m) => <span key={m._id} className="prj-badge">{m.name} ({m.rollNumber})</span>)}
                      </div>
                    </div>
                    {(t.invitations || []).some((inv) => inv.status === "pending") && (
                      <div>
                        <strong style={{ fontSize: 12, display: "block", marginBottom: 4 }} className="muted">
                          Pending Team Invites ({t.invitations.filter((inv) => inv.status === "pending").length})
                        </strong>
                        <div className="prj-inline">
                          {t.invitations.filter((inv) => inv.status === "pending").map((inv) => (
                            <span key={inv._id} className="prj-badge warning">{inv.inviteeName} ({inv.inviteeRollNumber}) · Pending</span>
                          ))}
                        </div>
                      </div>
                    )}
                    <div style={{ fontSize: 13 }}>
                      <strong>Problem Statement:</strong> {t.problemStatement?.title || "Not selected"}
                      {" "}
                      <span className={`prj-badge ${statusTone(t.selectionStatus)}`}>{formatLabel(t.selectionStatus)}</span>
                    </div>
                    <div className="prj-inline">
                      <button type="button" className="btn btn-soft" onClick={() => openEditTeam(t)}><Edit3 size={14} /> Edit / Approve Team</button>
                      {t.problemStatementId && t.selectionStatus === "pending" && (
                        <>
                          <button type="button" className="btn btn-primary" onClick={() => handleProblemDecision(t._id, "approve")}>Approve Selection</button>
                          <button type="button" className="btn btn-soft" onClick={() => handleProblemDecision(t._id, "reject")}>Reject</button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {/* 3. Reviews & Marks Matrix Tab */}
          {wsTab === "reviews" && (
            <div className="prj-wrap">
              <div className="prj-grid-3">
                {(matrixData?.configs || []).map((cfg) => (
                  <div key={cfg.stage} className="prj-card">
                    <div className="prj-panel-head">
                      <strong>Review {cfg.stage}</strong>
                      <span className="prj-badge info">Max {cfg.maxMarks}</span>
                    </div>
                    <div style={{ fontSize: 13 }}>{cfg.title}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {cfg.criteria?.length || 0} criteria · Deadline: {formatDate(cfg.deadline)}
                    </div>
                    <button type="button" className="btn btn-soft" onClick={() => startEditConfig(cfg)}>
                      Customize Criteria & Max Marks
                    </button>
                  </div>
                ))}
              </div>

              {editingConfigStage && (
                <form className="prj-card" onSubmit={handleSaveConfig} style={{ borderColor: "var(--accent)" }}>
                  <div className="prj-panel-head">
                    <h4>Customize Review {editingConfigStage} Configuration</h4>
                    <button type="button" className="admin-btn" onClick={() => setEditingConfigStage(null)}>Cancel</button>
                  </div>
                  <div className="prj-form-grid">
                    <label className="admin-field"><span>Title</span><input required value={configDraft.title} onChange={(e) => setConfigDraft((d) => ({ ...d, title: e.target.value }))} /></label>
                    <label className="admin-field"><span>Maximum Marks</span><input type="number" min="1" max="1000" required value={configDraft.maxMarks} onChange={(e) => setConfigDraft((d) => ({ ...d, maxMarks: e.target.value }))} /></label>
                    <label className="admin-field"><span>Deadline</span><input type="date" value={configDraft.deadline} onChange={(e) => setConfigDraft((d) => ({ ...d, deadline: e.target.value }))} /></label>
                    <label className="admin-field prj-form-full"><span>Description</span><input value={configDraft.description} onChange={(e) => setConfigDraft((d) => ({ ...d, description: e.target.value }))} /></label>
                  </div>
                  <div>
                    <strong style={{ fontSize: 13 }}>Criteria</strong>
                    {configDraft.criteria.map((c, idx) => (
                      <div key={c.key + idx} className="prj-inline" style={{ marginTop: 6 }}>
                        <input value={c.label} placeholder="Criterion label" onChange={(e) => setConfigDraft((d) => ({ ...d, criteria: d.criteria.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row)) }))} style={{ flex: 2, padding: 6, borderRadius: 8 }} />
                        <input type="number" min="0" max="500" value={c.maxMarks} onChange={(e) => setConfigDraft((d) => ({ ...d, criteria: d.criteria.map((row, i) => (i === idx ? { ...row, maxMarks: e.target.value } : row)) }))} style={{ width: 90, padding: 6, borderRadius: 8 }} />
                        <button type="button" className="admin-icon-btn" onClick={() => setConfigDraft((d) => ({ ...d, criteria: d.criteria.filter((_, i) => i !== idx) }))}>✕</button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="admin-add-stop"
                      style={{ marginTop: 8 }}
                      onClick={() => setConfigDraft((d) => ({ ...d, criteria: [...d.criteria, { key: `crit_${Date.now()}`, label: "New criterion", maxMarks: 5 }] }))}
                    >
                      + Add criterion
                    </button>
                  </div>
                  <div><button type="submit" className="btn btn-primary">Save Review {editingConfigStage} Settings</button></div>
                </form>
              )}

              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead>
                    <tr><th>Team</th><th>Review 1</th><th>Review 2</th><th>Review 3</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {!(matrixData?.matrix || []).length && (
                      <tr><td colSpan={5} className="muted">No teams formed yet in this subject.</td></tr>
                    )}
                    {(matrixData?.matrix || []).map((row) => (
                      <tr key={row.teamId}>
                        <td><strong>{row.teamName}</strong><div className="muted" style={{ fontSize: 11.5 }}>{row.teamCode}</div></td>
                        {[1, 2, 3].map((stage) => {
                          const cell = row[`review${stage}`];
                          return (
                            <td key={stage}>
                              <button
                                type="button"
                                className="btn btn-soft"
                                style={{ padding: "6px 10px", fontSize: 12.5 }}
                                onClick={() => setEvalModal({ teamId: row.teamId, stage })}
                              >
                                <span className={`prj-badge ${statusTone(cell.status)}`}>
                                  {cell.status === "completed" ? "Evaluated" : formatLabel(cell.status)}
                                </span>
                                <span className="muted">
                                  {cell.publishedCount > 0 ? `(${cell.publishedCount} pub)` : cell.draftCount > 0 ? `(${cell.draftCount} draft)` : cell.status === "completed" ? "View / Edit" : "Evaluate"}
                                </span>
                              </button>
                            </td>
                          );
                        })}
                        <td><span className={`prj-badge ${statusTone(row.overallStatus)}`}>{row.overallStatus}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. Review Scheduling Tab */}
          {wsTab === "schedule" && (
            <div className="prj-wrap">
              <form className="prj-card" onSubmit={handleCreateSchedule}>
                <h4><Calendar size={16} /> Publish Review Time Slot (Double-Booking Protected)</h4>
                <div className="prj-form-grid">
                  <label className="admin-field">
                    <span>Review Stage</span>
                    <select value={slotForm.stage} onChange={(e) => setSlotForm((s) => ({ ...s, stage: e.target.value }))}>
                      <option value={1}>Review 1</option>
                      <option value={2}>Review 2</option>
                      <option value={3}>Review 3</option>
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Date</span>
                    <input type="date" required value={slotForm.date} onChange={(e) => setSlotForm((s) => ({ ...s, date: e.target.value }))} />
                  </label>
                  <label className="admin-field">
                    <span>Start Time</span>
                    <input type="time" required value={slotForm.startTime} onChange={(e) => setSlotForm((s) => ({ ...s, startTime: e.target.value }))} />
                  </label>
                  <label className="admin-field">
                    <span>End Time</span>
                    <input type="time" required value={slotForm.endTime} onChange={(e) => setSlotForm((s) => ({ ...s, endTime: e.target.value }))} />
                  </label>
                  <label className="admin-field">
                    <span>Assign Team (optional — leave empty for open slot)</span>
                    <select value={slotForm.teamId} onChange={(e) => setSlotForm((s) => ({ ...s, teamId: e.target.value }))}>
                      <option value="">Open available slot</option>
                      {(workspace.teams || []).map((t) => <option key={t._id} value={t._id}>{t.teamCode} · {t.name}</option>)}
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Venue / Lab</span>
                    <input value={slotForm.venue} onChange={(e) => setSlotForm((s) => ({ ...s, venue: e.target.value }))} placeholder="e.g. JW305 ML Lab" />
                  </label>
                </div>
                <div><button type="submit" className="btn btn-primary">Publish Slot</button></div>
              </form>

              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead>
                    <tr><th>Stage</th><th>Date & Time</th><th>Assigned Team</th><th>Venue</th><th>Status</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {!(workspace.schedules || []).length && <tr><td colSpan={6} className="muted">No review slots scheduled yet.</td></tr>}
                    {(workspace.schedules || []).map((slot) => {
                      const assignedTeam = (workspace.teams || []).find((t) => String(t._id) === String(slot.teamId));
                      return (
                        <tr key={slot._id}>
                          <td>Review {slot.stage}</td>
                          <td>{slot.date} · {slot.startTime}–{slot.endTime}</td>
                          <td>{assignedTeam ? `${assignedTeam.teamCode} · ${assignedTeam.name}` : "Open slot"}</td>
                          <td>{slot.venue || "—"}</td>
                          <td><span className={`prj-badge ${statusTone(slot.status)}`}>{formatLabel(slot.status)}</span></td>
                          <td className="prj-inline">
                            {slot.teamId && slot.status !== "completed" && (
                              <>
                                <button type="button" className="admin-btn small" onClick={() => handleScheduleStatus(slot._id, { status: "completed" })}>Completed</button>
                                <button type="button" className="admin-btn small" onClick={() => handleScheduleStatus(slot._id, { status: "missed" })}>Missed</button>
                              </>
                            )}
                            {slot.status !== "cancelled" && (
                              <button type="button" className="admin-btn small danger" onClick={() => handleScheduleStatus(slot._id, { status: "cancelled" })}>Cancel</button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. Submissions & Feedback Tab */}
          {wsTab === "submissions" && (
            <div className="prj-grid-2">
              <div className="prj-wrap">
                <h4>Student Team Submissions</h4>
                {(workspace.teams || []).map((t) => (
                  <div key={t._id} className="prj-card">
                    <strong>{t.teamCode} · {t.name}</strong>
                    {!(t.submissions || []).length ? (
                      <p className="muted" style={{ margin: 0, fontSize: 13 }}>No submissions yet.</p>
                    ) : (
                      t.submissions.map((s) => (
                        <div key={s._id} style={{ padding: 10, borderRadius: 10, background: "var(--surface-2)", display: "flex", flexDirection: "column", gap: 6 }}>
                          <div className="prj-inline" style={{ justifyContent: "space-between" }}>
                            <strong>v{s.version} · {s.title}</strong>
                            <span className={`prj-badge ${statusTone(s.status)}`}>{formatLabel(s.status)}</span>
                          </div>
                          <span className="muted" style={{ fontSize: 12 }}>{formatDateTime(s.submittedAt)}</span>
                          <div className="prj-inline">
                            {s.githubUrl && <a className="btn btn-soft" href={s.githubUrl} target="_blank" rel="noreferrer">GitHub</a>}
                            {s.demoVideoUrl && <a className="btn btn-soft" href={s.demoVideoUrl} target="_blank" rel="noreferrer">Demo</a>}
                            {(s.files || []).map((f) => (
                              <button key={f.fileId} type="button" className="btn btn-soft" onClick={() => api.downloadSubmissionFile(s._id, f.fileId, f.originalName)}>
                                <Download size={13} /> {f.originalName}
                              </button>
                            ))}
                          </div>
                          <div className="prj-inline">
                            <button type="button" className="admin-btn small" onClick={() => handleSubmissionDecision(s._id, "approved")}>Approve</button>
                            <button type="button" className="admin-btn small" onClick={() => handleSubmissionDecision(s._id, "needs_revision")}>Request Revision</button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>

              <div className="prj-wrap">
                <form className="prj-card" onSubmit={handleAddFeedback}>
                  <h4>Add Team or Individual Feedback</h4>
                  <label className="admin-field">
                    <span>Team</span>
                    <select required value={feedbackForm.teamId} onChange={(e) => setFeedbackForm((f) => ({ ...f, teamId: e.target.value, studentId: "" }))}>
                      <option value="">Select team</option>
                      {(workspace.teams || []).map((t) => <option key={t._id} value={t._id}>{t.teamCode} · {t.name}</option>)}
                    </select>
                  </label>
                  <div className="prj-form-grid">
                    <label className="admin-field">
                      <span>Scope</span>
                      <select value={feedbackForm.scope} onChange={(e) => setFeedbackForm((f) => ({ ...f, scope: e.target.value }))}>
                        <option value="team">Team-level</option>
                        <option value="individual">Individual student</option>
                      </select>
                    </label>
                    <label className="admin-field">
                      <span>Review Stage (optional)</span>
                      <select value={feedbackForm.stage} onChange={(e) => setFeedbackForm((f) => ({ ...f, stage: e.target.value }))}>
                        <option value="">General</option>
                        <option value="1">Review 1</option>
                        <option value="2">Review 2</option>
                        <option value="3">Review 3</option>
                      </select>
                    </label>
                  </div>
                  {feedbackForm.scope === "individual" && (
                    <label className="admin-field">
                      <span>Student</span>
                      <select required value={feedbackForm.studentId} onChange={(e) => setFeedbackForm((f) => ({ ...f, studentId: e.target.value }))}>
                        <option value="">Select team member</option>
                        {(feedbackTeam?.members || []).map((m) => <option key={m.studentId} value={m.studentId}>{m.name} ({m.rollNumber})</option>)}
                      </select>
                    </label>
                  )}
                  <label className="admin-field">
                    <span>Feedback</span>
                    <textarea required rows={3} value={feedbackForm.comment} onChange={(e) => setFeedbackForm((f) => ({ ...f, comment: e.target.value }))} />
                  </label>
                  <label className="admin-field">
                    <span>Improvement Suggestions</span>
                    <textarea rows={2} value={feedbackForm.suggestions} onChange={(e) => setFeedbackForm((f) => ({ ...f, suggestions: e.target.value }))} />
                  </label>
                  <button type="submit" className="btn btn-primary">Send Feedback</button>
                </form>
              </div>
            </div>
          )}

          {/* 6. Consultations Tab */}
          {wsTab === "consultations" && (
            <div className="prj-wrap">
              {(workspace.teams || []).flatMap((t) => (t.consultations || []).map((c) => ({ ...c, teamName: t.name, teamCode: t.teamCode }))).length === 0 ? (
                <EmptyState icon="💬" title="No consultation requests" subtitle="Student project questions will appear here." />
              ) : (
                (workspace.teams || []).flatMap((t) => (t.consultations || []).map((c) => ({ ...c, teamName: t.name, teamCode: t.teamCode }))).map((c) => (
                  <div key={c._id} className="prj-card">
                    <div className="prj-panel-head">
                      <div>
                        <span className="prj-badge info">{c.teamCode} · {c.teamName}</span>
                        <h4 style={{ marginTop: 4 }}>{c.topic}</h4>
                      </div>
                      <span className={`prj-badge ${statusTone(c.status)}`}>{formatLabel(c.status)}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13.5 }}>{c.question}</p>
                    {c.preferredSlot && <span className="muted" style={{ fontSize: 12 }}>Preferred slot: {c.preferredSlot}</span>}
                    <div className="prj-form-grid">
                      <input
                        placeholder="Faculty reply..."
                        value={replyDrafts[c._id]?.facultyReply ?? c.facultyReply ?? ""}
                        onChange={(e) => setReplyDrafts((d) => ({ ...d, [c._id]: { ...d[c._id], facultyReply: e.target.value } }))}
                        style={{ padding: 8, borderRadius: 8 }}
                      />
                      <input
                        placeholder="Offer meeting slot (optional)..."
                        value={replyDrafts[c._id]?.offeredSlot ?? c.offeredSlot ?? ""}
                        onChange={(e) => setReplyDrafts((d) => ({ ...d, [c._id]: { ...d[c._id], offeredSlot: e.target.value } }))}
                        style={{ padding: 8, borderRadius: 8 }}
                      />
                    </div>
                    <div>
                      <button type="button" className="btn btn-primary" onClick={() => handleReplyConsultation(c._id)}>
                        <MessageSquare size={14} /> Send Reply / Offer Slot
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 7. Analytics Tab */}
          {wsTab === "analytics" && (
            <div className="prj-kpi-grid">
              <div className="prj-kpi"><span className="prj-kpi-label">Review Completion</span><span className="prj-kpi-val">{reviewCompletionPct}%</span><span className="prj-kpi-sub">{completedReviewCount} of {totalTeamsCount * 3} reviews</span></div>
              <div className="prj-kpi"><span className="prj-kpi-label">Submission Rate</span><span className="prj-kpi-val">{submissionRatePct}%</span><span className="prj-kpi-sub">{teamsWithSub} of {totalTeamsCount} teams submitted</span></div>
              <div className="prj-kpi"><span className="prj-kpi-label">Completed Projects</span><span className="prj-kpi-val">{(workspace.teams || []).filter((t) => t.progressStage === "completed").length}</span><span className="prj-kpi-sub">All 3 reviews finished</span></div>
              <div className="prj-kpi"><span className="prj-kpi-label">Published Mark Records</span><span className="prj-kpi-val">{(workspace.marks || []).filter((m) => m.status === "published").length}</span><span className="prj-kpi-sub">Draft records: {(workspace.marks || []).filter((m) => m.status === "draft").length}</span></div>
            </div>
          )}
        </div>
      )}

      {/* Problem Statement Modal */}
      {psModalOpen && workspace && (
        <div className="prj-modal-backdrop" role="dialog" aria-modal="true" aria-label="Problem statement form">
          <form className="prj-modal" onSubmit={(e) => handleSavePs(e)}>
            <div className="prj-panel-head">
              <div>
                <h3>{editingPsId ? "Edit Problem Statement" : "Create Problem Statement"}</h3>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>{workspace.subject?.name} · {workspace.classSection?.label}</p>
              </div>
              <button type="button" className="admin-btn" onClick={() => setPsModalOpen(false)}>Close</button>
            </div>
            <div className="prj-form-grid">
              <label className="admin-field prj-form-full"><span>Problem Statement Title</span><input required value={psForm.title} onChange={(e) => setPsForm((f) => ({ ...f, title: e.target.value }))} /></label>
              <label className="admin-field"><span>Subject</span><input disabled value={`${workspace.subject?.code} — ${workspace.subject?.name}`} /></label>
              <label className="admin-field"><span>Assigned Class</span><input disabled value={workspace.classSection?.label || ""} /></label>
              <label className="admin-field prj-form-full"><span>Problem Description</span><textarea rows={3} required value={psForm.description} onChange={(e) => setPsForm((f) => ({ ...f, description: e.target.value }))} /></label>
              <label className="admin-field prj-form-full"><span>Project Objectives</span><textarea rows={2} required value={psForm.objectives} onChange={(e) => setPsForm((f) => ({ ...f, objectives: e.target.value }))} /></label>
              <label className="admin-field prj-form-full"><span>Expected Outcomes</span><textarea rows={2} required value={psForm.expectedOutcomes} onChange={(e) => setPsForm((f) => ({ ...f, expectedOutcomes: e.target.value }))} /></label>
              <label className="admin-field"><span>Technologies (comma-separated, optional)</span><input value={psForm.technologies} onChange={(e) => setPsForm((f) => ({ ...f, technologies: e.target.value }))} placeholder="Python, PyTorch, React" /></label>
              <label className="admin-field"><span>Submission Deadline</span><input type="date" required value={psForm.submissionDeadline} onChange={(e) => setPsForm((f) => ({ ...f, submissionDeadline: e.target.value }))} /></label>
              <label className="admin-field"><span>Minimum Team Size</span><input type="number" min="1" max="12" required value={psForm.minTeamSize} onChange={(e) => setPsForm((f) => ({ ...f, minTeamSize: e.target.value }))} /></label>
              <label className="admin-field"><span>Maximum Team Size</span><input type="number" min="1" max="12" required value={psForm.maxTeamSize} onChange={(e) => setPsForm((f) => ({ ...f, maxTeamSize: e.target.value }))} /></label>
              <label className="admin-field prj-form-full"><span>Instructions</span><textarea rows={2} value={psForm.instructions} onChange={(e) => setPsForm((f) => ({ ...f, instructions: e.target.value }))} /></label>
              <label className="admin-field">
                <span>Publication Status</span>
                <select value={psForm.status} onChange={(e) => setPsForm((f) => ({ ...f, status: e.target.value }))}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </label>
            </div>
            <div className="prj-inline" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-soft" onClick={(e) => handleSavePs(e, "draft")}>Save as Draft</button>
              <button type="button" className="btn btn-primary" onClick={(e) => handleSavePs(e, "published")}>Publish Statement</button>
            </div>
          </form>
        </div>
      )}

      {/* Faculty Team Composition Modal */}
      {editingTeam && workspace && (
        <div className="prj-modal-backdrop" role="dialog" aria-modal="true" aria-label="Modify student team">
          <form className="prj-modal" onSubmit={handleSaveTeamEdit}>
            <div className="prj-panel-head">
              <div>
                <h3>Modify Team: {editingTeam.name} ({editingTeam.teamCode})</h3>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>{workspace.classSection?.label}</p>
              </div>
              <button type="button" className="admin-btn" onClick={() => setEditingTeam(null)}>Close</button>
            </div>
            <div className="prj-form-grid">
              <label className="admin-field"><span>Team Name</span><input required value={teamEditState.name} onChange={(e) => setTeamEditState((s) => ({ ...s, name: e.target.value }))} /></label>
              <label className="admin-field">
                <span>Team Status</span>
                <select value={teamEditState.status} onChange={(e) => setTeamEditState((s) => ({ ...s, status: e.target.value }))}>
                  <option value="forming">Forming</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              <label className="admin-field">
                <span>Team Leader</span>
                <select value={teamEditState.leaderId} onChange={(e) => setTeamEditState((s) => ({ ...s, leaderId: e.target.value }))}>
                  {(editingTeam.members || []).map((m) => <option key={m.studentId} value={m.studentId}>{m.name} ({m.rollNumber})</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Assigned Problem Statement</span>
                <select value={teamEditState.problemStatementId} onChange={(e) => setTeamEditState((s) => ({ ...s, problemStatementId: e.target.value }))}>
                  <option value="">-- None --</option>
                  {(workspace.problemStatements || []).map((ps) => <option key={ps._id} value={ps._id}>{ps.title}</option>)}
                </select>
              </label>
              <label className="admin-field prj-form-full">
                <span>Add Unassigned Student from {workspace.classSection?.label}</span>
                <select value={teamEditState.addMemberId} onChange={(e) => setTeamEditState((s) => ({ ...s, addMemberId: e.target.value }))}>
                  <option value="">-- No addition --</option>
                  {(workspace.students || []).filter((st) => !st.alreadyInTeam).map((st) => (
                    <option key={st._id} value={st._id}>{st.name} ({st.rollNumber})</option>
                  ))}
                </select>
              </label>
              <label className="admin-field prj-form-full"><span>Approval / Modification Note</span><input value={teamEditState.approvalNote} onChange={(e) => setTeamEditState((s) => ({ ...s, approvalNote: e.target.value }))} /></label>
            </div>
            <div>
              <strong style={{ fontSize: 12.5 }}>Current Members</strong>
              <div className="prj-inline" style={{ marginTop: 6 }}>
                {(editingTeam.members || []).map((m) => (
                  <span key={m.studentId} className="prj-badge">
                    {m.name} ({m.rollNumber})
                    {(editingTeam.members || []).length > 1 && String(m.studentId) !== String(editingTeam.leaderId) && (
                      <button type="button" style={{ border: "none", background: "none", cursor: "pointer", color: "inherit" }} onClick={() => handleRemoveTeamMember(editingTeam._id, m.studentId)}>✕</button>
                    )}
                  </span>
                ))}
              </div>
            </div>
            <div className="prj-inline" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-soft" onClick={() => setEditingTeam(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Team Changes</button>
            </div>
          </form>
        </div>
      )}

      {evalModal && (
        <ReviewEvaluationModal
          teamId={evalModal.teamId}
          stage={evalModal.stage}
          onClose={() => setEvalModal(null)}
          onSaved={refreshAll}
        />
      )}
    </div>
  );
}
