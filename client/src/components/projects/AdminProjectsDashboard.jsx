import { useCallback, useEffect, useState } from "react";
import { BarChart3, Building2, FileSpreadsheet, GraduationCap, Plus, ShieldCheck, Users } from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { EmptyState, SkeletonGrid } from "../ui.jsx";
import { formatLabel, parseRollNumberHint, statusTone } from "./projectHelpers.js";

export default function AdminProjectsDashboard({ user }) {
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";
  const [tab, setTab] = useState("monitoring");
  const [catalog, setCatalog] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    departmentId: "",
    academicYearId: "",
    semesterId: "",
    subjectId: "",
    classSectionId: "",
    facultyId: "",
    section: "",
    q: "",
  });

  // Academic management forms (Admin only)
  const [yearForm, setYearForm] = useState({ name: "", code: "", startDate: "", endDate: "", isCurrent: true });
  const [semForm, setSemForm] = useState({ academicYearId: "", name: "", number: 5, isCurrent: true });
  const [classForm, setClassForm] = useState({ departmentId: "", academicYearId: "", semesterId: "", program: "B.Tech", yearOfStudy: 3, section: "A", label: "", maxStudents: 60, coordinatorId: "" });
  const [subjForm, setSubjForm] = useState({ code: "", name: "", departmentId: "", credits: 3, description: "" });
  const [assignForm, setAssignForm] = useState({ subjectId: "", classSectionId: "", semesterId: "", facultyId: "", coordinatorId: "", defaultMinTeamSize: 2, defaultMaxTeamSize: 4 });
  const [stuForm, setStuForm] = useState({ rollNumber: "", name: "", email: "", password: "", departmentId: "", classSectionId: "" });
  const [bulkForm, setBulkForm] = useState({ departmentId: "", classSectionId: "", defaultPassword: "", lines: "" });
  const [rosterClassFilter, setRosterClassFilter] = useState("");
  const [rosterSearch, setRosterSearch] = useState("");
  const [coordForm, setCoordForm] = useState({ facultyId: "", isCoordinator: true, coordinatorDepartmentIds: [] });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cat, ov] = await Promise.all([
        api.projectAdminCatalog(),
        api.projectAdminOverview(filters),
      ]);
      setCatalog(cat);
      setOverview(ov);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { loadAll(); }, [loadAll]);

  async function submitAction(fn, resetFn, msg) {
    try {
      await fn();
      toast(msg, "success");
      resetFn?.();
      await loadAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  if (loading && !overview) return <SkeletonGrid count={8} height={120} />;
  if (error) return <div className="admin-error" role="alert">{error}</div>;
  if (!overview || !catalog) return null;

  const { cards, departmentReports, facultyWorkload, classProgress, assignments, recentTeams } = overview;

  return (
    <div className="prj-wrap">
      <div className="prj-panel">
        <div className="prj-panel-head">
          <div>
            <span className="prj-badge info">{isAdmin ? "Campus Administrator" : "Course Coordinator"}</span>
            <h2 style={{ marginTop: 6 }}>Academic Project Monitoring & Administration</h2>
            <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
              {isAdmin
                ? "Manage departments, classes, subjects, faculty assignments, student rosters, and cross-department analytics."
                : "Monitor project completion, review progress, faculty workload, and department reports within your assigned scope."}
            </p>
          </div>
          <div className="prj-inline">
            <button type="button" className="btn btn-primary" onClick={() => api.exportProjectOverview(filters).catch((err) => toast(err.message, "error"))}>
              <FileSpreadsheet size={15} /> Export Excel Report (.xlsx)
            </button>
          </div>
        </div>

        <div className="prj-tabs">
          <button type="button" className={`prj-tab ${tab === "monitoring" ? "active" : ""}`} onClick={() => setTab("monitoring")}>
            <BarChart3 size={15} /> Monitoring & Reports
          </button>
          {isAdmin && (
            <>
              <button type="button" className={`prj-tab ${tab === "academics" ? "active" : ""}`} onClick={() => setTab("academics")}>
                <Building2 size={15} /> Years, Classes & Subjects
              </button>
              <button type="button" className={`prj-tab ${tab === "assignments" ? "active" : ""}`} onClick={() => setTab("assignments")}>
                <GraduationCap size={15} /> Faculty Assignments
              </button>
              <button type="button" className={`prj-tab ${tab === "students" ? "active" : ""}`} onClick={() => setTab("students")}>
                <Users size={15} /> Student Roster ({catalog.students?.length || 0})
              </button>
              <button type="button" className={`prj-tab ${tab === "permissions" ? "active" : ""}`} onClick={() => setTab("permissions")}>
                <ShieldCheck size={15} /> Coordinator Scopes
              </button>
            </>
          )}
        </div>
      </div>

      {/* 8 Overview Cards */}
      <div className="prj-kpi-grid">
        <div className="prj-kpi"><span className="prj-kpi-label">Total Departments</span><span className="prj-kpi-val">{cards.totalDepartments}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Total Subjects</span><span className="prj-kpi-val">{cards.totalSubjects}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Assigned Faculty</span><span className="prj-kpi-val">{cards.totalAssignedFaculty}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Participating Classes</span><span className="prj-kpi-val">{cards.totalParticipatingClasses}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Total Student Teams</span><span className="prj-kpi-val">{cards.totalStudentTeams}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Active Projects</span><span className="prj-kpi-val">{cards.activeProjects}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Completed Projects</span><span className="prj-kpi-val">{cards.completedProjects}</span></div>
        <div className="prj-kpi"><span className="prj-kpi-label">Pending Reviews</span><span className="prj-kpi-val">{cards.pendingReviews}</span><span className="prj-kpi-sub">{cards.reviewCompletionPct}% complete</span></div>
      </div>

      {tab === "monitoring" && (
        <div className="prj-wrap">
          {/* Filters */}
          <div className="prj-panel">
            <h3>Filter Monitoring Reports</h3>
            <div className="prj-form-grid">
              <label className="admin-field">
                <span>Department</span>
                <select value={filters.departmentId} onChange={(e) => setFilters((f) => ({ ...f, departmentId: e.target.value }))}>
                  <option value="">All Departments</option>
                  {catalog.departments.map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Academic Year</span>
                <select value={filters.academicYearId} onChange={(e) => setFilters((f) => ({ ...f, academicYearId: e.target.value }))}>
                  <option value="">All Years</option>
                  {catalog.academicYears.map((y) => <option key={y._id} value={y._id}>{y.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Semester</span>
                <select value={filters.semesterId} onChange={(e) => setFilters((f) => ({ ...f, semesterId: e.target.value }))}>
                  <option value="">All Semesters</option>
                  {catalog.semesters.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Subject</span>
                <select value={filters.subjectId} onChange={(e) => setFilters((f) => ({ ...f, subjectId: e.target.value }))}>
                  <option value="">All Subjects</option>
                  {catalog.subjects.map((s) => <option key={s._id} value={s._id}>{s.code} — {s.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Class</span>
                <select value={filters.classSectionId} onChange={(e) => setFilters((f) => ({ ...f, classSectionId: e.target.value }))}>
                  <option value="">All Classes</option>
                  {catalog.classSections.map((c) => <option key={c._id} value={c._id}>{c.label}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Section</span>
                <input value={filters.section} onChange={(e) => setFilters((f) => ({ ...f, section: e.target.value }))} placeholder="e.g. A" />
              </label>
              <label className="admin-field">
                <span>Faculty</span>
                <select value={filters.facultyId} onChange={(e) => setFilters((f) => ({ ...f, facultyId: e.target.value }))}>
                  <option value="">All Faculty</option>
                  {catalog.faculty.map((fac) => <option key={fac._id} value={fac._id}>{fac.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Search</span>
                <input value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} placeholder="Subject, class, faculty..." />
              </label>
            </div>
            <div>
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setFilters({ departmentId: "", academicYearId: "", semesterId: "", subjectId: "", classSectionId: "", facultyId: "", section: "", q: "" })}
              >
                Reset Filters
              </button>
            </div>
          </div>

          {/* Department Reports & Faculty Workload */}
          <div className="prj-grid-2">
            <div className="prj-panel">
              <h3>Department-Level Progress</h3>
              {!departmentReports.length ? <EmptyState icon="🏢" title="No department project activity" subtitle="Assign subjects and classes to view progress." /> : (
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead><tr><th>Department</th><th>Courses</th><th>Teams</th><th>Completed</th><th>Review %</th></tr></thead>
                    <tbody>
                      {departmentReports.map((d) => (
                        <tr key={d.departmentId}>
                          <td><strong>{d.departmentCode}</strong> · {d.departmentName}</td>
                          <td>{d.assignments}</td>
                          <td>{d.teams}</td>
                          <td>{d.completedProjects}</td>
                          <td><span className="prj-badge info">{d.reviewCompletionPct}%</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="prj-panel">
              <h3>Faculty Workload</h3>
              {!facultyWorkload.length ? <EmptyState icon="👨‍🏫" title="No faculty assigned yet" subtitle="Assign faculty to project courses." /> : (
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead><tr><th>Faculty</th><th>Subjects</th><th>Classes</th><th>Teams</th><th>Pending / Done</th></tr></thead>
                    <tbody>
                      {facultyWorkload.map((w) => (
                        <tr key={w.facultyId}>
                          <td><strong>{w.facultyName}</strong><div className="muted" style={{ fontSize: 11.5 }}>{w.departmentName}</div></td>
                          <td>{w.subjectCount}</td>
                          <td>{w.classCount}</td>
                          <td>{w.teamCount}</td>
                          <td>{w.pendingReviews} / <strong>{w.completedReviews}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Class-wise Progress & Active Teams */}
          <div className="prj-panel">
            <h3>Class-Wise Progress & Submission Rates</h3>
            {!classProgress.length ? <EmptyState icon="📈" title="No class analytics yet" /> : (
              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead><tr><th>Class</th><th>Teams</th><th>Approved</th><th>Completed</th><th>Review Completion</th><th>Submission Rate</th></tr></thead>
                  <tbody>
                    {classProgress.map((c) => (
                      <tr key={c.classSectionId}>
                        <td><strong>{c.label}</strong></td>
                        <td>{c.teamCount}</td>
                        <td>{c.approvedTeams}</td>
                        <td>{c.completedProjects}</td>
                        <td>{c.reviewCompletionPct}%</td>
                        <td>{c.submissionRatePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="prj-panel">
            <h3>Monitored Project Teams ({recentTeams.length})</h3>
            {!recentTeams.length ? <EmptyState icon="📁" title="No teams matching filters" /> : (
              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead><tr><th>Team</th><th>Subject</th><th>Class</th><th>Faculty</th><th>Status</th><th>Stage</th></tr></thead>
                  <tbody>
                    {recentTeams.map((t) => (
                      <tr key={t._id}>
                        <td><strong>{t.name}</strong> <span className="muted">({t.teamCode})</span></td>
                        <td>{t.subjectName}</td>
                        <td>{t.classLabel}</td>
                        <td>{t.facultyName}</td>
                        <td><span className={`prj-badge ${statusTone(t.status)}`}>{formatLabel(t.status)}</span></td>
                        <td><span className="prj-badge info">{formatLabel(t.progressStage)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin Academic Setup: Years, Semesters, Classes, Subjects */}
      {isAdmin && tab === "academics" && (
        <div className="prj-grid-2">
          <form className="prj-panel" onSubmit={(e) => { e.preventDefault(); submitAction(() => api.createAcademicYear(yearForm), () => setYearForm({ name: "", code: "", startDate: "", endDate: "", isCurrent: true }), "Academic year created"); }}>
            <h3>Academic Years ({catalog.academicYears.length})</h3>
            <div className="prj-form-grid">
              <label className="admin-field"><span>Name</span><input required value={yearForm.name} onChange={(e) => setYearForm((f) => ({ ...f, name: e.target.value }))} placeholder="2026–2027" /></label>
              <label className="admin-field"><span>Code</span><input required value={yearForm.code} onChange={(e) => setYearForm((f) => ({ ...f, code: e.target.value }))} placeholder="AY-2026-27" /></label>
            </div>
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Add Academic Year</button>
            <div className="prj-inline">{catalog.academicYears.map((y) => <span key={y._id} className={`prj-badge ${y.isCurrent ? "success" : ""}`}>{y.code} ({y.name})</span>)}</div>
          </form>

          <form className="prj-panel" onSubmit={(e) => { e.preventDefault(); submitAction(() => api.createSemester(semForm), () => setSemForm((f) => ({ ...f, name: "" })), "Semester created"); }}>
            <h3>Semesters ({catalog.semesters.length})</h3>
            <div className="prj-form-grid">
              <label className="admin-field">
                <span>Academic Year</span>
                <select required value={semForm.academicYearId} onChange={(e) => setSemForm((f) => ({ ...f, academicYearId: e.target.value }))}>
                  <option value="">Select year</option>
                  {catalog.academicYears.map((y) => <option key={y._id} value={y._id}>{y.name}</option>)}
                </select>
              </label>
              <label className="admin-field"><span>Semester Name</span><input required value={semForm.name} onChange={(e) => setSemForm((f) => ({ ...f, name: e.target.value }))} placeholder="Semester 6" /></label>
              <label className="admin-field"><span>Number</span><input type="number" min="1" max="12" required value={semForm.number} onChange={(e) => setSemForm((f) => ({ ...f, number: Number(e.target.value) }))} /></label>
            </div>
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Add Semester</button>
            <div className="prj-inline">{catalog.semesters.map((s) => <span key={s._id} className="prj-badge">Sem {s.number} · {s.name}</span>)}</div>
          </form>

          <form className="prj-panel" onSubmit={(e) => { e.preventDefault(); submitAction(() => api.createClassSection({ ...classForm, coordinatorId: classForm.coordinatorId || null, semesterId: classForm.semesterId || undefined, label: classForm.label || undefined }), () => setClassForm((f) => ({ ...f, section: "", label: "" })), "Class section created"); }}>
            <h3>Classes & Sections ({catalog.classSections.length})</h3>
            <div className="prj-form-grid">
              <label className="admin-field">
                <span>Department</span>
                <select required value={classForm.departmentId} onChange={(e) => setClassForm((f) => ({ ...f, departmentId: e.target.value }))}>
                  <option value="">Select department</option>
                  {catalog.departments.map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Academic Year</span>
                <select required value={classForm.academicYearId} onChange={(e) => setClassForm((f) => ({ ...f, academicYearId: e.target.value }))}>
                  <option value="">Select year</option>
                  {catalog.academicYears.map((y) => <option key={y._id} value={y._id}>{y.name}</option>)}
                </select>
              </label>
              <label className="admin-field"><span>Program</span><input required value={classForm.program} onChange={(e) => setClassForm((f) => ({ ...f, program: e.target.value }))} placeholder="B.Tech AIML" /></label>
              <label className="admin-field"><span>Year</span><input type="number" min="1" max="6" required value={classForm.yearOfStudy} onChange={(e) => setClassForm((f) => ({ ...f, yearOfStudy: Number(e.target.value) }))} /></label>
              <label className="admin-field"><span>Section</span><input required value={classForm.section} onChange={(e) => setClassForm((f) => ({ ...f, section: e.target.value }))} placeholder="B" /></label>
              <label className="admin-field"><span>Max Students (1–60)</span><input type="number" min="1" max="60" required value={classForm.maxStudents} onChange={(e) => setClassForm((f) => ({ ...f, maxStudents: Number(e.target.value) }))} /></label>
              <label className="admin-field"><span>Display Label (optional)</span><input value={classForm.label} onChange={(e) => setClassForm((f) => ({ ...f, label: e.target.value }))} placeholder="3rd Year – AIML – Section B" /></label>
            </div>
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Add Class Section</button>
            <div className="prj-inline">{catalog.classSections.map((c) => <span key={c._id} className="prj-badge info">{c.label} (max {c.maxStudents || 60})</span>)}</div>
          </form>

          <form className="prj-panel" onSubmit={(e) => { e.preventDefault(); submitAction(() => api.createSubject(subjForm), () => setSubjForm({ code: "", name: "", departmentId: "", credits: 3, description: "" }), "Subject created"); }}>
            <h3>Subjects ({catalog.subjects.length})</h3>
            <div className="prj-form-grid">
              <label className="admin-field"><span>Subject Code</span><input required value={subjForm.code} onChange={(e) => setSubjForm((f) => ({ ...f, code: e.target.value }))} placeholder="AI3502" /></label>
              <label className="admin-field"><span>Subject Name</span><input required value={subjForm.name} onChange={(e) => setSubjForm((f) => ({ ...f, name: e.target.value }))} placeholder="Deep Learning Project" /></label>
              <label className="admin-field">
                <span>Department</span>
                <select required value={subjForm.departmentId} onChange={(e) => setSubjForm((f) => ({ ...f, departmentId: e.target.value }))}>
                  <option value="">Select department</option>
                  {catalog.departments.map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
                </select>
              </label>
              <label className="admin-field"><span>Credits</span><input type="number" min="0" max="20" value={subjForm.credits} onChange={(e) => setSubjForm((f) => ({ ...f, credits: Number(e.target.value) }))} /></label>
            </div>
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Add Subject</button>
            <div className="prj-inline">{catalog.subjects.map((s) => <span key={s._id} className="prj-badge">{s.code} · {s.name}</span>)}</div>
          </form>
        </div>
      )}

      {/* Faculty-Subject-Class Assignments */}
      {isAdmin && tab === "assignments" && (
        <div className="prj-wrap">
          <form className="prj-panel" onSubmit={(e) => { e.preventDefault(); submitAction(() => api.createSubjectAssignment({ ...assignForm, coordinatorId: assignForm.coordinatorId || null }), () => {}, "Subject-class-faculty assignment created"); }}>
            <h3>Assign Faculty to Subject & Class</h3>
            <div className="prj-form-grid">
              <label className="admin-field">
                <span>Subject</span>
                <select required value={assignForm.subjectId} onChange={(e) => setAssignForm((f) => ({ ...f, subjectId: e.target.value }))}>
                  <option value="">Select subject</option>
                  {catalog.subjects.map((s) => <option key={s._id} value={s._id}>{s.code} — {s.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Class Section</span>
                <select required value={assignForm.classSectionId} onChange={(e) => setAssignForm((f) => ({ ...f, classSectionId: e.target.value }))}>
                  <option value="">Select class</option>
                  {catalog.classSections.map((c) => <option key={c._id} value={c._id}>{c.label}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Semester</span>
                <select required value={assignForm.semesterId} onChange={(e) => setAssignForm((f) => ({ ...f, semesterId: e.target.value }))}>
                  <option value="">Select semester</option>
                  {catalog.semesters.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Assigned Faculty</span>
                <select required value={assignForm.facultyId} onChange={(e) => setAssignForm((f) => ({ ...f, facultyId: e.target.value }))}>
                  <option value="">Select faculty</option>
                  {catalog.faculty.map((fac) => <option key={fac._id} value={fac._id}>{fac.name} ({fac.departmentName || "Faculty"})</option>)}
                </select>
              </label>
              <label className="admin-field"><span>Min Team Size</span><input type="number" min="1" max="12" value={assignForm.defaultMinTeamSize} onChange={(e) => setAssignForm((f) => ({ ...f, defaultMinTeamSize: Number(e.target.value) }))} /></label>
              <label className="admin-field"><span>Max Team Size</span><input type="number" min="1" max="12" value={assignForm.defaultMaxTeamSize} onChange={(e) => setAssignForm((f) => ({ ...f, defaultMaxTeamSize: Number(e.target.value) }))} /></label>
            </div>
            <div><button type="submit" className="btn btn-primary"><Plus size={14} /> Create Assignment</button></div>
          </form>

          <div className="prj-panel">
            <h3>Existing Assignments ({assignments.length})</h3>
            <div className="prj-table-wrap">
              <table className="prj-table">
                <thead><tr><th>Subject</th><th>Class</th><th>Faculty</th><th>Students</th><th>Teams</th></tr></thead>
                <tbody>
                  {assignments.map((a) => (
                    <tr key={a._id}>
                      <td><strong>{a.subject?.code}</strong> · {a.subject?.name}</td>
                      <td>{a.classSection?.label}</td>
                      <td>{a.faculty?.name}</td>
                      <td>{a.stats?.studentCount || 0}</td>
                      <td>{a.stats?.teamCount || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Student Roster Management */}
      {isAdmin && tab === "students" && (
        <div className="prj-wrap">
          <form className="prj-panel" onSubmit={(e) => { e.preventDefault(); const payload = { ...stuForm }; if (!payload.password) delete payload.password; submitAction(() => api.createStudent(payload), () => setStuForm({ rollNumber: "", name: "", email: "", password: "", departmentId: "", classSectionId: "" }), "Student created"); }}>
            <h3>Add Student & Class Mapping</h3>
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
              Supports roll numbers such as <code>24B11AI016</code> (AIML), <code>24B11DS001</code> (AI&amp;DS), <code>24B11IT001</code> (IT), and <code>24B11CS001</code> (CSE) — department, email, and initial password auto-fill when detected.
            </p>
            <div className="prj-form-grid">
              <label className="admin-field">
                <span>Roll Number</span>
                <input
                  required
                  value={stuForm.rollNumber}
                  onChange={(e) => {
                    const roll = e.target.value;
                    const hint = parseRollNumberHint(roll);
                    setStuForm((f) => {
                      const prevUpper = f.rollNumber.trim().toUpperCase();
                      const next = { ...f, rollNumber: roll };
                      if (!f.password || f.password === prevUpper) next.password = roll.trim().toUpperCase();
                      if (hint) {
                        if (!f.email || f.email.endsWith("@adityauniversity.in")) next.email = hint.suggestedEmail;
                        if (hint.departmentCode) {
                          const dept = catalog.departments.find((d) => d.code.toUpperCase() === hint.departmentCode);
                          if (dept) {
                            next.departmentId = dept._id;
                            const matchingClasses = catalog.classSections.filter((c) => String(c.departmentId) === String(dept._id));
                            if (matchingClasses.length === 1) next.classSectionId = matchingClasses[0]._id;
                            else if (!matchingClasses.some((c) => String(c._id) === String(f.classSectionId))) next.classSectionId = "";
                          }
                        }
                      }
                      return next;
                    });
                  }}
                  placeholder="24B11AI016"
                />
              </label>
              <label className="admin-field"><span>Full Name</span><input required value={stuForm.name} onChange={(e) => setStuForm((f) => ({ ...f, name: e.target.value }))} /></label>
              <label className="admin-field"><span>Email</span><input type="email" required value={stuForm.email} onChange={(e) => setStuForm((f) => ({ ...f, email: e.target.value }))} /></label>
              <label className="admin-field"><span>Login Password (defaults to roll no, min 8 chars)</span><input type="password" minLength={8} placeholder="Same as roll number" value={stuForm.password} onChange={(e) => setStuForm((f) => ({ ...f, password: e.target.value }))} /></label>
              <label className="admin-field">
                <span>Department</span>
                <select required value={stuForm.departmentId} onChange={(e) => setStuForm((f) => ({ ...f, departmentId: e.target.value, classSectionId: "" }))}>
                  <option value="">Select department</option>
                  {catalog.departments.map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Class & Section</span>
                <select required value={stuForm.classSectionId} onChange={(e) => setStuForm((f) => ({ ...f, classSectionId: e.target.value }))}>
                  <option value="">Select class</option>
                  {catalog.classSections.filter((c) => !stuForm.departmentId || String(c.departmentId) === String(stuForm.departmentId)).map((c) => (
                    <option key={c._id} value={c._id}>{c.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div><button type="submit" className="btn btn-primary"><Plus size={14} /> Add Student</button></div>
          </form>

          <form
            className="prj-panel"
            onSubmit={(e) => {
              e.preventDefault();
              const students = bulkForm.lines
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line) => {
                  const [rollNumber = "", name = "", email = ""] = line.split(",").map((p) => p.trim());
                  return { rollNumber, name: name || rollNumber, ...(email ? { email } : {}) };
                })
                .filter((row) => row.rollNumber);
              if (!students.length) {
                toast("Enter at least one student line (rollNumber, Name)", "warning");
                return;
              }
              submitAction(
                () => api.bulkCreateStudents({ departmentId: bulkForm.departmentId, classSectionId: bulkForm.classSectionId, ...(bulkForm.defaultPassword ? { defaultPassword: bulkForm.defaultPassword } : {}), students }),
                () => setBulkForm((b) => ({ ...b, lines: "" })),
                `Bulk roster import completed (${students.length} entries processed)`
              );
            }}
          >
            <h3>Bulk Student Roster Import</h3>
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
              Paste one student per line as <code>ROLL_NO, Full Name</code> (or <code>ROLL_NO, Full Name, Email</code>) to enroll an entire section at once.
            </p>
            <div className="prj-form-grid">
              <label className="admin-field">
                <span>Department</span>
                <select required value={bulkForm.departmentId} onChange={(e) => setBulkForm((b) => ({ ...b, departmentId: e.target.value, classSectionId: "" }))}>
                  <option value="">Select department</option>
                  {catalog.departments.map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Class & Section</span>
                <select required value={bulkForm.classSectionId} onChange={(e) => setBulkForm((b) => ({ ...b, classSectionId: e.target.value }))}>
                  <option value="">Select class</option>
                  {catalog.classSections.filter((c) => !bulkForm.departmentId || String(c.departmentId) === String(bulkForm.departmentId)).map((c) => (
                    <option key={c._id} value={c._id}>{c.label}</option>
                  ))}
                </select>
              </label>
              <label className="admin-field">
                <span>Initial Password (optional — defaults to roll no)</span>
                <input type="password" minLength={8} placeholder="Leave blank to use each student's roll number" value={bulkForm.defaultPassword} onChange={(e) => setBulkForm((b) => ({ ...b, defaultPassword: e.target.value }))} />
              </label>
              <label className="admin-field prj-form-full">
                <span>Student List (CSV lines)</span>
                <textarea rows={4} required value={bulkForm.lines} onChange={(e) => setBulkForm((b) => ({ ...b, lines: e.target.value }))} placeholder={"24B11AI010, Student Name\n24B11AI011, Another Student"} />
              </label>
            </div>
            <div><button type="submit" className="btn btn-soft"><Plus size={14} /> Import Students</button></div>
          </form>

          <div className="prj-panel">
            <div className="prj-panel-head">
              <div>
                <h3>Registered Students ({catalog.students.length})</h3>
                <p className="muted" style={{ margin: "2px 0 0", fontSize: 12.5 }}>Each class section enforces a maximum of 60 active students.</p>
              </div>
              <div className="prj-inline">
                <select value={rosterClassFilter} onChange={(e) => setRosterClassFilter(e.target.value)} aria-label="Filter students by class" style={{ padding: "7px 10px", borderRadius: 10 }}>
                  <option value="">All Classes</option>
                  {catalog.classSections.map((c) => {
                    const count = catalog.students.filter((st) => String(st.classSectionId) === String(c._id) && st.status === "active").length;
                    return <option key={c._id} value={c._id}>{c.label} ({count}/{c.maxStudents || 60})</option>;
                  })}
                </select>
                <input value={rosterSearch} onChange={(e) => setRosterSearch(e.target.value)} placeholder="Search roll or name..." style={{ padding: "7px 10px", borderRadius: 10 }} />
              </div>
            </div>
            <div className="prj-table-wrap">
              <table className="prj-table">
                <thead><tr><th>Roll No</th><th>Name</th><th>Email</th><th>Class</th><th>Status</th></tr></thead>
                <tbody>
                  {catalog.students
                    .filter((st) => (!rosterClassFilter || String(st.classSectionId) === String(rosterClassFilter)) && (!rosterSearch.trim() || `${st.rollNumber} ${st.name} ${st.email}`.toLowerCase().includes(rosterSearch.trim().toLowerCase())))
                    .slice(0, 60)
                    .map((st) => {
                      const cls = catalog.classSections.find((c) => String(c._id) === String(st.classSectionId));
                      return (
                        <tr key={st._id}>
                          <td><strong>{st.rollNumber}</strong></td>
                          <td>{st.name}</td>
                          <td>{st.email}</td>
                          <td>{cls?.label || "—"}</td>
                          <td><span className={`prj-badge ${statusTone(st.status)}`}>{st.status}</span></td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Course Coordinator Scopes */}
      {isAdmin && tab === "permissions" && (
        <form
          className="prj-panel"
          onSubmit={(e) => {
            e.preventDefault();
            submitAction(
              () => api.setCoordinatorScope(coordForm.facultyId, { isCoordinator: coordForm.isCoordinator, coordinatorDepartmentIds: coordForm.coordinatorDepartmentIds }),
              () => {},
              "Course coordinator permissions updated"
            );
          }}
        >
          <h3>Course Coordinator Role & Department Scope</h3>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Grant existing faculty members Course Coordinator access for specific departments without creating duplicate accounts.
          </p>
          <div className="prj-form-grid">
            <label className="admin-field">
              <span>Faculty Account</span>
              <select
                required
                value={coordForm.facultyId}
                onChange={(e) => {
                  const fac = catalog.faculty.find((f) => String(f._id) === String(e.target.value));
                  setCoordForm({
                    facultyId: e.target.value,
                    isCoordinator: fac ? !!fac.isCoordinator : true,
                    coordinatorDepartmentIds: (fac?.coordinatorDepartmentIds || []).map(String),
                  });
                }}
              >
                <option value="">Select faculty member</option>
                {catalog.faculty.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.name} ({f.departmentName || "Faculty"}){f.isCoordinator ? " · Coordinator" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="admin-field admin-check" style={{ alignSelf: "end", paddingBottom: 8 }}>
              <input type="checkbox" checked={coordForm.isCoordinator} onChange={(e) => setCoordForm((c) => ({ ...c, isCoordinator: e.target.checked }))} />
              <span>Enable Coordinator access</span>
            </label>
          </div>
          <div className="admin-field">
            <span>Authorized Departments</span>
            <div className="prj-inline">
              {catalog.departments.map((d) => {
                const checked = coordForm.coordinatorDepartmentIds.includes(String(d._id));
                return (
                  <label key={d._id} className="prj-badge" style={{ cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCoordForm((c) => ({
                          ...c,
                          coordinatorDepartmentIds: checked
                            ? c.coordinatorDepartmentIds.filter((id) => id !== String(d._id))
                            : [...c.coordinatorDepartmentIds, String(d._id)],
                        }))
                      }
                    />
                    {d.code} — {d.name}
                  </label>
                );
              })}
            </div>
          </div>
          <div><button type="submit" className="btn btn-primary">Save Coordinator Scope</button></div>
        </form>
      )}
    </div>
  );
}
