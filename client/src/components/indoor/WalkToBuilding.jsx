import { useMemo } from "react";
import { campusLayout, mappedPlaceIndex } from "../../lib/campusOsm.js";
import { buildCampusGraph, findCampusRoute } from "../../lib/campusRouting.js";

export default function WalkToBuilding({ building, geo, onInside }) {
  const graph = useMemo(() => buildCampusGraph(campusLayout), []);
  const walk = useMemo(() => {
    if (!geo.location) return null;
    const target = mappedPlaceIndex.get(building.mapPlaceIds[0]);
    return findCampusRoute(graph, geo.location, target);
  }, [graph, geo.location, building]);
  return <section className="indoor-directions" aria-label="Walk from your location">
    <strong>Walk to {building.name}</strong>
    <p role="status">{geo.error || (geo.locating ? "Finding your current location…" :
      walk?.status === "ready" ? `${walk.distanceMeters} m along mapped paths · about ${walk.durationMinutes || 1} min` : walk?.message)}</p>
    {walk?.status === "ready" && <>
      <ol>{walk.steps.map((step, index) => <li key={index}>{step.text} · {step.distanceMeters} m</li>)}
        <li>Reach the mapped path near {building.name}. Use the signed entrance.</li></ol>
      <small>Outdoor GPS{geo.location.accuracy != null && ` ±${Math.round(geo.location.accuracy)} m`} · <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></small>
    </>}
    <div className="indoor-route-controls">
      <button type="button" className="indoor-primary" onClick={onInside}>I’m inside {building.name}</button>
      {geo.error && <button type="button" className="indoor-text-button" onClick={geo.locate}>Retry location</button>}
    </div>
  </section>;
}
