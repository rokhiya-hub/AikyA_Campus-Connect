import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronRight, MapPin, Navigation, Search, X, Info } from "lucide-react";
import BuildingModel from "../components/indoor/BuildingModel.jsx";
import FloorPlan from "../components/indoor/FloorPlan.jsx";
import WalkToBuilding from "../components/indoor/WalkToBuilding.jsx";
import { useLiveGeolocation } from "../lib/useLiveGeolocation.js";
import { indoorBuildings, searchableRooms } from "../data/indoorBuildings.js";
import "../components/indoor/indoor.css";

function RoomSearch({ building, onSelect }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = query.trim() ? searchableRooms(building, query) : [];
  return <div className="indoor-search" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    <div className="indoor-search-field"><Search size={19} /><input aria-label="Search rooms and facilities" placeholder="Search rooms and facilities…" value={query} onChange={event => { setQuery(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {query && <button type="button" aria-label="Clear room search" onClick={() => { setQuery(""); setOpen(false); }}><X size={16} /></button>}</div>
    {open && query.trim() && <div className="indoor-search-results" aria-label="Room search results">
      {results.length ? results.map(({ floor, room }) => <button type="button" key={`${floor.level}-${room.id}`} onClick={() => { onSelect(floor, room); setQuery(""); setOpen(false); }}><MapPin size={17} /><span>{room.name}<small>{floor.name}</small></span><ChevronRight size={15} /></button>) : <p>No matching rooms. Try a room name or floor.</p>}
    </div>}
  </div>;
}

function Directions({ building, route, level, onFloor, onStop }) {
  const target = route.destination.floor;
  const destination = route.destination.room;
  const origin = building.floors.find(floor => floor.level === route.origin);
  const start = target.rooms.find(room => room.id === route.transport);
  const transport = start.name.toLowerCase();
  const source = route.startRoom ? origin.rooms.find(room => room.id === route.startRoom) : start;
  const alreadyThere = destination.id === route.transport;
  const side = destination.door[0] < start.door[0] ? "left" : "right";
  return <section className="indoor-directions" aria-label="Indoor directions" aria-live="polite">
    <div className="indoor-directions-head"><div><Navigation size={18} /><strong>Directions to {destination.name}</strong></div><button type="button" onClick={onStop}>End route <X size={15} /></button></div>
    <ol>
      <li>Start at the {source.name.toLowerCase()} on {origin.name.toLowerCase()}.</li>
      {origin.level !== target.level && route.startRoom && source.id !== route.transport && <li>Follow the corridor to the {transport}.</li>}
      {origin.level !== target.level && <li>Take the {transport} {target.level > origin.level ? "up" : "down"} to {target.name.toLowerCase()}.</li>}
      {!alreadyThere && target.layout === "u-shaped" && <li>{start.passage && destination.passage && start.passage[0] !== destination.passage[0] ? "Cross the corridor into the opposite wing" : "Follow the highlighted passage"} to {destination.name}.</li>}
      {!alreadyThere && target.layout === "courtyard" && <li>Follow the highlighted corridor around the courtyard to {destination.name}.</li>}
      {!alreadyThere && target.layout !== "u-shaped" && target.layout !== "courtyard" && <li>Enter the common corridor and head {side} toward {destination.name}. {destination.via && "Turn into the restroom passage."}</li>}
      <li>{alreadyThere ? `You are at ${destination.name}.` : `Arrive at the marked doorway for ${destination.name}.`}</li>
    </ol>
    {route.startRoom && origin.level !== target.level && level !== origin.level && <button type="button" className="indoor-text-button" onClick={() => onFloor(origin.level)}>View starting floor <ArrowRight size={15} /></button>}
    {level !== target.level && <button type="button" className="indoor-text-button" onClick={() => onFloor(target.level)}>View destination floor <ArrowRight size={15} /></button>}
  </section>;
}

function BuildingExplorer({ building }) {
  const [level, setLevel] = useState(0);
  const [selected, setSelected] = useState(null);
  const [origin, setOrigin] = useState(0);
  const hostel = building.type === "hostel";
  const sameFloor = building.floors[0].layout === "courtyard" && !hostel;
  const originFloor = sameFloor ? (selected?.floor || building.floors[0]) : building.floors.find(floor => floor.level === origin);
  const connections = originFloor.rooms;
  const [transport, setTransport] = useState(sameFloor || hostel ? "main-gate" : connections.find(room => room.type === "stairs").id);
  const startId = connections.some(room => room.id === transport) ? transport : connections[0].id;
  const [route, setRoute] = useState(null);
  const geo = useLiveGeolocation();
  const [inside, setInside] = useState(false);
  const destinationPanel = useRef(null);
  useEffect(() => {
    if (selected) destinationPanel.current?.scrollIntoView?.({ block: "start" });
  }, [selected]);
  const clearDestination = () => {
    geo.stop();
    setSelected(null);
    setInside(false);
    setRoute(null);
  };
  const floor = building.floors.find(floor => floor.level === level);
  const selectFloor = (nextLevel) => {
    setLevel(nextLevel);
  };
  const selectRoom = (nextFloor, room) => {
    setSelected({ floor: nextFloor, room });
    setLevel(nextFloor.level);
    setRoute(null);
    if (!inside && !geo.tracking && !geo.locating) geo.locate();
  };
  const startRoute = () => {
    geo.stop();
    setInside(true);
    const startRoom = connections.find(room => room.id === startId);
    const transfer = ["lift", "stairs"].includes(startRoom.type) ? startRoom :
      connections.find(room => room.type === "stairs" && room.passage?.[0] === startRoom.passage?.[0]) ||
      connections.find(room => room.type === "stairs");
    setRoute({
      origin: originFloor.level,
      transport: originFloor.level === selected.floor.level ? startId : transfer.id,
      startRoom: startId,
      destination: selected,
    });
    setLevel(selected.floor.level);
  };
  return <>
    <header className="indoor-page-heading">
      <h1>{building.name}</h1>
      <RoomSearch building={building} onSelect={selectRoom} />
    </header>
    <div className="indoor-explorer-grid">
      <section className="indoor-map-panel" aria-label="Interactive floor map">
        <div className="indoor-map-heading"><div><h2>{floor.name}</h2><p>{floor.description}</p></div>
          <div className="indoor-floor-tabs" aria-label="Select floor">{building.floors.map(item => <button type="button" key={item.level} aria-label={`View ${item.name}`} aria-pressed={item.level === level} onClick={() => selectFloor(item.level)}>{item.label}</button>)}</div>
        </div>
        <FloorPlan floor={floor} selected={selected} onSelect={selectRoom} route={route} />
        <div ref={destinationPanel} className="indoor-destination" aria-live="polite">
          <div className="indoor-destination-icon"><MapPin size={24} /></div>
          <div className="indoor-destination-name"><strong>{selected ? selected.room.name : "Choose a destination"}</strong><small>{selected ? `${selected.floor.name} · ${building.name}` : "Select a room on the map or search above."}</small></div>
          {selected && <button type="button" className="indoor-clear" aria-label="Clear destination" onClick={clearDestination}><X size={18} /></button>}
        </div>
        {selected && !inside && <WalkToBuilding building={building} geo={geo} onInside={() => { geo.stop(); setInside(true); }} />}
        {selected && (inside || geo.error) && <>
        <p className="indoor-note">Inside {building.name}, confirm the floor and landmark you can see. GPS cannot identify your indoor floor.</p>
        <div className="indoor-route-controls">
          {!sameFloor && <label>Starting floor<select aria-label="Starting floor" value={origin} onChange={event => { setOrigin(Number(event.target.value)); if (hostel) setTransport(event.target.value === "0" ? "main-gate" : "stairs"); setRoute(null); }}>{building.floors.map(item => <option value={item.level} key={item.level}>{item.name}</option>)}</select></label>}
          <label>Start at<select aria-label="Start at" value={startId} onChange={event => { setTransport(event.target.value); setRoute(null); }}>{connections.map(room => <option value={room.id} key={room.id}>{room.id === "stairs" && !hostel ? "Central staircase" : room.name}</option>)}</select></label>
          <button className="indoor-primary" type="button" onClick={startRoute}><Navigation size={17} /> {route ? "Show route" : "Start navigation"} <ArrowRight size={17} /></button>
        </div></>}
        {sameFloor && selected && <p className="indoor-note"><Info size={16} /> Indoor directions begin on {selected.floor.name.toLowerCase()}. Follow building signs to that floor. Stair and lift locations are pending confirmation.</p>}
        {route && <Directions building={building} route={route} level={level} onFloor={setLevel} onStop={clearDestination} />}
      </section>
      <section className="indoor-model-panel" aria-labelledby="indoor-model-heading">
        <h2 id="indoor-model-heading">Building model</h2>
        <BuildingModel building={building} level={level} onSelect={selectFloor} />
      </section>
    </div>
    <p className="indoor-note"><Info size={16} /> Floor plans are approximate. Furniture and landscaping are illustrative. Directions start from your selected location.</p>
  </>;
}

export default function Buildings() {
  const { buildingId = "dott" } = useParams();
  const building = indoorBuildings.find(item => item.id === buildingId);
  if (!building) return <Navigate to="/map" replace />;
  return <div className="indoor-page">
    <nav className="indoor-map-links" aria-label="Campus navigation">
      <Link className="indoor-back" to="/map"><ArrowLeft size={15} /> Campus map</Link>
      <Link className="indoor-back" to={`/map?route=${encodeURIComponent('osm:' + building.mapPlaceIds[0])}`} aria-label={`Walking directions to ${building.name}`}><Navigation size={15} /> Walking directions</Link>
    </nav>
    <BuildingExplorer key={building.id} building={building} />
  </div>;
}
