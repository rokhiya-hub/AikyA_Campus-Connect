import { useEffect, useRef, useState } from "react";
import { ArrowUpDown, MapPin, Minus, Plus, Users, MoveUpRight } from "lucide-react";
import { PLAN_WIDTH, PLAN_HEIGHT, roomRoute } from "../../data/indoorBuildings.js";
import { CourtyardGarden, RoomInterior } from "./PlanDetails.jsx";

const ICONS = { restroom: Users, stairs: MoveUpRight, lift: ArrowUpDown };
const position = (x, y) => ({ left: `${x / PLAN_WIDTH * 100}%`, top: `${y / PLAN_HEIGHT * 100}%` });

function RouteLine({ points }) {
  return <div className="indoor-route" aria-hidden="true">
    {points.slice(1).map(([x, y], index) => {
      const [previousX, previousY] = points[index];
      return <span key={index} className={`indoor-route-segment ${x === previousX ? "vertical" : "horizontal"}`} style={{
        ...position(Math.min(x, previousX), Math.min(y, previousY)),
        ...(x === previousX ? { height: `${Math.abs(y - previousY) / PLAN_HEIGHT * 100}%` } : { width: `${Math.abs(x - previousX) / PLAN_WIDTH * 100}%` }),
      }} />;
    })}
    {points.length > 1 && <span className="indoor-route-start" style={position(...points[0])} />}
    <span className="indoor-route-end" style={position(...points.at(-1))}><MapPin size={23} fill="currentColor" /></span>
  </div>;
}

export default function FloorPlan({ floor, selected, onSelect, route }) {
  const [zoom, setZoom] = useState(1);
  const scrollArea = useRef(null);
  useEffect(() => {
    if (selected?.floor.level !== floor.level) return;
    const scroll = scrollArea.current;
    const center = (selected.room.x + selected.room.width / 2) / PLAN_WIDTH;
    scroll.scrollLeft = center * scroll.scrollWidth - scroll.clientWidth / 2;
  }, [selected, floor.level, zoom]);
  const points = route && route.destination.floor.level === floor.level
    ? roomRoute(floor, route.destination.room, route.transport)
    : route?.startRoom && route.origin === floor.level
      ? roomRoute(floor, floor.rooms.find(room => room.id === route.transport), route.startRoom)
      : null;
  return <>
    <div className="indoor-plan-area">
      <div ref={scrollArea} className="indoor-plan-scroll" tabIndex={0} aria-label={`${floor.name} floor plan, scroll to explore`}>
        <div className={`indoor-blueprint${floor.layout === "courtyard" ? " courtyard-plan" : ""}`} style={{ width: `${zoom * 100}%`, minWidth: `${zoom * 540}px` }}>
          {floor.layout === "u-shaped" ? <>
            <CourtyardGarden openWing />
            <svg className="indoor-u-outline" viewBox="0 0 1000 440" aria-hidden="true">
              <path d="M20 30 H980 V420 H750 V170 H250 V420 H20 Z" />
            </svg>
            <span className="indoor-cross-corridor">CROSS-CORRIDOR</span>
          </> : floor.layout === "courtyard" ? <>
            <div className="indoor-footprint" />
            <div className={`indoor-courtyard${floor.courtyardLabel !== undefined ? " hostel-courtyard" : ""}`}>{floor.courtyardLabel === undefined && <CourtyardGarden />}<span>{floor.courtyardLabel ?? "COURTYARD"}</span></div>
            <span className="indoor-ring-label">CORRIDOR</span>
          </> : <><div className="indoor-footprint" />
          <span className="indoor-wing-label left">LEFT WING</span><span className="indoor-wing-label right">RIGHT WING</span>
          <span className="indoor-corridor">COMMON CORRIDOR</span></>}
          {floor.rooms.map(room => {
            const Icon = ICONS[room.type];
            const active = selected?.floor.level === floor.level && selected.room.id === room.id;
            const start = route && (
              route.origin === floor.level && (route.startRoom || route.transport) === room.id ||
              route.destination.floor.level === floor.level && route.transport === room.id
            );
            return <button type="button" key={room.id} className={`indoor-room room-${room.type}${active ? " selected" : ""}${start ? " route-origin" : ""}`}
              style={{ ...position(room.x, room.y), width: `${room.width / PLAN_WIDTH * 100}%`, height: `${room.height / PLAN_HEIGHT * 100}%` }}
              onClick={() => onSelect(floor, room)} aria-label={room.name} aria-pressed={active}>
              <RoomInterior room={room} residential={floor.courtyardLabel !== undefined} />
              <span className="plan-room-label">{Icon && <Icon size={13} />} {room.id === "stairs" ? "Stairs" : room.name}</span>
              <i className={`indoor-door${room.doorSide === "top" ? " top-door" : room.doorSide === "left" ? " left-door" : room.doorSide === "right" || room.via ? " side-door" : ""}`} style={floor.layout === "courtyard" ? {
                left: `${(room.door[0] - room.x) / room.width * 100}%`,
                top: `${(room.door[1] - room.y) / room.height * 100}%`,
                transform: "translate(-50%, -50%)", right: "auto", bottom: "auto",
              } : undefined} aria-hidden="true" />
            </button>;
          })}
          {points && <RouteLine points={points} />}
        </div>
      </div>
      <div className="indoor-zoom" aria-label="Floor plan zoom">
        <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .25))}><Minus size={16} /></button>
        <span>{ Math.round(zoom * 100) }%</span>
        <button type="button" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom(value => Math.min(2, value + .25))}><Plus size={16} /></button>
      </div>
    </div>
    <div className="indoor-legend"><span><i className="legend-room" /> Room</span><span><i className="legend-facility" /> Facility</span><span><i className="legend-selected" /> Selected</span><span><i className="legend-route" /> Route</span></div>
  </>;
}
