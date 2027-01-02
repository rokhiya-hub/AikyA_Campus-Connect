// Schematic coordinates on a 1000 × 440 floor plan. Each room has a doorway
// and, where necessary, a waypoint leading to the shared front corridor.
const room = (id, name, type, x, width, options = {}) => ({
  id, name, type, x, y: 30, width, height: 290,
  door: [x + width / 2, 320], ...options,
});

const centralRooms = [
  room("stairs", "Staircase", "stairs", 430, 78),
  room("lift", "Lift", "lift", 508, 62),
];

const restrooms = [
  room("girls", "Girls restroom", "restroom", 20, 100),
  room("boys", "Boys restroom", "restroom", 120, 115),
];

const floor = (level, description, rooms) => ({
  level, label: level === 0 ? "G" : `L${level}`,
  name: level === 0 ? "Ground floor" : `Level ${level}`,
  description, rooms: [...rooms, ...centralRooms],
});

const hallFloor = (level) => floor(level, "Halls & facilities", [
  ...restrooms,
  room(`hall-${level}-2`, `Hall ${level}.2`, "hall", 235, 195),
  room(`hall-${level}-1`, `Hall ${level}.1`, "hall", 570, 410),
]);

// The cross-corridor runs below the top row. Each wing has a passage
// between its rooms and the open centre of the U.
const crossCorridorY = 145;
function wingRoom(id, name, type, side, y, height) {
  const left = side === "left";
  const middle = y + height / 2;
  return room(id, name, type, left ? 20 : 820, 160, {
    y, height, doorSide: left ? "right" : "left",
    door: [left ? 180 : 820, middle], passage: [left ? 216 : 784, middle],
  });
}

function cottonFloor(level) {
  const numbered = index => `Room ${level * 100 + index}`;
  const classroom = (index, side, y) =>
    wingRoom(String(level * 100 + index), numbered(index), "hall", side, y, 86);
  const rooms = level ? [
    ...[3, 4, 5, 6].map((index, i) => room(String(level * 100 + index), numbered(index), "hall", 20 + i * 240, 240,
      { height: 85, door: [140 + i * 240, 115] })),
    classroom(2, "left", 248), classroom(1, "left", 334),
    classroom(7, "right", 248), classroom(8, "right", 334),
  ] : [
    room("management", "Management", "staff", 20, 960, { height: 85, door: [500, 115] }),
    wingRoom("accounts", "Accounts", "staff", "left", 248, 172),
    wingRoom("fee", "Fee", "staff", "right", 248, 86),
    wingRoom("office", "Office", "staff", "right", 334, 86),
  ];
  rooms.push(wingRoom("left-stairs", "Left staircase", "stairs", "left", 170, 78),
    wingRoom("right-stairs", "Right staircase", "stairs", "right", 170, 78));
  return { level, label: level ? `L${level}` : "G", name: level ? `Level ${level}` : "Ground floor",
    description: level ? `Rooms ${level}01–${level}08` : "Management, Accounts, Fee & Office",
    layout: "u-shaped", rooms };
}

// A continuous corridor surrounds the courtyard. Doorway approaches attach
// to one of its four sides, so routes can travel around either end.
const courtyard = { left: 220, right: 780, top: 110, bottom: 330 };

function courtyardRoom(id, name, type, x, y, width, height, side) {
  const horizontal = side === "top" || side === "bottom";
  const along = horizontal
    ? Math.max(courtyard.left, Math.min(courtyard.right, x + width / 2))
    : Math.max(courtyard.top, Math.min(courtyard.bottom, y + height / 2));
  const door = horizontal ? [along, side === "top" ? y + height : y]
    : [side === "left" ? x + width : x, along];
  const passage = horizontal ? [along, courtyard[side]] : [courtyard[side], along];
  return room(id, name, type, x, width, {
    y, height, door, passage, corridorSide: side,
    doorSide: { top: "bottom", bottom: "top", left: "right", right: "left" }[side],
  });
}

function visveswarayaFloor(level) {
  const r = courtyardRoom;
  const numbered = (index, name, x, y, width, height, side) => {
    const number = String(level * 100 + index);
    return r(number, `${name} ${number}`, "hall", x, y, width, height, side);
  };
  const rooms = level === 0 ? [
    r("pro-vc", "Pro VC Cabin", "staff", 20, 30, 440, 58, "top"),
    r("fee", "Fee", "staff", 460, 30, 360, 58, "top"),
    r("seminar", "Seminar Hall", "hall", 20, 88, 160, 188, "left"),
    r("lab-1", "Lab 1", "hall", 820, 30, 160, 160, "right"),
    r("lab-2", "Lab 2", "hall", 820, 190, 160, 102, "right"),
    r("left-gate", "Left gate", "gate", 20, 276, 160, 76, "left"),
    r("right-gate", "Right gate", "gate", 820, 292, 160, 60, "right"),
    r("boys", "Boys washroom", "restroom", 20, 352, 200, 68, "bottom"),
    r("office", "Office", "staff", 220, 352, 170, 68, "bottom"),
    r("main-gate", "Main gate", "gate", 390, 352, 190, 68, "bottom"),
    r("transport", "Transport Dept", "staff", 580, 352, 400, 68, "bottom"),
  ] : [
    r("staff", "Staff room", "staff", 20, 30, 400, 58, "top"),
    numbered(11, "Room", 420, 30, 200, 58, "top"),
    numbered(10, "Room", 620, 30, 200, 58, "top"),
    numbered(1, "Room", 20, 88, 160, 98, "left"),
    numbered(2, "Room", 20, 186, 160, 104, "left"),
    numbered(3, "Room", 20, 290, 160, 130, "left"),
    numbered(4, "Room", 180, 352, 220, 68, "bottom"),
    numbered(5, "Room", 400, 352, 210, 68, "bottom"),
    numbered(6, "Room", 610, 352, 210, 68, "bottom"),
    numbered(7, "Room", 820, 290, 160, 130, "right"),
    numbered(8, "Lab", 820, 166, 160, 124, "right"),
    numbered(9, "Lab", 820, 30, 160, 136, "right"),
  ];
  return { level, label: level ? `L${level}` : "G", name: level ? `Level ${level}` : "Ground floor",
    description: level ? `Rooms ${level}01–${level}11, labs & staff room` : "Administration, labs & entrances",
    layout: "courtyard", rooms };
}

function academicBhavanFloor(level, buildingId) {
  const plan = visveswarayaFloor(level);
  const r = courtyardRoom;

  if (buildingId === "ratan-tata-bhavan" && level === 1) {
    return { ...plan, description: "Library · entire first floor", rooms: [
      r("library-rear", "Library · rear wing", "hall", 20, 30, 800, 58, "top"),
      r("library-left", "Library · left wing", "hall", 20, 88, 160, 332, "left"),
      r("library-front", "Library · front wing", "hall", 180, 352, 640, 68, "bottom"),
      r("library-right", "Library · right wing", "hall", 820, 30, 160, 390, "right"),
    ] };
  }

  if (level !== 0) return plan;

  if (buildingId === "bhaskara-bhavan") {
    return { ...plan, description: "Empty ground floor & entrances",
      rooms: plan.rooms.filter(room => room.type === "gate" && room.id !== "right-gate") };
  }

  const rooms = plan.rooms.filter(room => room.id !== "pro-vc");
  if (buildingId === "ratan-tata-bhavan") {
    rooms.unshift(r("examination-center", "Examination Center", "staff", 20, 30, 440, 58, "top"));
    return { ...plan, description: "Seminar Hall, Examination Center & facilities", rooms };
  }
  if (buildingId === "bill-gates-bhavan") {
    return { ...plan, description: "AZIVIKA Cabin, labs & entrances", rooms: rooms.map(room =>
      room.id === "lab-1" ? { ...room, id: "azivika", name: "AZIVIKA Cabin", type: "staff" } : room) };
  }
  return { ...plan, rooms };
}

function hostelFloor(level) {
  const numbered = (index, x, y, width, height, side) => {
    const number = String(level * 100 + index).padStart(3, "0");
    return courtyardRoom(number, `Room ${number}`, "hall", x, y, width, height, side);
  };
  const r = courtyardRoom;
  const rooms = [
    numbered(level ? 7 : 8, 20, 30, 160, 80, "left"),
    numbered(level ? 8 : 9, 180, 30, 220, 58, "top"),
    numbered(level ? 9 : 10, 400, 30, 210, 58, "top"),
    numbered(level ? 10 : 11, 610, 30, 210, 58, "top"),
    numbered(level ? 11 : 12, 820, 30, 160, 110, "right"),
    numbered(level ? 6 : 7, 20, 110, 160, 110, "left"),
    numbered(level ? 5 : 6, 20, 220, 160, 110, "left"),
    numbered(level ? 4 : 5, 20, 330, 160, 90, "left"),
    numbered(level ? 3 : 4, 180, 352, 220, 68, "bottom"),
    numbered(level ? 2 : 3, 400, 352, level ? 210 : 140, 68, "bottom"),
    ...(level ? [
      numbered(1, 610, 352, 210, 68, "bottom"),
      numbered(12, 820, 140, 160, 105, "right"),
      numbered(13, 820, 245, 160, 85, "right"),
      numbered(14, 820, 330, 160, 90, "right"),
    ] : [
      numbered(2, 540, 352, 140, 68, "bottom"),
      numbered(1, 680, 352, 140, 68, "bottom"),
      { ...r("main-gate", "Gate / empty area", "gate", 820, 140, 160, 135, "right"),
        door: [980, 207.5], doorSide: "right" },
      r("office", "Office", "staff", 820, 275, 160, 145, "right"),
      { ...r("shuttle-court", "Shuttle court", "court", 340, 132, 400, 176, "bottom"),
        door: [540, 308], doorSide: "bottom" },
    ]),
    room("stairs", "Staircase", "stairs", 260, 65, {
      y: 132, height: 176, door: [260, 220], passage: [220, 220],
      corridorSide: "left", doorSide: "left",
    }),
  ];
  return { level, label: level ? `L${level}` : "G", name: level ? `Level ${level}` : "Ground floor",
    description: level ? `Rooms ${level}01–${level}14` : "Rooms 001–012, shuttle court & office",
    layout: "courtyard", courtyardLabel: level ? "OPEN COURTYARD" : "", rooms };
}

export const indoorBuildings = [{
  id: "dott",
  name: "DOTT",
  mapPlaceIds: ["node/12251987850"],
  footprintId: "way/1324023963",
  campus: "Aditya · Surampalem",
  floors: [
    floor(0, "Open areas & facilities", [
      room("boys", "Boys restroom", "restroom", 20, 130, { height: 145, door: [150, 102], via: [178, 102] }),
      room("girls", "Girls restroom", "restroom", 20, 130, { y: 175, height: 145, door: [150, 247], via: [178, 247] }),
      room("open-left", "Left open area", "open", 205, 225),
      room("open-right", "Right open area", "open", 570, 410),
    ]),
    floor(1, "Entrepreneurship development", [
      room("edc", "EDC Club", "club", 20, 410),
      room("edc-2", "EDC Club 2", "club", 570, 410),
    ]),
    hallFloor(2),
    floor(3, "Staff room & bays", [
      ...restrooms,
      room("staff", "Staff room", "staff", 235, 195),
      ...Array.from({ length: 5 }, (_, i) => room(`bay-${i + 1}`, `Bay ${i + 1}`, "bay", 570 + i * 82, 82)),
    ]),
    hallFloor(4),
    hallFloor(5),
  ],
}, {
  id: "cotton-bhavan",
  name: "Cotton Bhavan",
  mapPlaceIds: ["way/1434240681"],
  campus: "Aditya · Surampalem",
  floors: [0, 1, 2, 3].map(cottonFloor),
}, {
  id: "visveswaraya-bhavan",
  name: "Visveswaraya Bhavan",
  mapPlaceIds: ["way/1324023948"],
  campus: "Aditya · Surampalem",
  floors: [0, 1, 2, 3].map(visveswarayaFloor),
}, ...[
  ["bhaskara-bhavan", "Bhaskara Bhavan", "way/1592662567"],
  ["bill-gates-bhavan", "Bill Gates Bhavan", "way/1324024049"],
  ["kl-rao-bhavan", "KL Rao Bhavan", "way/1592644405"],
  ["cv-raman-bhavan", "CV Raman Bhavan", "way/1324023949"],
  ["ratan-tata-bhavan", "Ratan Tata Bhavan", "way/1592644404"],
].map(([id, name, mapId]) => ({
  id, name,
  mapPlaceIds: [mapId],
  campus: "Aditya · Surampalem",
  floors: [0, 1, 2, 3].map(level => academicBhavanFloor(level, id)),
})), ...[
  ["A", "way/1324023955"],
  ["B", "way/1324023954"],
  ["C", "way/1324023956"],
  ["D", "way/1324023953"],
  ["E", "way/1324023952"],
  ["F", "way/1324023957"],
  ["G", "relation/23053827"],
  ["H", "relation/23053826"],
].map(([letter, mapId]) => ({
  id: `hostel-${letter.toLowerCase()}`,
  name: `${letter} Block`,
  type: "hostel",
  mapPlaceIds: [mapId],
  campus: "Aditya · Surampalem",
  floors: [0, 1, 2, 3, 4].map(hostelFloor),
}))];

export const PLAN_WIDTH = 1000;
export const PLAN_HEIGHT = 440;
export const CORRIDOR_Y = 373;

function courtyardRoute(origin, destination) {
  const { left, right, top, bottom } = courtyard;
  const width = right - left, height = bottom - top;
  const perimeter = 2 * (width + height);
  const corners = [[left, top], [right, top], [right, bottom], [left, bottom]];
  const cornerOffsets = [0, width, width + height, 2 * width + height];
  const offset = ({ passage: [x, y], corridorSide }) => ({
    top: x - left, right: width + y - top,
    bottom: width + height + right - x, left: 2 * width + height + bottom - y,
  }[corridorSide]);
  const start = offset(origin), end = offset(destination);
  const clockwise = (end - start + perimeter) % perimeter;
  const forward = clockwise <= perimeter / 2;
  const length = forward ? clockwise : perimeter - clockwise;
  const between = cornerOffsets.map((value, index) => ({
    point: corners[index],
    distance: ((forward ? value - start : start - value) + perimeter) % perimeter,
  })).filter(item => item.distance > 0 && item.distance < length)
    .sort((a, b) => a.distance - b.distance).map(item => item.point);
  return [origin.door, origin.passage, ...between, destination.passage, destination.door]
    .filter((point, i, points) => !i || point[0] !== points[i - 1][0] || point[1] !== points[i - 1][1]);
}

// All directions use the shared hall corridor, entering rooms only at doors.
export function roomRoute(floor, destination, transport) {
  const stair = floor.rooms.find(item => item.id === transport);
  const start = stair.door;
  const end = destination.door;
  if (destination.id === transport) return [start];
  if (floor.layout === "courtyard") return courtyardRoute(stair, destination);
  if (floor.layout === "u-shaped") {
    const from = stair.passage || start;
    const to = destination.passage || end;
    const points = [start, from];
    if (from[0] !== to[0]) points.push([from[0], crossCorridorY], [to[0], crossCorridorY]);
    if (destination.passage) points.push(to);
    points.push(end);
    return points.filter((point, i) => !i || point[0] !== points[i-1][0] || point[1] !== points[i-1][1]);
  }
  const approach = destination.via || end;
  const exit = stair.via || start;
  return [start, ...(stair.via ? [exit] : []), [exit[0], CORRIDOR_Y], [approach[0], CORRIDOR_Y],
    ...(destination.via ? [approach] : []), end];
}

export function searchableRooms(building, query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return building.floors.flatMap(floor => floor.rooms.filter(room => {
    const text = `${room.name} ${floor.name} ${floor.label} ${floor.level === 0 ? "ground" : `${floor.level} floor`}`.toLowerCase();
    return words.every(word => text.includes(word));
  }).map(room => ({ floor, room })));
}

export function indoorMapPath(place) {
  const ids = [place._id, place.osmId, place.mappedOsmId, place.id];
  const model = indoorBuildings.find(building => building.mapPlaceIds.some(id => ids.includes(id)));
  return model ? `/map/indoor/${model.id}` : null;
}
