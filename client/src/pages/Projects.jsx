import { useState } from "react";
import { LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { PageHeader, SkeletonGrid } from "../components/ui.jsx";
import ProjectAuthCard from "../components/projects/ProjectAuthCard.jsx";
import StudentProjectsDashboard from "../components/projects/StudentProjectsDashboard.jsx";
import FacultyProjectsDashboard from "../components/projects/FacultyProjectsDashboard.jsx";
import AdminProjectsDashboard from "../components/projects/AdminProjectsDashboard.jsx";

export default function Projects() {
  const { user, loading, logout } = useAuth();
  const [facultyView, setFacultyView] = useState("faculty"); // "faculty" | "coordinator"

  if (loading) {
    return (
      <div>
        <PageHeader kicker="Academics" title="Project Management" sub="Loading your project workspace..." />
        <SkeletonGrid count={6} height={140} />
      </div>
    );
  }

  if (!user || !["student", "faculty", "coordinator", "admin"].includes(user.role)) {
    return (
      <div>
        <PageHeader
          kicker="Academics"
          title="Project Management System"
          sub="Form class-based project teams, submit deliverables, schedule 3-stage reviews, and track individual evaluations."
        />
        <ProjectAuthCard />
      </div>
    );
  }

  const showCoordinatorToggle = user.role === "faculty" && user.isCoordinator;

  return (
    <div>
      <PageHeader
        kicker="Academics"
        title="Projects"
        sub={`Signed in as ${user.name || user.username} (${user.role.toUpperCase()}${user.rollNumber ? ` · ${user.rollNumber}` : ""})`}
        actions={
          <>
            {showCoordinatorToggle && (
              <div className="prj-tabs">
                <button type="button" className={`prj-tab ${facultyView === "faculty" ? "active" : ""}`} onClick={() => setFacultyView("faculty")}>
                  Faculty View
                </button>
                <button type="button" className={`prj-tab ${facultyView === "coordinator" ? "active" : ""}`} onClick={() => setFacultyView("coordinator")}>
                  Coordinator View
                </button>
              </div>
            )}
            <button type="button" className="btn btn-soft" onClick={logout}>
              <LogOut size={15} /> Sign out
            </button>
          </>
        }
      />

      {user.role === "student" && <StudentProjectsDashboard user={user} />}
      {user.role === "faculty" && (facultyView === "coordinator" && user.isCoordinator
        ? <AdminProjectsDashboard user={user} />
        : <FacultyProjectsDashboard user={user} />)}
      {(user.role === "coordinator" || user.role === "admin") && <AdminProjectsDashboard user={user} />}
    </div>
  );
}
