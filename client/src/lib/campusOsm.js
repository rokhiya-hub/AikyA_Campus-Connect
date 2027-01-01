import layout from "../data/campus-osm.json";
import catalog from "../data/campus-directory.json";
import { indoorBuildings } from "../data/indoorBuildings.js";
import { hasCoordinates, isVerified } from "./campusInfo.js";

// Draw broad land areas first so they cannot obscure clickable buildings.
const drawingOrder = feature => feature.geometry.type === "Point" ? 3 : feature.properties.building ? 2 : feature.properties.highway ? 1 : 0;
export function prepareCampusLayout(value) {
  if (value?.type !== "FeatureCollection" || !Array.isArray(value.features) || !value.features.length || value.features.length > 25000 || !Number.isFinite(Date.parse(value.importedAt))) throw new Error("Invalid map layout");
  const ids = new Set();
  const point = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  const line = p => Array.isArray(p) && p.length >= 2 && p.every(point);
  const ring = p => line(p) && p.length >= 4 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1];
  const polygon = p => Array.isArray(p) && p.length > 0 && p.every(ring);
  for (const feature of value.features) {
    const geometry = feature?.geometry;
    const valid = geometry && ({ Point: point, LineString: line, Polygon: polygon,
      MultiPolygon: p => Array.isArray(p) && p.length > 0 && p.every(polygon) })[geometry.type]?.(geometry.coordinates);
    if (!valid || !/^(node|way|relation)\/\d+$/.test(feature.id) || ids.has(feature.id) || !feature.properties || Object.values(feature.properties).some(v => typeof v !== "string")) throw new Error("Invalid map feature");
    ids.add(feature.id);
  }
  return { ...value, features: [...value.features].sort((a, b) => drawingOrder(a) - drawingOrder(b)) };
}
export const campusLayout = prepareCampusLayout(layout);
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const MAP_COLORS = { block: "#287d84", library: "#577fc1", shop: "#c88a37", hostel: "#8b73b3", ground: "#58956c", office: "#677d8d", service: "#c06d7d", road: "#82938e" };

export function mappedCategory(tags) {
  if (tags.highway) return "road";
  if (tags.shop || ["cafe", "restaurant", "fast_food", "food_court", "canteen"].includes(tags.amenity) || /canteen/i.test(tags.name || "")) return "shop";
  if (tags.amenity === "library") return "library";
  if (["dormitory", "hostel", "hotel"].includes(tags.building) || tags.tourism === "hostel") return "hostel";
  if (tags.leisure || /ground|park/i.test(tags.name || "")) return "ground";
  if (tags.building || ["college", "university"].includes(tags.amenity)) return "block";
  return "service";
}

export function featureToPlace(feature) {
  const tags = feature.properties;
  const points = feature.geometry.type === "Point" ? [feature.geometry.coordinates]
    : feature.geometry.type === "LineString" ? feature.geometry.coordinates
      : feature.geometry.type === "Polygon" ? feature.geometry.coordinates[0]
        : feature.geometry.coordinates.flatMap(polygon => polygon[0]);
  const lngs = points.map(p => p[0]), lats = points.map(p => p[1]);
  const indoor = indoorBuildings.find(building => building.mapPlaceIds.includes(feature.id));
  const type = indoor?.type || mappedCategory(tags);
  return {
    _id: `osm:${feature.id}`, osmId: feature.id, type,
    name: tags.name || tags["name:en"] || indoor?.name || (type === "road" ? `Unnamed ${tags.highway === "path" || tags.highway === "footway" ? "path" : "road"}` : tags.building ? "Unnamed building" : "Unnamed mapped place"),
    description: [indoor?.name, indoor?.type === "hostel" ? `Hostel ${indoor.name} · ${indoor.name} hostel` : "", tags["alt_name"], tags["name:en"], tags.highway, tags.amenity, tags.leisure, tags.sport].filter(Boolean).join(" · "),
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2,
    osmTags: tags,
  };
}

export const mappedPlaces = layout.features.map(featureToPlace);
export const mappedPlaceIndex = new Map(mappedPlaces.map(place => [place.osmId, place]));

const placeNameKey = name => String(name || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function withCampusCatalog(directory) {
  const names = new Set(directory.map(place => placeNameKey(place.name)));
  return [...directory, ...catalog.filter(place => !names.has(placeNameKey(place.name)))];
}

// Match unique exact names, including the known indoor buildings whose OSM
// names differ from their campus directory names.
export function resolveMapPlaces(directory, mapped = mappedPlaces) {
  const byName = new Map(), directoryCounts = new Map();
  const aliases = new Map(), indoorNames = new Map();
  for (const building of indoorBuildings) {
    for (const place of mapped.filter(place => building.mapPlaceIds.includes(place.osmId))) {
      indoorNames.set(place.osmId, building.name);
      const sourceName = place.osmTags.name || place.osmTags["name:en"];
      if (sourceName) aliases.set(placeNameKey(sourceName), placeNameKey(building.name));
    }
  }
  const matchingKey = name => {
    const key = placeNameKey(name);
    return aliases.get(key) || key;
  };
  for (const place of mapped) {
    const name = indoorNames.get(place.osmId) || place.osmTags.name || place.osmTags["name:en"];
    if (!name) continue;
    const key = matchingKey(name);
    byName.set(key, [...(byName.get(key) || []), place]);
  }
  for (const place of directory) {
    const key = matchingKey(place.name);
    directoryCounts.set(key, (directoryCounts.get(key) || 0) + 1);
  }
  const used = new Set();
  const resolved = directory.map(place => {
    const key = matchingKey(place.name);
    const candidates = byName.get(key) || [];
    if (candidates.length === 1 && directoryCounts.get(key) === 1) {
      const match = candidates[0];
      used.add(match.osmId);
      return { ...place, ...(match.type === "hostel" ? { type: "hostel" } : {}), latitude: match.latitude, longitude: match.longitude,
        mappedOsmId: match.osmId, mapLocationSource: "OpenStreetMap",
        coordinateVerification: { status: "unverified", source: "OpenStreetMap" } };
    }
    if (hasCoordinates(place) && isVerified(place.coordinateVerification)) return place;
    // Keep directory facts searchable without positioning them at prototype coordinates.
    return { ...place, latitude: null, longitude: null, mapLocationSource: "unconfirmed" };
  });
  return [...resolved, ...mapped.filter(place => !used.has(place.osmId))];
}

export function rankMapMatches(places, query) {
  const key = placeNameKey(query);
  if (!key) return places;
  const score = place => {
    const name = placeNameKey(place.name);
    const nameScore = name === key ? 0 : name.startsWith(key) ? 2 : name.includes(key) ? 4 : 6;
    return nameScore + (hasCoordinates(place) ? 0 : 1);
  };
  return [...places].sort((a, b) => score(a) - score(b));
}
