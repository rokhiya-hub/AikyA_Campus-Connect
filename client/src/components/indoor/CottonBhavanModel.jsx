import courtyardPhoto from "../../assets/cotton-bhavan-courtyard.png";
import ModelViewer from "./ModelViewer.jsx";

const photo = {
  src: courtyardPhoto,
  alt: "Cotton Bhavan’s white balcony wings around a garden and central walkway",
};

const walls = ["rear", "inner-rear", "left", "inner-left", "right", "inner-right"];

function Balcony({ floor, active, onSelect, main }) {
  const content = <><span className="cotton-openings" /><span className="cotton-columns" />
    {floor.level > 0 && <span className="cotton-balustrade" />}
    <span className="cotton-level">{floor.label}</span></>;
  const className = `cotton-balcony${active ? " is-selected" : ""}`;
  return <button className={className} type="button" onClick={() => onSelect(floor.level)}
    aria-label={`Show ${floor.name} on building`} aria-pressed={active}
    tabIndex={main ? 0 : -1} aria-hidden={!main || undefined}>{content}</button>;
}

export default function CottonBhavanModel({ building, level, onSelect }) {
  const floors = [...building.floors].reverse();
  return <ModelViewer name={building.name} stageClass="cotton-stage" initialAngle={-12} initialTilt={34} photo={photo}>
    <div className="cotton-model orbit-scene">
      <div className="cotton-garden"><span /></div>
      {walls.map(wall => <div key={wall} className={`cotton-wall cotton-${wall}`}>
        <div className="cotton-parapet" />
        {floors.map(floor => <Balcony key={floor.level} floor={floor}
          active={floor.level === level} main={wall === "inner-rear"} onSelect={onSelect} />)}
      </div>)}
      <div className="cotton-roof" aria-hidden="true"><span /><span /><span /></div>
      <div className="cotton-wing-end cotton-end-left" aria-hidden="true" />
      <div className="cotton-wing-end cotton-end-right" aria-hidden="true" />
    </div>
  </ModelViewer>;
}
