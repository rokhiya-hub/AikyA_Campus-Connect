import { useRef, useState } from "react";
import { Box, Camera, RotateCcw, RotateCw, Scan } from "lucide-react";

const TURN_STEP = 45;
const TILT_STEP = 10;

export default function ModelViewer({ name, stageClass, initialAngle, initialTilt, photo, children }) {
  const [view, setView] = useState({ angle: initialAngle, tilt: initialTilt });
  const [dragging, setDragging] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const reset = () => setView({ angle: initialAngle, tilt: initialTilt });
  const rotate = (angle, tilt = 0) => setView(current => ({
    angle: current.angle + angle,
    tilt: Math.max(10, Math.min(75, current.tilt + tilt)),
  }));

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    gesture.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function moveDrag(event) {
    const start = gesture.current;
    if (!start || start.pointer !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      start.moved = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    rotate(dx * 0.85, -dy * 0.45);
    start.x = event.clientX;
    start.y = event.clientY;
  }

  function endDrag(event) {
    if (gesture.current?.pointer !== event.pointerId) return;
    gesture.current = null;
    setDragging(false);
  }

  function handleKey(event) {
    if (event.target !== event.currentTarget) return;
    switch (event.key) {
      case "ArrowLeft": rotate(-TURN_STEP); break;
      case "ArrowRight": rotate(TURN_STEP); break;
      case "ArrowUp": rotate(0, TILT_STEP); break;
      case "ArrowDown": rotate(0, -TILT_STEP); break;
      case "Home": reset(); break;
      default: return;
    }
    event.preventDefault();
  }

  return <div className="building-model-wrap">
    {showPhoto ? <img className="cotton-photo" src={photo.src} alt={photo.alt} /> :
      <div className={`model-orbit ${stageClass}${dragging ? " is-dragging" : ""}`}
        role="group" aria-label={`${name} 3D model`}
        aria-description="Drag or use the arrow keys to rotate and tilt. Press Home to reset the view."
        tabIndex={0} style={{ "--orbit-angle": `${view.angle}deg`, "--orbit-tilt": `${view.tilt}deg` }}
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
        onLostPointerCapture={event => {
          // Touch starts with implicit capture on the tapped facade.
          if (event.target === event.currentTarget) endDrag(event);
        }}
        onPointerLeave={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) endDrag(event);
        }}
        onKeyDown={handleKey} onClickCapture={event => {
          if (suppressClick.current && event.detail > 0) event.stopPropagation();
        }}>
        {children}
      </div>}
    <div className="model-toolbar" role="group" aria-label="Building view controls">
      <button type="button" aria-label="Rotate building left" title="Rotate left" disabled={showPhoto} onClick={() => rotate(-TURN_STEP)}><RotateCcw size={16} /></button>
      <button type="button" aria-label="Reset building view" title="Reset view" disabled={showPhoto} onClick={reset}><Scan size={16} /></button>
      <button type="button" aria-label="Rotate building right" title="Rotate right" disabled={showPhoto} onClick={() => rotate(TURN_STEP)}><RotateCw size={16} /></button>
      {photo && <button type="button" className="model-photo-toggle" onClick={() => setShowPhoto(value => !value)}>
        {showPhoto ? <Box size={16} /> : <Camera size={16} />}{showPhoto ? "3D view" : "Photo"}
      </button>}
    </div>
    {!showPhoto && <p className="model-gesture-hint">Drag to rotate and tilt</p>}
  </div>;
}
