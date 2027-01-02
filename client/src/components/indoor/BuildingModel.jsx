import VisveswarayaModel from "./VisveswarayaModel.jsx";
import CottonBhavanModel from "./CottonBhavanModel.jsx";
import ModelViewer from "./ModelViewer.jsx";

function Facade({ floor, active, onSelect, face }) {
  const front = face === "front";
  return <button type="button" className={`model-face model-${face}${active ? " model-active" : ""}`}
    onClick={() => onSelect(floor.level)} aria-label={`Show ${floor.name} on building`}
    aria-pressed={active} tabIndex={front ? 0 : -1} aria-hidden={!front || undefined}>
    <span className="model-glass" />
    <span className="model-zigzag" />
    {front && <span className="model-core" />}
    <span className="model-floor-label">{floor.label}</span>
  </button>;
}

export default function BuildingModel({ building, level, onSelect }) {
  if (building.floors[0].layout === "courtyard") return <VisveswarayaModel building={building} level={level} onSelect={onSelect} />;
  if (building.id === "cotton-bhavan") return <CottonBhavanModel building={building} level={level} onSelect={onSelect} />;
  return <ModelViewer name={building.name} stageClass="building-stage" initialAngle={-27} initialTilt={20}>
      <div className="model-ground" />
      <div className="building-model orbit-scene" style={{ "--floors": building.floors.length }}>
        {[...building.floors].reverse().map((floor, index) => <div key={floor.level} className="model-storey" style={{ "--storey": index }}>
          {["front", "right", "back", "left"].map(face => <Facade key={face} face={face}
            floor={floor} active={floor.level === level} onSelect={onSelect} />)}
          <div className={`model-slab${floor.level === level ? " model-active" : ""}`} />
        </div>)}
        <div className="model-roof"><span /></div>
      </div>
  </ModelViewer>;
}
