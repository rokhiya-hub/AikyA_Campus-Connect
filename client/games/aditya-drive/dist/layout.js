import { exploreMap } from './explore-campus.js';

// Project longitude and latitude into local metres, with north at the top.
const points = feature => feature.geometry.coordinates.flat(
  { Point: 0, LineString: 0, Polygon: 1, MultiPolygon: 2 }[feature.geometry.type]);
const coordinates = exploreMap.features.flatMap(feature => feature.geometry.type === 'Point'
  ? [feature.geometry.coordinates] : points(feature));
const west = Math.min(...coordinates.map(([lng]) => lng));
const north = Math.max(...coordinates.map(([, lat]) => lat));
const eastScale = 111195 * Math.cos(north * Math.PI / 180);
const padding = 28;
const project = ([lng, lat]) => [padding + (lng - west) * eastScale, padding + (north - lat) * 111195];
const projected = coordinates.map(project);
const width = Math.ceil(Math.max(...projected.map(([x]) => x)) + padding);
const depth = Math.ceil(Math.max(...projected.map(([, z]) => z)) + padding);
export const MAP = { w: width, h: depth, bottom: depth };

const sourceRoads = exploreMap.features.filter(({ geometry, properties }) =>
  geometry.type === 'LineString' && properties.highway);
const pedestrian = feature => ['path', 'footway', 'steps', 'pedestrian'].includes(feature.properties.highway);
const line = feature => feature.geometry.coordinates.map(project).filter((point, index, list) =>
  !index || Math.hypot(point[0] - list[index - 1][0], point[1] - list[index - 1][1]) > 0.05);
export const routes = sourceRoads.filter(feature => !pedestrian(feature)).map(feature => [7, ...line(feature)]);
export const paths = sourceRoads.filter(pedestrian).map(line);
const rings = ({ geometry }) => (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
  .map(polygon => polygon.map(ring => ring.slice(0, -1).map(project)));
const areas = exploreMap.features.filter(({ geometry }) => ['Polygon', 'MultiPolygon'].includes(geometry.type));
const midpoint = vertices => {
  const xs = vertices.map(([x]) => x), zs = vertices.map(([,z]) => z);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
};

// Sample each footprint as narrow collision strips so angled walls and courtyard
// openings do not turn into one large, impassable bounding rectangle.
function collisionStrips(polygon) {
  const zs = polygon.flat().map(([, z]) => z);
  const top = Math.min(...zs), bottom = Math.max(...zs);
  const count = Math.ceil((bottom - top) / 3), depth = (bottom - top) / count;
  const strips = [];
  for (let index = 0; index < count; index++) {
    const z = top + depth * (index + .5);
    const intersections = [];
    for (const ring of polygon) ring.forEach(([x, a], i) => {
      const [nextX, b] = ring[(i + 1) % ring.length];
      if ((a > z) !== (b > z)) intersections.push(x + (nextX - x) * (z - a) / (b - a));
    });
    intersections.sort((a, b) => a - b);
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      const l = intersections[i], r = intersections[i + 1];
      if (r > l) strips.push({ x: (l + r) / 2, z, w: r - l, d: depth });
    }
  }
  return strips;
}

const displayNames = { 'way/1592662568': 'Pencil Canteen', 'way/1592623666': 'Laundry', 'way/1324023950': 'Ramanujan Bhavan', 'way/1434234667': 'James Watt Bhavan' };
export const blocks = areas.filter(feature => feature.properties.building).map(feature => {
  const { id, properties } = feature;
  const recorded = exploreMap.buildings[id];
  const polygons = rings(feature);
  return {
    id, name: recorded?.name || displayNames[id] || properties.name,
    hostel: recorded?.hostel ?? ['hotel','dormitory'].includes(properties.building),
    floors: recorded?.floors ?? (Number(properties['building:levels']) || (properties.building === 'shed' ? 1 : 3)),
    polygons, anchor: midpoint(polygons.flatMap(([outer]) => outer)), colliders: polygons.flatMap(collisionStrips),
  };
});
export const plots = areas.flatMap(feature => {
  const { properties } = feature;
  const kind = properties.leisure === 'pitch' ? 'sport' : properties.leisure === 'park' ? 'garden'
    : /buses ground/i.test(properties.name || '') ? 'parking' : null;
  return kind ? rings(feature).map(polygon => ({ polygon, kind, name: properties.name })) : [];
});

const roadSamples = routes.flatMap(([, ...route]) => route.slice(1).flatMap(([x, z], i) => {
  const [a, b] = route[i];
  const steps = Math.ceil(Math.hypot(x - a, z - b) / 4);
  const heading = Math.atan2(a - x, b - z);
  return Array.from({ length: steps + 1 }, (_, j) => [a + (x - a) * j / steps, b + (z - b) * j / steps, heading]);
})).filter(([x, z]) => !blocks.some(block => block.colliders.some(box =>
  Math.abs(x - box.x) < box.w / 2 + 4 && Math.abs(z - box.z) < box.d / 2 + 4)));
function stop(name, group, [ax, az], estimated = false) {
  const [x, z, bearing] = roadSamples.reduce((best, point) =>
    Math.hypot(point[0] - ax, point[1] - az) < Math.hypot(best[0] - ax, best[1] - az) ? point : best);
  return [name, group, ax, az, x, z, bearing, name, estimated];
}
const [entryX, entryZ] = roadSamples.reduce((south, point) => point[1] > south[1] ? point : south);
const entry = stop('Southern Approach', 'Landmarks', [entryX, entryZ], true);
const mappedBuildingNames = new Set(blocks.filter(block => block.name).map(block => block.name));
export const poi = [
  entry,
  ...blocks.filter(block => block.name).map(block => stop(block.name, block.hostel ? 'Hostels' :
    /canteen|laundry/i.test(block.name) ? 'Campus life' : 'Academic', block.anchor)),
  ...plots.filter(plot => plot.name).map(plot => stop(plot.name,
    plot.kind === 'parking' ? 'Campus life' : plot.kind === 'sport' ? 'Sports' : 'Landmarks', midpoint(plot.polygon[0]))),
  ...exploreMap.features.filter(feature => feature.geometry.type === 'Point' && feature.properties.name &&
    !mappedBuildingNames.has(exploreMap.buildings[feature.id]?.name || feature.properties.name)).map(feature =>
    stop(feature.properties.name, /ground/i.test(feature.properties.name) ? 'Sports' :
      feature.properties.amenity === 'food_court' ? 'Campus life' : 'Landmarks', project(feature.geometry.coordinates))),
];
const home = poi.find(([name]) => name === 'Bill Gates Bhavan');
export const HOME = { x: home[4], z: home[5], bearing: home[6] };
export const RUN = ['Cotton Bhavan', 'KL Rao Bhavan', 'Bill Gates Bhavan', 'CV Raman Bhavan', 'F Block', 'H Block'];
