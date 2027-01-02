import ModelViewer from "./ModelViewer.jsx";

function Storey({ floor, selected, onSelect }) {
  const active = selected === floor.level;
  return <div className="vis-model-storey" style={{ "--level": floor.level }}>
    {["front", "back", "left", "right", "inner-front", "inner-back", "inner-left", "inner-right"].map(side => {
      const facade = `vis-facade vis-${side}${active ? " is-selected" : ""}`;
      const content = <><span className="vis-windows" /><span className="vis-floor-label">{floor.label}</span></>;
      return <button key={side} type="button" className={facade}
        aria-label={`Show ${floor.name} on building`} aria-pressed={!!active} tabIndex={side === "front" ? 0 : -1}
        aria-hidden={side !== "front" || undefined} onClick={() => onSelect(floor.level)}>{content}</button>;
    })}
  </div>;
}

export default function VisveswarayaModel({ building, level, onSelect }) {
  return <ModelViewer name={building.name} stageClass="vis-model-stage" initialAngle={-18} initialTilt={35}>
      <div className="vis-model-scene orbit-scene" style={{ "--storeys": building.floors.length }}>
        <div className={`vis-model-ground${building.type === "hostel" ? " hostel-model-ground" : ""}`}><span /><i /><i /><i /><i /></div>
        {building.floors.map(floor => <Storey key={floor.level}
          floor={floor} selected={level} onSelect={onSelect} />)}
        <div className="vis-roof" aria-hidden="true">
          {["front", "back", "left", "right"].map(side => <div key={side} className={`vis-roof-wing roof-${side}`}><span /></div>)}
        </div>
      </div>
  </ModelViewer>;
}
