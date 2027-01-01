import { useRef, useState } from "react";
import { Car, ExternalLink, Maximize2, Minimize2, RotateCcw } from "lucide-react";

const DRIVE_URL = import.meta.env.BASE_URL + "aditya-drive/index.html";

const CONTROLS = [
  { key: "WASD", label: "Drive / Walk" },
  { key: "F", label: "Exit / Enter car" },
  { key: "C", label: "Camera" },
  { key: "M", label: "Map & fast travel" },
  { key: "T", label: "Time of day" },
  { key: "V", label: "Sound" },
  { key: "R", label: "Recover" },
  { key: "Space", label: "Brake / Jump" },
];

export default function AdityaDrive() {
  const stageRef = useRef(null);
  const [frameKey, setFrameKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  async function toggleFullscreen() {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        await el.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch {
      window.open(DRIVE_URL, "_blank", "noopener,noreferrer");
    }
  }

  function handleReload() {
    setLoading(true);
    setFrameKey((k) => k + 1);
  }

  return (
    <section
      className="fade-in"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        height: "calc(100vh - 116px)",
        minHeight: 540,
      }}
    >
      <div
        className="card"
        style={{
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              display: "grid",
              placeItems: "center",
              background: "var(--grad-ai)",
              color: "#fff",
              flexShrink: 0,
            }}
          >
            <Car size={18} />
          </span>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Aditya Drive</h1>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: "rgba(56, 189, 248, 0.14)",
                  color: "#38bdf8",
                }}
              >
                3D Campus Game
              </span>
            </div>
            <p className="muted" style={{ fontSize: 12, margin: 0 }}>
              Surampalem · Drive or walk around campus
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={handleReload}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", fontSize: 12.5 }}
          >
            <RotateCcw size={14} />
            Reload
          </button>
          <button
            type="button"
            className="btn btn-soft"
            onClick={toggleFullscreen}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", fontSize: 12.5 }}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {isFullscreen ? "Exit full screen" : "Full screen"}
          </button>
          <a
            href={DRIVE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 14px",
              fontSize: 12.5,
              textDecoration: "none",
            }}
          >
            <ExternalLink size={14} />
            Play in new tab
          </a>
        </div>
      </div>

      <div
        ref={stageRef}
        className="card"
        style={{
          position: "relative",
          flex: 1,
          minHeight: 420,
          padding: 0,
          overflow: "hidden",
          background: "#0b1522",
        }}
      >
        {loading && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              background: "#0b1522",
              zIndex: 2,
              pointerEvents: "none",
            }}
          >
            <div style={{ textAlign: "center", display: "grid", gap: 8 }}>
              <Car size={28} style={{ margin: "0 auto", color: "#38bdf8" }} />
              <strong style={{ fontSize: 14 }}>Loading Aditya Drive…</strong>
              <span className="muted" style={{ fontSize: 12 }}>
                Click inside the viewport once loaded to use keyboard controls
              </span>
            </div>
          </div>
        )}
        <iframe
          key={frameKey}
          src={DRIVE_URL}
          title="Aditya Drive · Surampalem 3D Campus Game"
          allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope"
          allowFullScreen
          onLoad={() => setLoading(false)}
          style={{
            width: "100%",
            height: "100%",
            border: "none",
            display: "block",
            background: "#0b1522",
          }}
        />
      </div>

      <div
        className="card"
        style={{
          padding: "8px 14px",
          display: "flex",
          alignItems: "center",
          gap: 14,
          flexWrap: "wrap",
          fontSize: 11.5,
        }}
      >
        {CONTROLS.map((c) => (
          <span key={c.key} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <kbd
              style={{
                padding: "2px 6px",
                borderRadius: 6,
                background: "var(--surface-2)",
                border: "1px solid var(--border-strong)",
                fontSize: 10.5,
                fontWeight: 700,
              }}
            >
              {c.key}
            </kbd>
            <span className="muted">{c.label}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
