import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award, Calendar, CheckCircle2, Download, FileUp, FolderKanban, MessageSquare, Plus, Search, Send, Users,
} from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { EmptyState, SkeletonGrid } from "../ui.jsx";
import { LIFECYCLE_STEPS, formatDate, formatDateTime, formatLabel, statusTone } from "./projectHelpers.js";

function LifecycleTracker({ currentStage }) {
  const activeIdx = Math.max(0, LIFECYCLE_STEPS.findIndex((s) => s.key === currentStage));
  return (
    <div className="prj-stepper" aria-label="Project progress tracker">
      {LIFECYCLE_STEPS.map((step, idx) => {
        const done = idx < activeIdx || currentStage === "completed";
        const current = idx === activeIdx && currentStage !== "completed";
        return (
          <div key={step.key} className={`prj-step ${done ? "done" : current ? "current" : ""}`}>
            <span style={{ fontWeight: 700 }}>{idx + 1}. {step.label}</span>
            <span className="muted" style={{ fontSize: 11 }}>{done ? "Done" : current ? "Current" : "Pending"}</span>
          </div>
        );
      })}
    </div>
  );
}

function CreateTeamModal({ workspace, studentId, onClose, onCreated }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [problemStatementId, setProblemStatementId] = useState("");
  const [search, setSearch] = useState("");
  const [inviteeIds, setInviteeIds] = useState([]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const classmates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (workspace.classmates || []).filter((c) => {
      if (String(c._id) === String(studentId)) return false;
      if (!q) return true;
      return `${c.name} ${c.rollNumber} ${c.email}`.toLowerCase().includes(q);
    });
  }, [workspace.classmates, studentId, search]);

  const selectedPs = (workspace.problemStatements || []).find((p) => String(p._id) === String(problemStatementId));
  const minSize = selectedPs?.minTeamSize || workspace.assignment.defaultMinTeamSize || 2;
  const maxSize = selectedPs?.maxTeamSize || workspace.assignment.defaultMaxTeamSize || 4;

  function toggleInvitee(id) {
    setInviteeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length + 1 >= maxSize ? prev : [...prev, id]));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.createProjectTeam({
        subjectAssignmentId: workspace.assignment._id,
        name: name.trim(),
        problemStatementId: problemStatementId || null,
        inviteeIds,
        message: message.trim() || undefined,
      });
      toast("Project team created and invitations sent", "success");
      onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="prj-modal-backdrop" role="dialog" aria-modal="true" aria-label="Create project team">
      <form className="prj-modal" onSubmit={handleSubmit}>
        <div className="prj-panel-head">
          <div>
            <h3>Create Project Team</h3>
            <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
              {workspace.subject?.name} · {workspace.classSection?.label} (Team size: {minSize}–{maxSize} members)
            </p>
          </div>
          <button type="button" className="admin-btn" onClick={onClose}>Close</button>
        </div>

        <label className="admin-field">
          <span>Team Name</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Team Alpha" />
        </label>

        <label className="admin-field">
          <span>Problem Statement (optional now, or select after forming)</span>
          <select value={problemStatementId} onChange={(e) => setProblemStatementId(e.target.value)}>
            <option value="">-- Select later --</option>
            {(workspace.problemStatements || []).map((ps) => (
              <option key={ps._id} value={ps._id}>{ps.title} ({ps.minTeamSize}–{ps.maxTeamSize} members)</option>
            ))}
          </select>
        </label>

        <div className="admin-field">
          <span>Invite Classmates from {workspace.classSection?.label} ({inviteeIds.length} selected)</span>
          <div className="search-box" style={{ marginBottom: 6 }}>
            <span className="search-icon"><Search size={14} /></span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search classmate by name or roll number..." />
          </div>
          <div className="prj-checklist">
            {!classmates.length && <p className="muted" style={{ margin: 6, fontSize: 12 }}>No other classmates found in this class section.</p>}
            {classmates.map((c) => {
              const checked = inviteeIds.includes(c._id);
              const disabled = c.alreadyInTeam || (!checked && inviteeIds.length + 1 >= maxSize);
              return (
                <label key={c._id} className={`prj-check-item ${disabled ? "disabled" : ""}`}>
                  <span className="prj-inline">
                    <input type="checkbox" disabled={disabled} checked={checked} onChange={() => toggleInvitee(c._id)} />
                    <strong>{c.name}</strong>
                    <span className="muted">({c.rollNumber})</span>
                  </span>
                  {c.alreadyInTeam && <span className="prj-badge warning">Already in a team</span>}
                </label>
              );
            })}
          </div>
        </div>

        <label className="admin-field">
          <span>Invitation Message (optional)</span>
          <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Let's team up for this project!" />
        </label>

        {error && <div className="admin-error" role="alert">{error}</div>}
        <div className="prj-inline" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-soft" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Creating..." : "Create Team & Send Invites"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function StudentProjectsDashboard({ user }) {
  const { toast } = useToast();
  const [dashboard, setDashboard] = useState(null);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [wsLoading, setWsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Sub-forms inside workspace
  const [inviteSearch, setInviteSearch] = useState("");
  const [subTitle, setSubTitle] = useState("");
  const [subDesc, setSubDesc] = useState("");
  const [subType, setSubType] = useState("combined");
  const [subGithub, setSubGithub] = useState("");
  const [subVideo, setSubVideo] = useState("");
  const [subFiles, setSubFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [consultTopic, setConsultTopic] = useState("");
  const [consultQuestion, setConsultQuestion] = useState("");
  const [consultSlot, setConsultSlot] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.projectStudentDashboard();
      setDashboard(data);
      setSelectedAssignmentId((prev) => prev || data.subjects?.[0]?._id || null);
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
      const ws = await api.projectWorkspace(assignmentId);
      setWorkspace(ws);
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

  async function handleRespondInvite(inviteId, action) {
    try {
      await api.respondTeamInvitation(inviteId, action);
      toast(`Invitation ${action}ed`, "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleSelectProblem(psId) {
    if (!workspace?.myTeam) {
      toast("Create or join a team first before selecting a problem statement", "warning");
      return;
    }
    try {
      await api.selectTeamProblem(workspace.myTeam._id, { problemStatementId: psId });
      toast("Problem statement selected and sent to faculty for review", "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleInviteMember(inviteeId) {
    if (!workspace?.myTeam) return;
    try {
      await api.inviteToTeam(workspace.myTeam._id, { inviteeId });
      toast("Invitation sent", "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleSubmission(e) {
    e.preventDefault();
    if (!workspace?.myTeam) return;
    setSubmitting(true);
    try {
      if (subFiles.length > 0) {
        const fd = new FormData();
        fd.append("title", subTitle.trim());
        fd.append("description", subDesc.trim());
        fd.append("submissionType", subType);
        fd.append("githubUrl", subGithub.trim());
        fd.append("demoVideoUrl", subVideo.trim());
        for (const f of subFiles) fd.append("files", f);
        await api.uploadProjectSubmission(workspace.myTeam._id, fd);
      } else {
        await api.submitProjectLinks(workspace.myTeam._id, {
          title: subTitle.trim(),
          description: subDesc.trim(),
          submissionType: subType,
          githubUrl: subGithub.trim(),
          demoVideoUrl: subVideo.trim(),
        });
      }
      toast("Project submission uploaded", "success");
      setSubTitle(""); setSubDesc(""); setSubGithub(""); setSubVideo(""); setSubFiles([]);
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConsultation(e) {
    e.preventDefault();
    if (!workspace?.myTeam) return;
    try {
      await api.createConsultation({
        teamId: workspace.myTeam._id,
        topic: consultTopic.trim(),
        question: consultQuestion.trim(),
        preferredSlot: consultSlot.trim(),
      });
      toast("Consultation request sent to faculty", "success");
      setConsultTopic(""); setConsultQuestion(""); setConsultSlot("");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  if (loading && !dashboard) return <SkeletonGrid count={6} height={130} />;
  if (error) return <div className="admin-error" role="alert">{error}</div>;
  if (!dashboard) return null;

  const { student, cards, subjects, teams, invitations, upcomingReviews, marksSummary } = dashboard;
  const team = workspace?.myTeam;
  const isLeader = team && String(team.leaderId) === String(user.id);

  return (
    <div className="prj-wrap">
      {/* Student Profile Strip */}
      <div className="prj-panel">
        <div className="prj-panel-head">
          <div>
            <span className="prj-badge info">{student.rollNumber}</span>
            <h2 style={{ marginTop: 6 }}>{student.name} — Student Project Workspace</h2>
            <p className="muted" style={{ margin: "2px 0 0" }}>{student.classSectionLabel || "Assigned Class"}</p>
          </div>
          <div className="prj-tabs">
            <button type="button" className={`prj-tab ${activeTab === "overview" ? "active" : ""}`} onClick={() => setActiveTab("overview")}>
              <FolderKanban size={15} /> Overview & Workspace
            </button>
            <button type="button" className={`prj-tab ${activeTab === "marks" ? "active" : ""}`} onClick={() => setActiveTab("marks")}>
              <Award size={15} /> Marks Dashboard
            </button>
          </div>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="prj-kpi-grid">
        <div className="prj-kpi"><span className="prj-kpi-label">My Subjects</span><span className="prj-kpi-val">{cards.mySubjects}</span><span className="prj-kpi-sub">Class-assigned project courses</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">My Teams</span><span className="prj-kpi-val">{cards.myTeams}</span><span className="prj-kpi-sub">Active subject memberships</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Active Projects</span><span className="prj-kpi-val">{cards.activeProjects}</span><span className="prj-kpi-sub">Faculty-approved teams</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Upcoming Reviews</span><span className="prj-kpi-val">{cards.upcomingReviews}</span><span className="prj-kpi-sub">Scheduled review slots</span></div>
      </div>

      {/* Pending Invitations Inbox */}
      {invitations.length > 0 && (
        <div className="prj-panel" style={{ borderColor: "var(--accent)" }}>
          <div className="prj-panel-head">
            <h3>Team Invitations ({invitations.length})</h3>
            <span className="prj-badge warning">Action needed</span>
          </div>
          <div className="prj-grid-2">
            {invitations.map((inv) => (
              <div key={inv._id} className="prj-card">
                <div className="prj-panel-head">
                  <div>
                    <strong>{inv.teamName}</strong> <span className="prj-badge">{inv.teamCode}</span>
                    <div className="muted" style={{ fontSize: 12.5 }}>{inv.subjectName} ({inv.subjectCode})</div>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 13 }}>Invited by <strong>{inv.inviterName}</strong> ({inv.inviterRollNumber})</p>
                {inv.message && <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>"{inv.message}"</p>}
                <div className="prj-inline">
                  <button type="button" className="btn btn-primary" onClick={() => handleRespondInvite(inv._id, "accept")}>Accept Invitation</button>
                  <button type="button" className="btn btn-soft" onClick={() => handleRespondInvite(inv._id, "reject")}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "marks" ? (
        <div className="prj-panel">
          <div className="prj-panel-head">
            <div>
              <h3>My Individual Marks Dashboard</h3>
              <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>Only marks explicitly released by your faculty appear here.</p>
            </div>
          </div>
          {!marksSummary.length ? (
            <EmptyState icon="📊" title="No active project teams yet" subtitle="Join or form a team in one of your subjects to track Review 1–3 marks." />
          ) : (
            <div className="prj-wrap">
              {marksSummary.map((item) => (
                <div key={item.teamId} className="prj-card">
                  <div className="prj-panel-head">
                    <div>
                      <h4>{item.subjectName} ({item.subjectCode})</h4>
                      <span className="muted" style={{ fontSize: 13 }}>Team: {item.teamName} ({item.teamCode})</span>
                    </div>
                    <div className="prj-inline">
                      <span className="prj-badge info">Released Total: {item.totalObtained} / {item.releasedMax || item.totalPossibleMax}</span>
                      {item.percentage != null && <span className="prj-badge success">{item.percentage}%</span>}
                    </div>
                  </div>
                  <div className="prj-table-wrap">
                    <table className="prj-table">
                      <thead>
                        <tr><th>Review</th><th>Obtained Marks</th><th>Maximum Marks</th><th>Status</th><th>Faculty Remarks</th></tr>
                      </thead>
                      <tbody>
                        {item.stages.map((st) => (
                          <tr key={st.stage}>
                            <td><strong>{st.title}</strong></td>
                            <td>{st.obtainedMarks == null ? "Pending" : <strong>{st.obtainedMarks}</strong>}</td>
                            <td>{st.maxMarks}</td>
                            <td><span className={`prj-badge ${statusTone(st.status)}`}>{st.status}</span></td>
                            <td>{st.remarks || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* My Projects Cards + Subject Selector */}
          <div className="prj-panel">
            <div className="prj-panel-head">
              <div>
                <h3>My Subjects & Projects</h3>
                <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>Select a subject to view published problem statements, form your team, submit deliverables, and track reviews.</p>
              </div>
            </div>
            {!subjects.length ? (
              <EmptyState icon="📚" title="No project subjects assigned yet" subtitle="Your department administrator or coordinator will assign subjects for your class." />
            ) : (
              <div className="prj-grid-3">
                {subjects.map((subj) => {
                  const matchedTeam = teams.find((t) => String(t.subjectAssignmentId) === String(subj._id));
                  const completedReviews = matchedTeam ? (matchedTeam.evaluations || []).filter((e) => e.status === "completed").length : 0;
                  const selected = String(selectedAssignmentId) === String(subj._id);
                  return (
                    <div
                      key={subj._id}
                      className={`prj-card ${selected ? "selected" : ""}`}
                      style={{ cursor: "pointer" }}
                      onClick={() => setSelectedAssignmentId(subj._id)}
                    >
                      <div className="prj-panel-head">
                        <span className="prj-badge info">{subj.subject?.code}</span>
                        <span className={`prj-badge ${statusTone(matchedTeam?.status || "forming")}`}>
                          {matchedTeam ? formatLabel(matchedTeam.status) : "No team yet"}
                        </span>
                      </div>
                      <h4>{subj.subject?.name}</h4>
                      <div className="muted" style={{ fontSize: 12.5 }}>Faculty: {subj.faculty?.name || "Assigned"}</div>
                      {matchedTeam ? (
                        <>
                          <div style={{ fontSize: 13 }}>
                            <strong>{matchedTeam.name}</strong> ({matchedTeam.teamCode}) · {matchedTeam.members?.length || 0} members
                          </div>
                          <div className="muted" style={{ fontSize: 12.5 }}>
                            Project: {matchedTeam.problemStatement?.title || "Problem statement not selected"}
                          </div>
                          <div className="prj-bar-track"><div className="prj-bar-fill" style={{ width: `${Math.round((completedReviews / 3) * 100)}%` }} /></div>
                          <span className="muted" style={{ fontSize: 12 }}>Reviews: {completedReviews} / 3 completed</span>
                        </>
                      ) : (
                        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                          {subj.stats?.publishedProblemStatements || 0} problem statements published · Click to open
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Subject Workspace */}
          {wsLoading && <SkeletonGrid count={3} height={150} />}
          {!wsLoading && workspace && (
            <div className="prj-wrap">
              {/* Team Dashboard or Create Team CTA */}
              <div className="prj-panel">
                <div className="prj-panel-head">
                  <div>
                    <h3>{workspace.subject?.name} ({workspace.subject?.code}) — {workspace.classSection?.label}</h3>
                    <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>Faculty Mentor: {workspace.faculty?.name}</p>
                  </div>
                  {!team && (
                    <button type="button" className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
                      <Plus size={16} /> Create Team
                    </button>
                  )}
                </div>

                {!team ? (
                  <EmptyState
                    icon="👥"
                    title="You have not joined a team for this subject yet"
                    subtitle="Click Create Team to form a team with classmates from your section, or accept an invitation above."
                  />
                ) : (
                  <div className="prj-wrap" style={{ gap: 16 }}>
                    <div className="prj-grid-2">
                      <div className="prj-card">
                        <div className="prj-panel-head">
                          <div>
                            <span className="prj-badge info">{team.teamCode}</span>
                            <h4 style={{ marginTop: 6 }}>{team.name}</h4>
                          </div>
                          <span className={`prj-badge ${statusTone(team.status)}`}>{formatLabel(team.status)}</span>
                        </div>
                        <div style={{ fontSize: 13.5 }}>
                          <div><strong>Problem Statement:</strong> {team.problemStatement?.title || "Not selected yet"}</div>
                          <div className="muted" style={{ marginTop: 4 }}>
                            Selection status: <span className={`prj-badge ${statusTone(team.selectionStatus)}`}>{formatLabel(team.selectionStatus)}</span>
                          </div>
                          {team.selectionNote && <div className="muted" style={{ marginTop: 4 }}>Faculty note: {team.selectionNote}</div>}
                        </div>
                        <div>
                          <strong style={{ fontSize: 12.5, display: "block", marginBottom: 6 }}>Team Members ({team.members?.length || 0})</strong>
                          <div className="prj-inline">
                            {(team.members || []).map((m) => (
                              <span key={m._id} className="prj-badge">
                                {m.name} ({m.rollNumber}) {m.role === "leader" ? "· Leader" : ""}
                              </span>
                            ))}
                          </div>
                          {(team.invitations || []).some((inv) => inv.status === "pending") && (
                            <div style={{ marginTop: 8 }}>
                              <strong style={{ fontSize: 12, display: "block", marginBottom: 4 }} className="muted">
                                Pending Invites ({team.invitations.filter((inv) => inv.status === "pending").length})
                              </strong>
                              <div className="prj-inline">
                                {team.invitations.filter((inv) => inv.status === "pending").map((inv) => (
                                  <span key={inv._id} className="prj-badge warning">
                                    {inv.inviteeName} ({inv.inviteeRollNumber}) · Pending
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Review 1 -> Review 2 -> Review 3 Progress */}
                      <div className="prj-card">
                        <h4>Review Progress (Review 1 → Review 2 → Review 3)</h4>
                        <div className="prj-review-track">
                          {[1, 2, 3].map((stage) => {
                            const ev = (team.evaluations || []).find((e) => e.stage === stage);
                            const sched = (team.schedules || []).find((s) => s.stage === stage && s.status !== "cancelled");
                            const done = ev?.status === "completed";
                            return (
                              <div key={stage} className={`prj-review-stage ${done ? "completed" : ""}`}>
                                <div className="prj-inline" style={{ justifyContent: "space-between" }}>
                                  <strong>Review {stage}</strong>
                                  <span className={`prj-badge ${statusTone(ev?.status || "pending")}`}>{formatLabel(ev?.status || "pending")}</span>
                                </div>
                                {sched ? (
                                  <span className="muted" style={{ fontSize: 12 }}>
                                    <Calendar size={12} /> {sched.date} · {sched.startTime}–{sched.endTime} {sched.venue ? `(${sched.venue})` : ""}
                                  </span>
                                ) : (
                                  <span className="muted" style={{ fontSize: 12 }}>Not yet scheduled</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div>
                      <strong style={{ fontSize: 12.5, display: "block", marginBottom: 8 }}>Project Lifecycle Progress</strong>
                      <LifecycleTracker currentStage={team.progressStage} />
                    </div>

                    {/* Team Leader: Invite Classmates */}
                    {isLeader && (
                      <div className="prj-card">
                        <div className="prj-panel-head">
                          <div>
                            <h4>Invite Classmates ({workspace.classSection?.label})</h4>
                            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Only students from your own class and section can be invited.</p>
                          </div>
                          <div className="search-box" style={{ minWidth: 220 }}>
                            <span className="search-icon"><Search size={14} /></span>
                            <input value={inviteSearch} onChange={(e) => setInviteSearch(e.target.value)} placeholder="Search classmates..." />
                          </div>
                        </div>
                        <div className="prj-inline">
                          {(workspace.classmates || [])
                            .filter((c) => !c.alreadyInTeam && `${c.name} ${c.rollNumber}`.toLowerCase().includes(inviteSearch.toLowerCase()))
                            .slice(0, 8)
                            .map((c) => (
                              <button key={c._id} type="button" className="btn btn-soft" onClick={() => handleInviteMember(c._id)}>
                                <Users size={14} /> Invite {c.name} ({c.rollNumber})
                              </button>
                            ))}
                        </div>
                        {(team.invitations || []).some((i) => i.status === "pending") && (
                          <div className="prj-inline" style={{ marginTop: 6 }}>
                            <span className="muted" style={{ fontSize: 12 }}>Pending invites:</span>
                            {team.invitations.filter((i) => i.status === "pending").map((i) => (
                              <span key={i._id} className="prj-badge warning">
                                {i.inviteeName} ({i.inviteeRollNumber})
                                <button type="button" style={{ border: "none", background: "none", cursor: "pointer", color: "inherit", padding: 0 }} onClick={() => handleRespondInvite(i._id, "cancel")}>✕</button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Published Problem Statements */}
              <div className="prj-panel">
                <div className="prj-panel-head">
                  <div>
                    <h3>Published Problem Statements</h3>
                    <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>Published by faculty exclusively for {workspace.classSection?.label}.</p>
                  </div>
                </div>
                {!workspace.problemStatements.length ? (
                  <EmptyState icon="📋" title="No published problem statements yet" subtitle="Check back once your faculty publishes statements for this subject." />
                ) : (
                  <div className="prj-grid-2">
                    {workspace.problemStatements.map((ps) => {
                      const isSelected = team && String(team.problemStatementId) === String(ps._id);
                      return (
                        <div key={ps._id} className={`prj-card ${isSelected ? "selected" : ""}`}>
                          <div className="prj-panel-head">
                            <h4>{ps.title}</h4>
                            <span className="prj-badge info">{ps.selectedTeamCount} team(s) working</span>
                          </div>
                          <p style={{ margin: 0, fontSize: 13.5 }}>{ps.description}</p>
                          <div style={{ fontSize: 12.5 }}>
                            <strong>Objectives:</strong> <span className="muted">{ps.objectives}</span>
                          </div>
                          {(ps.technologies || []).length > 0 && (
                            <div className="prj-inline">
                              {ps.technologies.map((tech) => <span key={tech} className="prj-badge">{tech}</span>)}
                            </div>
                          )}
                          <div className="prj-inline" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
                            <span className="muted">Faculty: {ps.facultyName} · Size: {ps.minTeamSize}–{ps.maxTeamSize}</span>
                            <span className="muted">Deadline: {formatDate(ps.submissionDeadline)}</span>
                          </div>
                          {team && isLeader && (
                            <div>
                              <button
                                type="button"
                                className={`btn ${isSelected ? "btn-soft" : "btn-primary"}`}
                                disabled={isSelected}
                                onClick={() => handleSelectProblem(ps._id)}
                              >
                                <CheckCircle2 size={15} /> {isSelected ? "Selected by Your Team" : "Select Problem Statement"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Submissions, Feedback & Consultation (when in a team) */}
              {team && (
                <div className="prj-grid-2">
                  {/* Submissions */}
                  <div className="prj-panel">
                    <h3>Project Submissions & Versions</h3>
                    <form className="prj-form-grid" onSubmit={handleSubmission}>
                      <label className="admin-field prj-form-full">
                        <span>Submission Title</span>
                        <input required value={subTitle} onChange={(e) => setSubTitle(e.target.value)} placeholder="e.g. Review 1 Architecture & Report" />
                      </label>
                      <label className="admin-field">
                        <span>Submission Type</span>
                        <select value={subType} onChange={(e) => setSubType(e.target.value)}>
                          <option value="combined">Combined Package</option>
                          <option value="documentation">Documentation (PDF/DOCX)</option>
                          <option value="presentation">Presentation (PPT/PPTX)</option>
                          <option value="source_code">Source Code (GitHub)</option>
                          <option value="demo">Demo Video</option>
                        </select>
                      </label>
                      <label className="admin-field">
                        <span>GitHub Repository URL</span>
                        <input value={subGithub} onChange={(e) => setSubGithub(e.target.value)} placeholder="https://github.com/..." />
                      </label>
                      <label className="admin-field prj-form-full">
                        <span>Demo Video Link (optional)</span>
                        <input value={subVideo} onChange={(e) => setSubVideo(e.target.value)} placeholder="https://..." />
                      </label>
                      <label className="admin-field prj-form-full">
                        <span>Upload Files (PDF, DOCX, PPTX, ZIP, PNG/JPG — max 10 MB each)</span>
                        <input type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.png,.jpg,.jpeg,.txt,.md" onChange={(e) => setSubFiles([...(e.target.files || [])])} />
                      </label>
                      <label className="admin-field prj-form-full">
                        <span>Notes / Description</span>
                        <textarea rows={2} value={subDesc} onChange={(e) => setSubDesc(e.target.value)} placeholder="Summary of changes in this version..." />
                      </label>
                      <div className="prj-form-full">
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                          <FileUp size={15} /> {submitting ? "Uploading..." : "Upload Submission"}
                        </button>
                      </div>
                    </form>

                    <hr className="prj-divider" />
                    <h4>Version History ({team.submissions?.length || 0})</h4>
                    {!(team.submissions || []).length ? (
                      <p className="muted" style={{ margin: 0, fontSize: 13 }}>No submissions uploaded yet.</p>
                    ) : (
                      team.submissions.map((s) => (
                        <div key={s._id} className="prj-card" style={{ padding: 12 }}>
                          <div className="prj-inline" style={{ justifyContent: "space-between" }}>
                            <strong>v{s.version} · {s.title}</strong>
                            <span className={`prj-badge ${statusTone(s.status)}`}>{formatLabel(s.status)}</span>
                          </div>
                          <span className="muted" style={{ fontSize: 12 }}>{formatDateTime(s.submittedAt)}</span>
                          {s.description && <p style={{ margin: 0, fontSize: 13 }}>{s.description}</p>}
                          <div className="prj-inline">
                            {s.githubUrl && <a className="btn btn-soft" href={s.githubUrl} target="_blank" rel="noreferrer">GitHub</a>}
                            {s.demoVideoUrl && <a className="btn btn-soft" href={s.demoVideoUrl} target="_blank" rel="noreferrer">Demo Video</a>}
                            {(s.files || []).map((f) => (
                              <button key={f.fileId} type="button" className="btn btn-soft" onClick={() => api.downloadSubmissionFile(s._id, f.fileId, f.originalName)}>
                                <Download size={13} /> {f.originalName}
                              </button>
                            ))}
                          </div>
                          {s.reviewRemarks && <div className="muted" style={{ fontSize: 12.5 }}>Faculty review: {s.reviewRemarks}</div>}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Feedback History & Consultations */}
                  <div className="prj-wrap">
                    <div className="prj-panel">
                      <h3>Faculty Feedback History</h3>
                      {!(team.feedback || []).length ? (
                        <p className="muted" style={{ margin: 0, fontSize: 13 }}>No faculty feedback recorded yet.</p>
                      ) : (
                        team.feedback.map((fb) => (
                          <div key={fb._id} className="prj-card" style={{ padding: 12 }}>
                            <div className="prj-inline" style={{ justifyContent: "space-between" }}>
                              <strong>{fb.authorName}</strong>
                              <div className="prj-inline">
                                {fb.stage && <span className="prj-badge info">Review {fb.stage}</span>}
                                <span className="prj-badge">{fb.scope === "individual" ? "Individual" : "Team"}</span>
                              </div>
                            </div>
                            <p style={{ margin: 0, fontSize: 13.5 }}>{fb.comment}</p>
                            {fb.suggestions && <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Suggestions: {fb.suggestions}</p>}
                            <span className="muted" style={{ fontSize: 11.5 }}>{formatDateTime(fb.createdAt)}</span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="prj-panel">
                      <h3><MessageSquare size={17} /> Faculty Consultation Requests</h3>
                      <form className="prj-form-grid" onSubmit={handleConsultation}>
                        <label className="admin-field">
                          <span>Topic</span>
                          <input required value={consultTopic} onChange={(e) => setConsultTopic(e.target.value)} placeholder="e.g. Dataset split or model selection" />
                        </label>
                        <label className="admin-field">
                          <span>Preferred Time Slot</span>
                          <input value={consultSlot} onChange={(e) => setConsultSlot(e.target.value)} placeholder="e.g. Friday 3:00 PM" />
                        </label>
                        <label className="admin-field prj-form-full">
                          <span>Question</span>
                          <textarea rows={2} required value={consultQuestion} onChange={(e) => setConsultQuestion(e.target.value)} placeholder="Ask your faculty mentor..." />
                        </label>
                        <div className="prj-form-full">
                          <button type="submit" className="btn btn-primary"><Send size={14} /> Send Request</button>
                        </div>
                      </form>
                      {(team.consultations || []).map((c) => (
                        <div key={c._id} className="prj-card" style={{ padding: 12 }}>
                          <div className="prj-inline" style={{ justifyContent: "space-between" }}>
                            <strong>{c.topic}</strong>
                            <span className={`prj-badge ${statusTone(c.status)}`}>{formatLabel(c.status)}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: 13 }}>{c.question}</p>
                          {c.facultyReply && (
                            <div style={{ fontSize: 13, padding: 8, borderRadius: 8, background: "var(--success-soft)" }}>
                              <strong>Faculty Reply:</strong> {c.facultyReply}
                              {c.offeredSlot && <div className="muted">Offered Slot: {c.offeredSlot}</div>}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {showCreateModal && workspace && (
        <CreateTeamModal
          workspace={workspace}
          studentId={user.id}
          onClose={() => setShowCreateModal(false)}
          onCreated={() => { setShowCreateModal(false); refreshAll(); }}
        />
      )}
    </div>
  );
}
