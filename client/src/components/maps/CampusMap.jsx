import { useMemo, useRef, useState, useEffect, useCallback } from "react";
import {
  Plus, Minus, Target, X, Navigation, Star, Search, Loader2,
  Building2, Utensils, House, Trees, BookOpen, Landmark, HeartPulse,
  Route, LayoutGrid, ArrowUpRight, Compass, Layers, Tag, Map as MapIcon, Satellite,
  ArrowRight, RefreshCw, DoorOpen, MapPin, Info, Clock3, Footprints,
} from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useUniverse, CAMPUS_CENTER, CAMPUS_GATE, getCampusConfig } from "../../lib/useUniverse.js";
import { useTheme } from "../../app/providers/ThemeContext.jsx";
import { useFavorites } from "../../lib/useFavorites.js";
import { StatusBadge, formatPrice } from "../common/ui.jsx";
import DirectionsPanel from "./DirectionsPanel.jsx";
import { indoorMapPath } from "../../data/indoorBuildings.js";
import { useNavigate, useSearchParams } from "react-router-dom";
import { findBuilding, floorKey, roomGroups, hasCoordinates, isVerified } from "../../lib/campusInfo.js";
import { useLiveGeolocation } from "../../lib/useLiveGeolocation.js";
import DataStatus from "../data/DataStatus.jsx";

import { resolveMapPlaces, rankMapMatches, featureToPlace, withCampusCatalog, MAP_COLORS } from "../../lib/campusOsm.js";
import useLiveCampusMap from "../../lib/useLiveCampusMap.js";
import { buildCampusGraph, findCampusRoute } from "../../lib/campusRouting.js";
import useCampusLayout from "./useCampusLayout.js";
import MappedPlaceDetail from "./MappedPlaceDetail.jsx";
import useMapFullscreen from "../../lib/useMapFullscreen.js";
import MapFullscreenBar from "./MapFullscreenBar.jsx";
import "./campus-explorer.css";

const CATEGORY_ICONS = { all: LayoutGrid, block: Building2, shop: Utensils, hostel: House, ground: Trees, library: BookOpen, office: Landmark, service: HeartPulse, road: Route };
function PlaceIcon({ type, size = 18 }) {
  const Icon = CATEGORY_ICONS[type] || MapPin;
  return <Icon size={size} aria-hidden="true" />;
}

const CAT = {
  road: { label: "Roads & paths", color: "#9b6427", icon: "🛤️" },
  block: { label: "Blocks", color: "#07579C", icon: "🏢" },
  library: { label: "Library", color: "#2E7CF6", icon: "📚" },
  shop: { label: "Canteens & shops", color: "#E5A00D", icon: "🍴" },
  hostel: { label: "Hostels", color: "#1E9E5A", icon: "🏠" },
  ground: { label: "Grounds", color: "#58A65C", icon: "🌳" },
  office: { label: "Offices", color: "#8A8FA3", icon: "🏛️" },
  service: { label: "Services", color: "#EC6B4F", icon: "🩺" },
};

const FILTERS = [
  { key: "all", label: "All" },
  { key: "block", label: "Blocks" },
  { key: "shop", label: "Canteens & shops" },
  { key: "hostel", label: "Hostels" },
  { key: "library", label: "Library" },
  { key: "ground", label: "Grounds" },
  { key: "office", label: "Offices" },
  { key: "service", label: "Services" },
  { key: "road", label: "Roads & paths" },
];

const BASEMAPS = {
  satellite: {
    label: "Satellite",
    url: "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: 'Imagery &copy; <a href="https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9">Esri</a>, Vantor, Earthstar Geographics, GIS User Community',
  },
  streets: {
    label: "Street map",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
};

const BOUNDS = getCampusConfig().bounds;

const ROUTE_COLOR = { light: "#07579c", dark: "#38bdf8" };
const USER_COLOR = "#1E9E5A";

/* ---------------------------------------------------------------
   Building detail panel
   --------------------------------------------------------------- */

export function BuildingDetail({
  poi, faculty, departments, pois = [], onClose, onNavigate, favorite, onToggleFavorite, onVisit,
}) {
  const depts = departments.filter((d) => findBuilding(d, pois)?._id === poi._id);
  const profs = faculty.filter((f) => findBuilding(f, pois)?._id === poi._id);

  const floors = useMemo(() => {
    const entries = [...depts, ...profs];
    const labels = new Map();
    for (const entry of [poi, ...entries]) if (entry.floor) labels.set(floorKey(entry.floor), entry.floor);
    if (entries.some((entry) => !entry.floor)) labels.set("", "Floor not recorded");
    return [...labels.values()].sort((a, b) => floorKey(a).localeCompare(floorKey(b), undefined, { numeric: true }));
  }, [depts, profs]);

  const [floor, setFloor] = useState(floors[0] || "");
  const floorSignature = floors.join("|");
  useEffect(() => {
    setFloor(floors[0] || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poi._id, floorSignature]);
  useEffect(() => {
    onVisit?.(poi);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poi._id]);

  const sameFloor = (record) => floor === "Floor not recorded" ? !record.floor : floorKey(record.floor) === floorKey(floor);
  const onFloorProfs = profs.filter((f) => f.cabin && sameFloor(f));
  const onFloorDepts = depts.filter(sameFloor);
  const roomsOnFloor = [
    ...onFloorDepts.flatMap((d) => (d.labs || []).filter((lab) => lab?.trim()).map((lab) => ({ name: lab, kind: "lab", dept: d.name }))),
    ...onFloorProfs.map((f) => ({ name: f.cabin, kind: "cabin", who: f })),
  ];

  return (
    <div className="map-detail" role="region" aria-label={`Details for ${poi.name}`}>
      <button className="icon-btn map-detail-close" onClick={onClose} aria-label="Close building details"><X size={16} /></button>
      <div className="map-detail-head">
        <div style={{ position: "absolute", top: 18, right: 56, display: "flex", gap: 6 }}>
          <button
            className={`icon-btn${favorite ? " active-fav" : ""}`}
            onClick={() => onToggleFavorite(poi)}
            title={favorite ? "Remove from favorites" : "Save to favorites"}
          >
            <Star size={16} style={{ color: favorite ? "var(--warning)" : "var(--text-faint)", fill: favorite ? "var(--warning)" : "none" }} />
          </button>
        </div>
        {poi.catalogSource ? <span className="badge badge-info">Source-listed place</span> : poi.type === "shop" ? <span className="badge badge-info">{poi.dataStatus === "verified_listing" ? "Verified listing" : "Demo / unverified listing"}</span> : <StatusBadge status={poi.isOpenNow ? "open" : "closed"} />}
        <h2 style={{ fontSize: 22, margin: "8px 0 4px", paddingRight: 30 }}>{poi.name}</h2>
        <p className="muted">{poi.description || CAT[poi.type]?.label}</p>
        <p className="campus-building-hours">{poi.openHours && <><Clock3 size={13} /> {poi.openHours}</>} {poi.block && poi.block !== poi.name && <><MapPin size={13} /> {poi.block}</>}</p>
        <details className="campus-place-source"><summary><Info size={14} /> Location & listing information</summary>
          <p className="muted">{poi.mappedOsmId ? "Map position from the published OpenStreetMap outline." : !hasCoordinates(poi) ? "Map location is not confirmed for this directory entry." : `Coordinates ${isVerified(poi.coordinateVerification) ? "verified" : "unverified"}.`} Allocation {isVerified(poi.allocation?.verification) ? "verified" : "unverified"}.</p>
          <p className="muted">Legacy label associations are provisional; building IDs take precedence.</p>
        </details>
      </div>
      <div className="map-detail-body">
        {poi.catalogSource && <div><p className="muted">{poi.catalogNote}</p><p>Source: {poi.sourceUrl ? <a href={poi.sourceUrl} target="_blank" rel="noreferrer">{poi.catalogSource}</a> : poi.catalogSource}</p></div>}
        {poi.accessPolicy && (
          <div className="badge badge-restricted" style={{ alignSelf: "flex-start" }}>
            {poi.accessPolicy.note || "Restricted access"}
          </div>
        )}

        {poi.type === "hostel" && (
          <div className="rc-rows">
            <div className="rc-row">🛏️ {poi.totalRooms == null ? "Occupancy details are private" : `${poi.vacantRooms} vacant of ${poi.totalRooms} rooms`}</div>
            <div className="rc-row">🛡️ {poi.warden ? `Warden: ${poi.warden}` : "Warden details are private"}</div>
            {poi.contact && <div className="rc-row">📞 {poi.contact}</div>}
          </div>
        )}

        {(poi.type === "block" || depts.length || profs.length) && (
          <>
            <h4>Recorded floors</h4>
            {!floors.length && <p className="muted">No floor or room information is recorded.</p>}
            <div className="floor-selector">
              {floors.map((f) => (
                <button key={f} className={`floor-btn${f === floor ? " active" : ""}`} onClick={() => setFloor(f)}>
                  {f.replace(" Floor", "")}
                </button>
              ))}
            </div>

            {depts.length > 0 && (
              <>
                <h4>Departments</h4>
                <div className="rc-rows">
                  {depts.map((d) => (
                    <div key={d._id} className="rc-row">
                      <span>🎓</span><span><strong>{d.name}</strong> · {d.hod} · {d.officeHours}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {roomsOnFloor.length > 0 && (
              <>
                <h4>{floor} rooms · list only</h4>
                <p className="muted">Room positions and indoor routes have not been surveyed. This list is not a floor plan.</p>
                <div className="floor-plan">
                  <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 8 }}>
                    {roomsOnFloor.map((r, i) => (
                      <div key={i} className="room-cell" title={r.kind === "lab" ? `${r.name} · ${r.dept}` : `${r.who.name} · ${r.who.designation}`}>
                        <div className="rc-room-no">{r.name}</div>
                        <div className="rc-room-name">{r.kind === "lab" ? "Lab" : "Faculty"}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {profs.length > 0 && (
              <>
                <h4>Faculty in this block</h4>
                <div className="rc-rows">
                  {profs.map((f) => (
                    <div key={f._id} className="rc-row">
                      <span>👨‍🏫</span>
                      <span><strong>{f.name}</strong> · {f.designation} · {f.cabin}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <div style={{ marginTop: "auto", display: "flex", gap: 8, paddingTop: 8, flexWrap: "wrap" }}>
          {hasCoordinates(poi) && (
            <a
              className="btn btn-soft"
              href={`https://www.openstreetmap.org/?mlat=${poi.latitude}&mlon=${poi.longitude}#map=19/${poi.latitude}/${poi.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation size={15} /> OpenStreetMap
            </a>
          )}
          <button className="btn btn-primary" onClick={() => onNavigate(poi)}>
            <Navigation size={15} /> Navigate
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   CampusMap
   --------------------------------------------------------------- */

export default function CampusMap({ mode = "page", onNavigate, height, hideFullscreenBar = false, externalFullscreen }) {
  const { data, loading, error, refresh } = useUniverse(["pois", "faculty", "departments"]);
  const { theme } = useTheme();
  const { isFavorite, toggleFavorite, recordVisit } = useFavorites();
  const pois = data.pois || [];
  const liveMap = useLiveCampusMap();
  const places = useMemo(() => resolveMapPlaces(withCampusCatalog(data.pois || []), liveMap.layout.features.map(featureToPlace)), [data.pois, liveMap.layout]);
  const faculty = data.faculty || [];
  const departments = data.departments || [];

  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [browsePlaces, setBrowsePlaces] = useState(false);
  const [showLayout, setShowLayout] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const selected = places.find((poi) => String(poi._id) === selectedId) || null;
  const [showDetails, setShowDetails] = useState(false);
  const setSelected = useCallback((poi) => {
    setSelectedId(poi ? String(poi._id) : null);
    setShowDetails(false);
  }, []);
  const selectedIndoorPath = selected ? indoorMapPath(selected) : null;
  const chooseBuildingAction = selected && !showDetails &&
    (selectedIndoorPath || ["block", "hostel"].includes(selected.type) || /bhavan/i.test(selected.name));
  const [routeTarget, setRouteTarget] = useState(null);
  useEffect(() => {
    setRouteTarget(previous => {
      if (!previous) return null;
      const mappedId = previous.mappedOsmId || previous.osmId;
      return places.find(place => place._id === previous._id ||
        (mappedId && (place.mappedOsmId || place.osmId) === mappedId)) || null;
    });
  }, [places]);
  const geo = useLiveGeolocation();
  const userLoc = geo.location;
  const [routeStartId, setRouteStartId] = useState("gate");
  const [avoidSteps, setAvoidSteps] = useState(false);
  const [showPathNodes, setShowPathNodes] = useState(false);
  const [routePanelCollapsed, setRoutePanelCollapsed] = useState(false);
  useEffect(() => { setRoutePanelCollapsed(false); }, [routeTarget?._id]);
  const routeGraph = useMemo(() => buildCampusGraph(liveMap.layout), [liveMap.layout]);
  const effectiveStartId = routeStartId === "gps" && !userLoc ? "gate" : routeStartId;
  const routeOrigin = effectiveStartId === "gps" ? userLoc : effectiveStartId === "gate" ? CAMPUS_GATE : places.find(place => String(place._id) === effectiveStartId);
  const walkingRoute = useMemo(() => routeTarget ? findCampusRoute(routeGraph, routeOrigin, routeTarget, { avoidSteps }) : null, [routeGraph, routeOrigin, routeTarget, avoidSteps]);
  const startPlaces = useMemo(() => places.filter(place => hasCoordinates(place) && place.type !== "road").sort((a, b) => a.name.localeCompare(b.name)), [places]);
  const locating = geo.locating;
  const locationRequested = useRef(false);
  const focusLocation = useRef(false);
  const requestLocation = useCallback(() => {
    locationRequested.current = true;
    geo.locate();
  }, [geo.locate]);
  const startFromLocation = useCallback(() => {
    setRouteStartId("gps");
    if (!userLoc) requestLocation();
  }, [userLoc, requestLocation]);
  const [mapError, setMapError] = useState(null);
  const [basemap, setBasemap] = useState("streets");
  const [tileError, setTileError] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedPoi = searchParams.get("poi");
  const requestedRoute = searchParams.get("route");
  const openedRequest = useRef(null);
  const [indoor, setIndoor] = useState(false);
  const [floor, setFloor] = useState("all");

  const shellRef = useRef(null);
  const containerRef = useRef(null);
  const internalFullscreen = useMapFullscreen(containerRef);
  const fullscreen = externalFullscreen || internalFullscreen;
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const routeRef = useRef(null);
  const fittedRouteRef = useRef(null);
  const campusViewBounds = useMemo(() => {
    const buildings = liveMap.layout.features.filter(feature => feature.properties.building && ["Polygon", "MultiPolygon"].includes(feature.geometry.type));
    const bounds = L.geoJSON({ type: "FeatureCollection", features: buildings }).getBounds();
    return bounds.isValid() ? bounds.pad(0.12) : L.latLngBounds([[BOUNDS.minLat, BOUNDS.minLng], [BOUNDS.maxLat, BOUNDS.maxLng]]);
  }, [liveMap.layout]);
  const directory = useMemo(() => roomGroups(pois, departments, faculty), [pois, departments, faculty]);
  const relatedText = useMemo(() => {
    const index = new Map();
    for (const record of [...departments, ...faculty]) {
      const building = findBuilding(record, pois);
      if (!building) continue;
      index.set(building._id, `${index.get(building._id) || ""} ${[record.name, record.code, record.departmentName, record.cabin, ...(record.labs || [])].filter(Boolean).join(" ")}`.toLowerCase());
    }
    return index;
  }, [pois, departments, faculty]);
  useEffect(() => {
    if (mode !== "page" || !navigator.permissions?.query) return;
    let active = true;
    navigator.permissions.query({ name: "geolocation" }).then(permission => {
      if (active && permission.state === "granted" && !locationRequested.current) {
        focusLocation.current = true;
        requestLocation();
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [mode, requestLocation]);


  /* ---------- init ---------- */
  useEffect(() => {
    const el = shellRef.current;
    if (!el || mapRef.current) return;

    const mapBounds = L.latLngBounds(
      [BOUNDS.minLat - 0.01, BOUNDS.minLng - 0.01],
      [BOUNDS.maxLat + 0.01, BOUNDS.maxLng + 0.01]
    );

    const map = L.map(el, {
      center: [CAMPUS_CENTER.latitude, CAMPUS_CENTER.longitude],
      zoom: 18,
      // Leaflet zoom transitions can finish after switching to the indoor page.
      zoomAnimation: false,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      minZoom: 15,
      maxZoom: 19,
      maxBounds: mapBounds,
      maxBoundsViscosity: 0.25,
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;
    if (mode === "page") map.fitBounds(campusViewBounds, { padding: [24, 24], maxZoom: 18 });

    L.control.scale({ imperial: false, position: "bottomright" }).addTo(map);

    map.on("zoomend", () => {
      el.classList.toggle("zoom-far", map.getZoom() < 15.8);
    });

    // Dismiss place details while keeping active walking directions.
    map.on("click", () => {
      setSelected(null);
    });

    const toggleZoomFar = () => el.classList.toggle("zoom-far", map.getZoom() < 15.8);
    toggleZoomFar();

    let ro;
    try {
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(el);
    } catch { /* older browsers */ }
    const resize = () => map.invalidateSize();
    document.addEventListener("fullscreenchange", resize);

    return () => {
      ro?.disconnect();
      document.removeEventListener("fullscreenchange", resize);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = requestedRoute || requestedPoi;
    const request = id && JSON.stringify([requestedRoute, requestedPoi]);
    if (!request) { openedRequest.current = null; return; }
    if (openedRequest.current === request) return;
    const normalizeKey = (value) => String(value || "")
      .toLowerCase()
      .replace(/visvesvaraya|visweshara|visweswaraya|vishweshwara|vishveshwaraya/g, "visveswaraya")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const targetKey = normalizeKey(id);
    const place =
      places.find(poi => String(poi._id) === id || (poi.mappedOsmId && `osm:${poi.mappedOsmId}` === id)) ||
      (targetKey
        ? places.find(poi => normalizeKey(poi.name) === targetKey || (poi.block && normalizeKey(poi.block) === targetKey)) ||
          places.find(poi => normalizeKey(poi.name).includes(targetKey) || targetKey.includes(normalizeKey(poi.name)) && normalizeKey(poi.name).length >= 4)
        : null);
    if (!place) return;
    openedRequest.current = request;
    if (requestedRoute) {
      setSelected(null);
      setRouteTarget(place);
      startFromLocation();
    } else {
      setRouteTarget(null);
      setSelected(place);
      if (hasCoordinates(place)) mapRef.current?.flyTo([place.latitude, place.longitude], 19);
    }
  }, [requestedPoi, requestedRoute, places, setSelected, startFromLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setTileError(false);
    const source = BASEMAPS[basemap];
    const tiles = L.tileLayer(source.url, {
      maxZoom: 19,
      attribution: source.attribution,
      referrerPolicy: "strict-origin-when-cross-origin",
    });
    tiles.on("tileerror", () => setTileError(true));
    tiles.addTo(map);
    tileLayerRef.current = tiles;
    return () => {
      tiles.remove();
      tiles.off();
      tileLayerRef.current = null;
    };
  }, [basemap]);

  const selectMappedPlace = useCallback((place) => {
    const resolved = (place.osmId && places.find(candidate => candidate.mappedOsmId === place.osmId)) || place;
    setSelected(resolved);
    setRouteTarget(null);
    setBrowsePlaces(false);
    setQ("");
    setMapError(null);
  }, [setSelected, places]);
  useCampusLayout(mapRef, { layout: liveMap.layout, visible: showLayout, labels: showLabels, filter, selectedId: selected?.mappedOsmId ? `osm:${selected.mappedOsmId}` : selectedId, onSelect: selectMappedPlace });

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !showLayout) return;
    const layer = L.layerGroup().addTo(map);
    places.filter(place => !place.osmId && !place.mappedOsmId && hasCoordinates(place) && (filter === "all" || place.type === filter)).forEach(place => {
      const dot = L.circleMarker([place.latitude, place.longitude], { radius: 8, color: "#fff", weight: 2, fillColor: MAP_COLORS[place.type] || MAP_COLORS.service, fillOpacity: 1, bubblingMouseEvents: false, className: "directory-map-point" });
      const label = document.createElement("span");
      label.textContent = place.name;
      dot.bindTooltip(label, { className: "osm-place-label" });
      dot.on("click", () => selectMappedPlace(place));
      dot.addTo(layer);
      const element = dot.getElement();
      element?.setAttribute("role", "button");
      element?.setAttribute("tabindex", "0");
      element?.setAttribute("aria-label", `Show ${place.name}`);
      if (element) L.DomEvent.on(element, "keydown", event => {
        if (event.key === "Enter" || event.key === " ") { L.DomEvent.stop(event); selectMappedPlace(place); }
      });
    });
    return () => layer.remove();
  }, [places, showLayout, filter, selectMappedPlace]);

  const fitWalkingRoute = useCallback(() => {
    const map = mapRef.current;
    if (!map || walkingRoute?.status !== "ready" || !walkingRoute.coordinates.length) return;
    const reservePanel = !routePanelCollapsed && map.getSize().x >= 650;
    map.fitBounds(L.latLngBounds(walkingRoute.coordinates).pad(0.12), { animate: true, maxZoom: 18.5,
      paddingTopLeft: [25, 100], paddingBottomRight: [reservePanel ? 385 : 30, 70] });
  }, [walkingRoute, routePanelCollapsed]);

  /* ---------- user location + computed walking route ---------- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (routeRef.current) {
      map.removeLayer(routeRef.current);
      routeRef.current = null;
    }
    const dark = theme === "dark";
    const routeColor = ROUTE_COLOR[dark ? "dark" : "light"];

    if (!userLoc && !routeTarget) return;
    const layer = L.layerGroup();

    // A browser-provided location stays local to the map.
    if (hasCoordinates(userLoc)) {
      if (userLoc.accuracy) {
        L.circle([userLoc.latitude, userLoc.longitude], {
          radius: userLoc.accuracy,
          color: USER_COLOR, weight: 1.2, opacity: 0.55,
          fillColor: USER_COLOR, fillOpacity: 0.08,
        }).addTo(layer);
      }
      L.circleMarker([userLoc.latitude, userLoc.longitude], {
        radius: 6, color: "#fff", weight: 2, className: "campus-user-location",
        fillColor: USER_COLOR, fillOpacity: 1,
      }).addTo(layer);
    }

    // Only graph edges are drawn. Never connect GPS/building centres through walls.
    if (walkingRoute?.status === "ready") {
      const coordinates = walkingRoute.coordinates;
      if (coordinates.length > 1) {
        L.polyline(coordinates, { color: "#fff", weight: 10, opacity: 0.9, interactive: false, className: "campus-route-casing" }).addTo(layer);
        L.polyline(coordinates, { color: routeColor, weight: 6, opacity: 1, interactive: false, lineCap: "round", lineJoin: "round", className: "campus-route-line" }).addTo(layer);
        L.polyline(coordinates, { color: "#fff", weight: 2, opacity: 0.85, dashArray: "2 16", interactive: false, className: "campus-route-flow" }).addTo(layer);
      }
      [coordinates[0], coordinates.at(-1)].forEach((point, index) => {
        if (!point) return;
        const dot = L.circleMarker(point, { radius: 7, color: "#fff", weight: 3, fillColor: routeColor, fillOpacity: 1, interactive: false, className: "campus-route-endpoint" }).addTo(layer);
        const label = document.createElement("span"); label.textContent = index ? "B" : "A";
        dot.bindTooltip(label, { permanent: true, direction: "top", offset: [0, -7], className: "campus-route-letter" });
      });
    }

    layer.addTo(map);
    routeRef.current = layer;

    return () => { layer.remove(); if (routeRef.current === layer) routeRef.current = null; };
  }, [routeTarget, walkingRoute, userLoc, theme]);

  useEffect(() => {
    const key = routeTarget && `${routeTarget._id}:${effectiveStartId}:${avoidSteps}:${routePanelCollapsed}`;
    if (walkingRoute?.status !== "ready") { fittedRouteRef.current = null; return; }
    // GPS reroutes update the path without repeatedly moving the user's camera.
    if (key !== fittedRouteRef.current) { fitWalkingRoute(); fittedRouteRef.current = key; }
  }, [walkingRoute, routeTarget, effectiveStartId, avoidSteps, routePanelCollapsed, fitWalkingRoute]);

  useEffect(() => {
    if (!focusLocation.current || !userLoc) return;
    focusLocation.current = false;
    if (!routeTarget && userLoc.latitude >= BOUNDS.minLat && userLoc.latitude <= BOUNDS.maxLat &&
      userLoc.longitude >= BOUNDS.minLng && userLoc.longitude <= BOUNDS.maxLng) {
      mapRef.current?.panTo([userLoc.latitude, userLoc.longitude]);
    }
  }, [userLoc, routeTarget]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !showPathNodes || !routeTarget) return;
    const layer = L.layerGroup().addTo(map);
    for (const edge of routeGraph.edges) {
      const points = [edge.a, edge.b].map(id => { const p = routeGraph.unproject(routeGraph.nodes.get(id)); return [p.latitude, p.longitude]; });
      L.polyline(points, { color: "#9970bb", weight: 1.5, opacity: 0.6, interactive: false, className: "campus-network-edge" }).addTo(layer);
    }
    for (const point of routeGraph.nodes.values()) {
      const p = routeGraph.unproject(point);
      L.circleMarker([p.latitude, p.longitude], { radius: 3, color: "#8050a5", weight: 1, fillColor: "#fff", fillOpacity: 1, interactive: false, className: "campus-network-node" }).addTo(layer);
    }
    return () => layer.remove();
  }, [routeGraph, routeTarget, showPathNodes]);

  /* ---------- close panels with Escape ---------- */
  useEffect(() => {
    function onKey(e) {
      if (e.key !== "Escape") return;
      setSelected(null);
      setRouteTarget((r) => r && null);
      setIndoor(false);
      setQ("");
      setBrowsePlaces(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- panel / container resize handling ---------- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => map.invalidateSize(), 250);
    return () => clearTimeout(t);
  }, [selected, routeTarget, fullscreen.isFullscreen]);

  /* ---------- controls ---------- */
  const zoomBy = useCallback((dir) => mapRef.current?.zoomIn(dir), []);

  const resetView = () => {
    const map = mapRef.current;
    if (!map) return;
    setSelected(null);
    setRouteTarget(null);
    setMapError(null);
    map.fitBounds(campusViewBounds, { padding: [24, 24], maxZoom: 18, animate: true });
  };

  const startNavigation = place => {
    if (mode !== "page" && onNavigate) return onNavigate(place);
    setSelected(null);
    setRouteTarget(place);
    startFromLocation();
  };

  const setMyLocation = () => {
    setRouteStartId("gps");
    focusLocation.current = true;
    requestLocation();
  };

  const searchMatches = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq && filter === "all" && !browsePlaces) return [];
    return rankMapMatches(places
      .filter((p) => filter === "all" || p.type === filter)
      .filter((p) =>
        !qq || (p.name || "").toLowerCase().includes(qq) ||
        (p.block || "").toLowerCase().includes(qq) ||
        (p.description || "").toLowerCase().includes(qq) ||
        (relatedText.get(p._id) || "").includes(qq) ||
        (CAT[p.type]?.label || "").toLowerCase().includes(qq)
      ), qq);
  }, [q, places, relatedText, filter, browsePlaces]);

  const pickSearch = (poi) => {
    setBrowsePlaces(false);
    setMapError(null);
    if (poi.osmId || poi.mappedOsmId) setShowLayout(true);
    setQ("");
    setFilter("all");
    setSelected(poi);
    setRouteTarget(null);
    if (hasCoordinates(poi)) mapRef.current?.flyTo([poi.latitude, poi.longitude], 19);
    else setMapError("This directory entry has no confirmed map location. Its recorded details are shown below.");
  };

  const counts = useMemo(() => {
    const c = { all: places.length };
    Object.keys(CAT).forEach((k) => (c[k] = places.filter((p) => p.type === k).length));
    return c;
  }, [places]);

  const floorsAvailable = useMemo(() => {
    return [...new Set([...departments, ...faculty].map((record) => record.floor).filter(Boolean))].sort((a, b) => floorKey(a).localeCompare(floorKey(b), undefined, { numeric: true }));
  }, [departments, faculty]);

  const mapHeight = height || (mode === "dashboard" ? 340 : undefined);
  const plottedCount = places.filter(hasCoordinates).length;
  const unlocatedCount = places.length - plottedCount;
  const pageMode = mode === "page";
  const resultsOpen = q.trim() || filter !== "all" || browsePlaces;
  const featuredPlaces = places.filter(place => hasCoordinates(place) && /^(cotton bhavan|bill\s?gates bhavan|pencil canteen|ball canteen)$/i.test(place.name)).slice(0, 4);

  const notices = <div className="map-notices">
    <div className={`campus-map-sync ${liveMap.status === "updated" ? "is-connected" : "is-saved"}`} aria-label="Map update status">
      <div><p role="status"><i className="map-connection-dot" />{liveMap.loading ? "Checking for map updates…" : liveMap.status === "updated" ? "Connected to map updates" : "Using saved map"}</p>
      <small>Downloaded {new Date(liveMap.layout.importedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</small></div>
      <button className="btn btn-soft" onClick={liveMap.refresh} disabled={liveMap.loading} aria-label="Refresh places" title="Refresh places"><RefreshCw size={14} className={liveMap.loading ? "spinning" : ""} /></button>
      {liveMap.error && <p className="campus-map-sync-error">{liveMap.error}</p>}
    </div>
    <DataStatus loading={loading} error={error} retry={refresh} />
    {geo.error && <p role="alert">{geo.error}</p>}
    {geo.tracking && <div><p>Live location is on. Your position updates as you move.</p><button className="btn btn-soft" onClick={() => { geo.stop(); focusLocation.current = false; setRouteStartId(id => id === "gps" ? "gate" : id); }}>Stop live location</button></div>}
    {locating && <p role="status">Detecting your location…</p>}
    {userLoc && <p role="status">GPS accuracy: {userLoc.accuracy == null ? "unknown" : `±${Math.round(userLoc.accuracy)} m`}. Outdoor estimate.</p>}
    {tileError && <div role="alert">{BASEMAPS[basemap].label} tiles could not load. <button className="btn btn-soft" onClick={() => { setTileError(false); tileLayerRef.current?.redraw(); }}>Retry map</button></div>}
    {mapError && <div role="alert">{mapError}</div>}
  </div>;

  return (
    <div ref={containerRef} className={`map-shell${pageMode ? " map-with-fullscreen campus-explorer" : ""}${fullscreen.expanded ? " map-expanded" : ""}`} role={fullscreen.expanded ? "dialog" : undefined} aria-modal={fullscreen.expanded || undefined} aria-label={fullscreen.expanded ? "Campus map" : undefined} style={mapHeight ? { height: mapHeight } : undefined}>
      {pageMode && !hideFullscreenBar && <MapFullscreenBar title={<span className="campus-map-brand"><span className="campus-brand-icon"><Compass size={23} /></span><span>Campus explorer<small>ADITYA UNIVERSITY · SURAMPALEM</small></span></span>} fullscreen={fullscreen} />}
      <div className={pageMode ? "campus-explorer-body" : "campus-map-preview"}>
        {pageMode && <aside className="campus-map-sidebar" aria-label="Find campus places">
          <div className="campus-map-sidebar-head">
            <h2>Explore</h2>
            <div className="map-search-wrap">
              <div className="search-box">
                <span className="search-icon"><Search size={16} /></span>
                <input value={q} onChange={e => setQ(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter" && searchMatches[0]) pickSearch(searchMatches[0]);
                    if (e.key === "ArrowDown") { e.preventDefault(); containerRef.current?.querySelector(".map-search-result")?.focus(); }
                  }} placeholder="Search buildings, food, rooms…" aria-label="Search on map" />
                {q && <button className="map-search-clear" aria-label="Clear map search" onClick={() => setQ("")}><X size={14} /></button>}
              </div>
            </div>
          </div>
          <div className="map-filters" aria-label="Place categories">
            {FILTERS.map(f => <button key={f.key} className={`map-filter${filter === f.key ? " active" : ""}`} aria-pressed={filter === f.key} onClick={() => { setFilter(f.key); setBrowsePlaces(true); }}>
              <PlaceIcon type={f.key} size={15} /><span>{f.label}</span><span className="filter-count">{counts[f.key]}</span>
            </button>)}
          </div>
          <div className="campus-directory-actions">
            <button className={`map-filter${browsePlaces ? " active" : ""}`} aria-pressed={browsePlaces} onClick={() => { setBrowsePlaces(v => !v); setQ(""); setFilter("all"); }}><LayoutGrid size={14} />Browse places</button>
            <button className={`map-filter${indoor ? " active" : ""}`} aria-pressed={indoor} onClick={() => { setIndoor(v => !v); setSelected(null); setRouteTarget(null); }}><DoorOpen size={14} />Rooms</button>
          </div>
          {resultsOpen && <div className="campus-results-area">
            <div className="campus-result-count" role="status">{searchMatches.length} {searchMatches.length === 1 ? "result" : "results"}</div>
            <div className="map-search-results" aria-label="Campus search results">
              {searchMatches.map((place, index) => <button key={place._id} className="map-search-result" onClick={() => pickSearch(place)} onKeyDown={e => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const items = containerRef.current.querySelectorAll(".map-search-result");
                  items[(index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
                }
              }}>
                <span className="msr-ic" style={{ "--place-color": MAP_COLORS[place.type] || MAP_COLORS.service }}><PlaceIcon type={place.type} /></span>
                <span><strong>{place.name}</strong><small>{CAT[place.type]?.label} · {hasCoordinates(place) ? "On map" : "Location unconfirmed"}{place.mappedOsmId ? " · Campus details" : place.osmId ? " · OpenStreetMap" : ""}</small></span>
                <ArrowUpRight size={16} className="campus-result-arrow" aria-hidden="true" />
              </button>)}
              {!searchMatches.length && <p className="campus-search-empty">No places matched your search.</p>}
            </div>
          </div>}
          {indoor && <div className="map-floors"><span className="micro">Floor</span>
            <button className={`floor-chip${floor === "all" ? " active" : ""}`} onClick={() => setFloor("all")}>All</button>
            {floorsAvailable.map(value => <button key={value} className={`floor-chip${floor === value ? " active" : ""}`} onClick={() => setFloor(value)}>{value}</button>)}
          </div>}
          {notices}
          <div className="campus-sidebar-foot">{unlocatedCount > 0 ? `${unlocatedCount} directory entries still need confirmed locations.` : "All listed places have map positions."}</div>
        </aside>}
        <div className={`campus-map-stage basemap-${basemap}`}>
          {pageMode && <div className="campus-map-topbar">
            <div className="seg-ctrl" role="group" aria-label="Map imagery">{Object.entries(BASEMAPS).reverse().map(([key, source]) => <button key={key} className={`seg-tab${basemap === key ? " active" : ""}`} aria-pressed={basemap === key} onClick={() => setBasemap(key)}>{key === "satellite" ? <Satellite size={14} /> : <MapIcon size={14} />}{source.label}</button>)}</div>
            <div className="campus-layer-controls">
              <button className={`map-filter${showLayout ? " active" : ""}`} aria-pressed={showLayout} onClick={() => setShowLayout(v => !v)}><Layers size={14} />Mapped layout</button>
              <button className={`map-filter${showLabels ? " active" : ""}`} aria-pressed={showLabels} disabled={!showLayout} onClick={() => setShowLabels(v => !v)}><Tag size={14} />Labels</button>
            </div>
          </div>}
          <div ref={shellRef} className="leaflet-shell" />
          {!pageMode && notices}
          {pageMode && <>
            <div className="campus-compass" aria-label="North is up"><span>N</span><Navigation size={22} fill="currentColor" /></div>
            <div className="map-controls">
              <button className="icon-btn" onClick={() => zoomBy(1)} title="Zoom in" aria-label="Zoom in"><Plus size={17} /></button>
              <button className="icon-btn" onClick={() => zoomBy(-1)} title="Zoom out" aria-label="Zoom out"><Minus size={17} /></button>
              <button className="icon-btn" onClick={resetView} title="Show whole campus" aria-label="Show whole campus"><Navigation size={17} /></button>
              <button className={`icon-btn${locating ? " locating" : ""}`} onClick={setMyLocation} title="My location" aria-label="My location" disabled={locating}>{locating ? <Loader2 size={17} className="spinning" /> : <Target size={17} />}</button>
            </div>
            {!routeTarget && <details className="campus-map-key"><summary><Layers size={14} />Map key</summary><div>
              {[["block", "Buildings"], ["hostel", "Hostels"], ["shop", "Food"], ["ground", "Green spaces"]].map(([key, label]) => <span key={key}><i style={{ background: MAP_COLORS[key] }} />{label}</span>)}
              <span><i className="key-road" />Road</span><span><i className="key-path" />Footpath</span>
              <small>Select any outline for details. Names come from the published map.</small>
            </div></details>}
          </>}
      {chooseBuildingAction && <div className="map-detail building-action-panel" role="region" aria-label={`Options for ${selected.name}`}>
        <button className="icon-btn map-detail-close" onClick={() => setSelected(null)} aria-label="Close building options"><X size={16} /></button>
        <div className="map-detail-head">
          <div className="building-action-icon"><PlaceIcon type={selected.type} size={23} /></div>
          <h2>{selected.name}</h2>
        </div>
        <div className="building-action-buttons">
          <button className="btn btn-primary" onClick={() => startNavigation(selected)}><Navigation size={17} /> Navigate</button>
          <button className="btn btn-soft" onClick={() => selectedIndoorPath ? navigate(selectedIndoorPath) : setShowDetails(true)}><Layers size={17} /> Show detailed view</button>
        </div>
      </div>}
      {selected?.osmId && !chooseBuildingAction && <MappedPlaceDetail place={selected} layout={liveMap.layout} onClose={() => setSelected(null)} onNavigate={startNavigation} />}
      {selected && !selected.osmId && !chooseBuildingAction && (
        <BuildingDetail
          poi={selected}
          faculty={faculty}
          departments={departments}
          pois={pois}
          favorite={isFavorite(selected._id)}
          onToggleFavorite={toggleFavorite}
          onVisit={recordVisit}
          onClose={() => setSelected(null)}
          onNavigate={startNavigation}
        />
      )}

      {indoor && !selected && !routeTarget && <div className="map-detail" role="region" aria-label="Recorded rooms">
        <button className="icon-btn map-detail-close" aria-label="Close room directory" onClick={() => setIndoor(false)}><X size={16} /></button>
        <div className="map-detail-head"><h2>Recorded rooms</h2><p className="muted">Directory only. Indoor coordinates and routes are not verified.</p></div>
        <div className="map-detail-body">{directory.map(({ building, records }) => <section key={building._id}>
          <button className="btn btn-soft" onClick={() => setSelected(building)}>{building.name}</button>
          <ul>{records.filter((record) => floor === "all" || floorKey(record.floor) === floorKey(floor)).map((record, index) => <li key={index}>{record.name} · {record.floor || "Floor unknown"} · {record.context}</li>)}</ul>
        </section>)}{!directory.length && <p>No linked floor/room records are available.</p>}</div>
      </div>}

      {routeTarget && routePanelCollapsed && <div className="campus-route-mini">
        <button onClick={() => setRoutePanelCollapsed(false)} aria-label="Show directions"><Footprints size={20} /><span><strong>{walkingRoute?.status === "ready" ? `${walkingRoute.distanceMeters} m · ~${walkingRoute.durationMinutes} min` : "Walking directions"}</strong><small>To {routeTarget.name}</small></span></button>
        <button className="icon-btn" onClick={() => setRouteTarget(null)} aria-label="End navigation"><X size={16} /></button>
      </div>}
      {routeTarget && !routePanelCollapsed && (
        <DirectionsPanel
          target={routeTarget}
          origin={userLoc}
          onClose={() => setRouteTarget(null)}
          route={walkingRoute}
          routeOrigin={routeOrigin}
          startId={routeStartId}
          startPlaces={startPlaces}
          onStartChange={id => { if (id === "gps") startFromLocation(); else setRouteStartId(id); }}
          usingGateFallback={routeStartId === "gps" && effectiveStartId === "gate"}
          avoidSteps={avoidSteps}
          onAvoidStepsChange={setAvoidSteps}
          showNodes={showPathNodes}
          onToggleNodes={setShowPathNodes}
          onFitRoute={fitWalkingRoute}
          onRequestLocation={setMyLocation}
          locating={locating}
          locationError={geo.error}
          onMinimize={() => setRoutePanelCollapsed(true)}
        />
      )}
        </div>
      </div>
    </div>
  );
}
