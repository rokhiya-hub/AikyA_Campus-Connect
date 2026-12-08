import { useState } from "react";
import { FolderKanban, GraduationCap, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";

export default function ProjectAuthCard() {
  const { login } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState("student");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isDevServer = typeof __AIKYA_DEV_SERVER__ !== "undefined" && __AIKYA_DEV_SERVER__;
  const devQuickProfiles = isDevServer
    ? [
        { label: "AIML 24B11AI016", mode: "student", username: "24B11AI016" },
        { label: "DS 24B11DS001", mode: "student", username: "24B11DS001" },
        { label: "IT 24B11IT001", mode: "student", username: "24B11IT001" },
        { label: "CSE 24B11CS001", mode: "student", username: "24B11CS001" },
        { label: "AIML Faculty", mode: "faculty", username: "magantivenkatesh@adityauniversity.in" },
        { label: "Coordinator", mode: "coordinator", username: "kovvuribhargavi@adityauniversity.in" },
      ]
    : [];

  function fillQuickProfile(profile) {
    setMode(profile.mode);
    setUsername(profile.username);
    setPassword(profile.mode === "student" ? profile.username : "");
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await login(username.trim(), password, mode);
      toast(`Signed in as ${data.name || data.username}`, "success");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login-wrap" style={{ paddingTop: 28 }}>
      <form className="admin-login" style={{ maxWidth: 460 }} onSubmit={handleSubmit}>
        <div className="prj-inline">
          <span className="rc-avatar"><FolderKanban size={22} /></span>
          <div>
            <h2 style={{ margin: 0 }}>AIKYA Projects Sign In</h2>
            <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
              Access your student, faculty, coordinator, or admin project workspace.
            </p>
          </div>
        </div>

        <div className="faculty-role-switch" style={{ flexWrap: "wrap" }}>
          <button type="button" className={mode === "student" ? "active" : ""} onClick={() => { setMode("student"); setError(""); }}>
            Student
          </button>
          <button type="button" className={mode === "faculty" ? "active" : ""} onClick={() => { setMode("faculty"); setError(""); }}>
            Faculty
          </button>
          <button type="button" className={mode === "coordinator" ? "active" : ""} onClick={() => { setMode("coordinator"); setError(""); }}>
            Coordinator
          </button>
          <button type="button" className={mode === "admin" ? "active" : ""} onClick={() => { setMode("admin"); setError(""); }}>
            Admin
          </button>
        </div>

        <label className="admin-field">
          <span>
            {mode === "student" ? "Roll number or student email" : mode === "admin" ? "Admin username" : "Faculty email"}
          </span>
          <input
            name="username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            placeholder={mode === "student" ? "24B11AI016 or email" : mode === "admin" ? "admin" : "name@adityauniversity.in"}
          />
        </label>

        <label className="admin-field">
          <span>Password</span>
          <input name="password" autoComplete="current-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>

        {error && <div className="admin-error" role="alert">{error}</div>}

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? "Signing in..." : `Sign in as ${mode.charAt(0).toUpperCase() + mode.slice(1)}`}
        </button>

        {devQuickProfiles.length > 0 && (
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="muted" style={{ fontSize: 11.5 }}>Local dev quick-fill (student password = roll number; excluded from production builds):</span>
            <div className="prj-inline">
              {devQuickProfiles.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="admin-btn small"
                  onClick={() => fillQuickProfile(p)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="prj-inline" style={{ justifyContent: "space-between", fontSize: 12, color: "var(--text-weak)" }}>
          <span className="prj-inline"><Users size={13} /> Class-isolated teams</span>
          <span className="prj-inline"><GraduationCap size={13} /> 3-stage reviews</span>
          <span className="prj-inline"><ShieldCheck size={13} /> Private marks</span>
        </div>
      </form>
    </div>
  );
}
