import React from "react";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import Buildings from "../src/pages/Buildings.jsx";
import { Route, Routes, MemoryRouter } from "react-router-dom";
import L from "leaflet";
import CampusMap, { BuildingDetail } from "../src/components/maps/CampusMap.jsx";
let mockTheme = "light", mockState;
jest.mock("../src/lib/useUniverse.js", () => {
  const actual = jest.requireActual("../src/lib/useUniverse.js");
  return { ...actual, useUniverse: () => mockState };
});
jest.mock("../src/api/client.js", () => ({ api: {} }));
jest.mock("../src/app/providers/ThemeContext.jsx", () => ({ useTheme: () => ({ theme: mockTheme }) }));
jest.mock("../src/lib/useFavorites.js", () => ({ useFavorites: () => ({ isFavorite: () => false, toggleFavorite() {}, recordVisit() {} }) }));
const building = { _id: "building-a", type: "block", name: "Synthetic North Block", latitude: 17.09, longitude: 82.067, coordinateVerification: { status: "verified", source: "Synthetic test survey", verifiedAt: "2020-01-01" } };
const other = { _id: "building-b", type: "block", name: "Synthetic North Annex", latitude: 17.091, longitude: 82.068 };
beforeEach(() => {
  mockTheme = "light";
  mockState = { data: { pois: [building, other, { _id: "bad", name: "Unlocated place", type: "block", latitude: 120, longitude: 0 }],
    departments: [{ _id: "dept", name: "Synthetic department", buildingId: building._id, block: "Old label", floor: "4th Floor", labs: ["Recorded lab"] }],
    faculty: [{ _id: "faculty", name: "Synthetic Lecturer", buildingId: building._id, block: "Old label", floor: "Ground Floor", cabin: "G101" }] }, loading: false, error: "", refresh: jest.fn() };
  jest.spyOn(L.Map.prototype, "flyTo").mockReturnThis();
  jest.spyOn(L.Map.prototype, "fitBounds").mockReturnThis();
});
afterEach(() => { cleanup(); jest.restoreAllMocks(); });
const mount = (entry = "/map") => render(<MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CampusMap /></MemoryRouter>);
test("the three western bhavans all have visible labels in the campus overview despite nearby labels and the map edge", () => {
  jest.spyOn(L.Map.prototype, "getSize").mockImplementation(() => L.point(800, 600));
  jest.spyOn(L.Map.prototype, "latLngToContainerPoint").mockImplementation(value =>
    L.point(L.latLng(value).lng < 82.0665 ? 25 : 80, 150));
  const bindTooltip = jest.spyOn(L.Layer.prototype, "bindTooltip");
  mount();
  const names = ["Ratan Tata Bhavan", "Cotton Bhavan", "Bhaskara Bhavan"];
  const tooltip = name => bindTooltip.mock.calls.filter(([label]) => label.textContent === name).at(-1)[1];
  for (const name of names) expect(tooltip(name).permanent).toBe(true);
  expect(tooltip("Ratan Tata Bhavan").offset.x).toBeGreaterThan(0);
  const positions = names.map((name, i) => L.point(i === 1 ? 80 : 25, 150).add(tooltip(name).offset));
  for (let i = 0; i < positions.length; i++) {
    for (let j = 0; j < i; j++) {
      expect(Math.abs(positions[i].x - positions[j].x) >= 92 || Math.abs(positions[i].y - positions[j].y) >= 44).toBe(true);
    }
  }
  fireEvent.click(screen.getByRole("button", { name: "Labels", exact: true }));
  for (const name of names) expect(tooltip(name).permanent).toBe(false);
});
test("map has no campus pins and search opens building details with Escape support", () => {
  const marker = jest.spyOn(L, "marker");
  mount();
  expect(document.querySelector(".leaflet-marker-icon")).toBeNull();
  expect(marker).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "North Block" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Search on map" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  const panel = screen.getByRole("region", { name: "Details for Synthetic North Block" });
  expect(panel.textContent).toContain("Synthetic department");
  fireEvent.click(screen.getByRole("button", { name: "4th" }));
  expect(panel.textContent).toContain("Recorded lab");
  expect(panel.textContent).toContain("not a floor plan");
  expect(marker.mock.calls.some(([coords]) => coords[0] === 120)).toBe(false);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("region", { name: "Details for Synthetic North Block" })).toBeNull();
});
test("rooms use a list without creating fabricated indoor marker positions", () => {
  const marker = jest.spyOn(L, "marker");
  mount();
  const initial = marker.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: /Rooms/ }));
  expect(screen.getByRole("region", { name: "Recorded rooms" }).textContent).toContain("G101");
  expect(marker.mock.calls.length).toBe(initial);
  expect(document.querySelector(".indoor-marker")).toBeNull();
});
test("street view uses the linked center and preserves search and URL IDs across theme changes", () => {
  const tiles = jest.spyOn(L, "tileLayer");
  const map = jest.spyOn(L, "map");
  const view = mount("/map?poi=building-b");
  expect(map).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ center: [17.091332, 82.068953], zoom: 18 }));
  expect(tiles).toHaveBeenCalledWith("https://tile.openstreetmap.org/{z}/{x}/{y}.png", expect.objectContaining({ maxZoom: 19 }));
  expect(document.querySelector("img.leaflet-tile").src).toContain("tile.openstreetmap.org");
  expect(document.querySelector(".leaflet-control-attribution").textContent).toContain("OpenStreetMap");
  expect(document.querySelector("svg.campus-layout-svg")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Synthetic North Annex" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close building details" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "North Block" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Search on map" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Synthetic North Block" })).toBeTruthy();
  const callsBeforeTheme = tiles.mock.calls.length;
  mockTheme = "dark";
  view.rerender(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CampusMap /></MemoryRouter>);
  expect(tiles.mock.calls.length).toBe(callsBeforeTheme);
  fireEvent.click(screen.getByRole("button", { name: "Close building details" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "no-such-place" } });
  expect(screen.getByText("No places matched your search.")).toBeTruthy();
});
test("building details do not invent missing floors or room records", () => {
  render(<BuildingDetail poi={building} pois={[building]} departments={[]} faculty={[]} onClose={jest.fn()} onNavigate={jest.fn()} onToggleFavorite={jest.fn()} />);
  expect(screen.getByText("No floor or room information is recorded.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Ground" })).toBeNull();
});
test("location errors stay visible and fullscreen falls back to the viewport", async () => {
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (_success, failure) => failure({ code: 1 }) } });
  mount();
  fireEvent.click(screen.getByRole("button", { name: "My location" }));
  expect(screen.getByText(/Location permission was denied/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
  expect(screen.getByRole("dialog", { name: "Campus map" }).classList.contains("map-expanded")).toBe(true);
  expect(document.body.style.overflow).toBe("hidden");
  fireEvent.click(screen.getByRole("button", { name: "Exit full screen" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.body.style.overflow).toBe("");
});

test("tile failures are retryable while building details remain available", () => {
  const tiles = jest.spyOn(L, "tileLayer");
  const view = mount();
  const layer = tiles.mock.results[0].value;
  const redraw = jest.spyOn(layer, "redraw");
  act(() => layer.fire("tileerror"));
  expect(screen.getByRole("alert").textContent).toContain("Street map tiles could not load");
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "North Block" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Search on map" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Synthetic North Block" })).toBeTruthy();
  expect(screen.getAllByRole("link", { name: "OpenStreetMap" }).find(link => link.href.includes("mlat=")).href).toContain("mlat=17.09&mlon=82.067");
  fireEvent.click(screen.getByRole("button", { name: "Close building details" }));
  fireEvent.click(screen.getByRole("button", { name: "Retry map" }));
  expect(redraw).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alert")).toBeNull();
  view.unmount();
  expect(document.querySelector("img.leaflet-tile")).toBeNull();
});

test("category filters show places in search results without adding pins", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: /Blocks/ }));
  expect(document.querySelectorAll(".map-search-result").length).toBeGreaterThan(3);
  expect(document.querySelector(".leaflet-marker-icon")).toBeNull();
});

test("switching satellite and street views replaces tiles and credits without restoring pins", () => {
  const tiles = jest.spyOn(L, "tileLayer");
  mount();
  const streets = tiles.mock.results[0].value;
  fireEvent.click(screen.getByRole("button", { name: "Satellite" }));
  expect(streets._map).toBeNull();
  expect(document.querySelector("img.leaflet-tile").src).toContain("/World_Imagery/MapServer/tile/");
  fireEvent.click(screen.getByRole("button", { name: "Street map" }));
  expect(document.querySelector("img.leaflet-tile").src).toContain("tile.openstreetmap.org");
  expect(document.querySelector(".leaflet-control-attribution").textContent).toContain("OpenStreetMap");
  expect(document.querySelector(".leaflet-control-attribution").textContent).not.toContain("Esri");
  fireEvent.click(screen.getByRole("button", { name: "Satellite" }));
  expect(document.querySelectorAll(".leaflet-tile-container").length).toBe(1);
  expect(document.querySelector(".leaflet-control-attribution").textContent).toContain("OpenStreetMap");
  expect(document.querySelector(".leaflet-marker-icon")).toBeNull();
});

test("published buildings and paths stay usable without campus API data or map tiles", () => {
  mockState = { data: {}, loading: false, error: "Campus directory unavailable", refresh: jest.fn() };
  mount();
  expect(document.querySelectorAll(".osm-road").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Show Ramanujan Bhavan", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Ramanujan Bhavan" }).textContent).toContain("OpenStreetMap place");
  expect(screen.getByRole("link", { name: "View mapped feature" }).href).toBe("https://www.openstreetmap.org/way/1324023950");
  fireEvent.click(screen.getByRole("button", { name: "Close building details" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "Newton Bhavan" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Search on map" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Newton Bhavan" })).toBeTruthy();
});

test("layout supports keyboard selection, hiding geometry, and browsing all mapped places", () => {
  mount();
  fireEvent.keyDown(screen.getByRole("button", { name: "Show Ramanujan Bhavan", exact: true }), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Ramanujan Bhavan" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close building details" }));
  fireEvent.click(screen.getByRole("button", { name: "Mapped layout", exact: true }));
  expect(document.querySelector(".osm-feature")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Browse places", exact: true }));
  expect(document.querySelectorAll(".map-search-result").length).toBeGreaterThan(100);
  fireEvent.click(screen.getByRole("button", { name: /Ramanujan Bhavan.*OpenStreetMap/ }));
  expect(document.querySelector(".osm-feature")).not.toBeNull();
});


test("a rejected native fullscreen request falls back and Escape restores focus", async () => {
  mount();
  const element = document.querySelector(".map-shell");
  element.requestFullscreen = jest.fn().mockRejectedValue(new Error("Fullscreen denied"));
  const enter = screen.getByRole("button", { name: "Full screen" });
  enter.focus();
  await act(async () => fireEvent.click(enter));
  expect(screen.getByRole("dialog", { name: "Campus map" })).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(enter);
  expect(document.body.style.overflow).toBe("");
});

test("native fullscreen changes keep the exit button and scroll lock in sync", async () => {
  const view = mount();
  const element = document.querySelector(".map-shell");
  let current = null;
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => current });
  element.requestFullscreen = jest.fn(async () => {
    current = element;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  try {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Full screen" })));
    expect(element.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Exit full screen" })).toBeTruthy();
    expect(element.classList.contains("map-expanded")).toBe(false);
    act(() => { current = null; document.dispatchEvent(new Event("fullscreenchange")); });
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
    expect(document.body.style.overflow).toBe("");
    element.requestFullscreen = undefined;
    fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
    view.unmount();
    expect(document.body.style.overflow).toBe("");
  } finally { delete document.fullscreenElement; }
});


test("search resolves duplicate names to the published outline and preserves room links", () => {
  const directoryBuilding = { ...building, name: "Ramanujan Bhavan", latitude: 17.0898, longitude: 82.067, coordinateVerification: { status: "unverified" } };
  mockState.data.pois = [directoryBuilding];
  mount();
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "Ramanujan Bhavan" } });
  expect(document.querySelectorAll(".map-search-result")).toHaveLength(1);
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Search on map" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Ramanujan Bhavan" }).textContent).toContain("Synthetic department");
  expect(screen.getByText("Map position from the published OpenStreetMap outline.", { exact: false })).toBeTruthy();
  const coordinates = L.Map.prototype.flyTo.mock.calls.at(-1)[0];
  expect(coordinates).not.toEqual([17.0898, 82.067]);
  fireEvent.click(screen.getByRole("button", { name: "Close building details" }));
  fireEvent.click(screen.getByRole("button", { name: "Show Ramanujan Bhavan", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("region", { name: "Details for Ramanujan Bhavan" }).textContent).toContain("Synthetic department");
});

test("unconfirmed directory coordinates do not move the map or draw a destination", () => {
  mockState.data.pois = [{ ...building, name: "Unknown building", coordinateVerification: { status: "unverified" } }];
  mount();
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "Unknown building" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Search on map" }), { key: "Enter" });
  expect(L.Map.prototype.flyTo).not.toHaveBeenCalled();
  expect(screen.getByText(/This directory entry has no confirmed map location/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Navigate", exact: true }));
  expect(screen.getByText(/Valid destination coordinates are not available/)).toBeTruthy();
});

test("navigation draws the road graph, supports different starts and optional nodes, and can minimize", () => {
  const polylines = jest.spyOn(L, "polyline");
  mount();
  fireEvent.change(screen.getByRole("textbox", { name: "Search on map" }), { target: { value: "Ball Canteen" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Search on map" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Navigate", exact: true }));
  expect(screen.getByRole("heading", { name: "Your walking route" })).toBeTruthy();
  const drawn = polylines.mock.calls.filter(([, options]) => options?.className === "campus-route-line").at(-1);
  expect(drawn[0].length).toBeGreaterThan(3);
  expect(drawn[1].dashArray).toBeUndefined();
  fireEvent.click(screen.getByRole("checkbox", { name: "Show path nodes" }));
  expect(document.querySelectorAll(".campus-network-node").length).toBeGreaterThan(100);
  fireEvent.click(screen.getByRole("checkbox", { name: "Show path nodes" }));
  expect(document.querySelectorAll(".campus-network-node")).toHaveLength(0);
  fireEvent.change(screen.getByRole("combobox", { name: "Starting point" }), { target: { value: "osm:way/1324023950" } });
  const changed = polylines.mock.calls.filter(([, options]) => options?.className === "campus-route-line").at(-1);
  expect(changed[0][0]).not.toEqual(drawn[0][0]);
  fireEvent.click(screen.getByRole("button", { name: "Minimize directions" }));
  expect(screen.queryByRole("region", { name: "Directions to Ball Canteen" })).toBeNull();
  expect(document.querySelector(".campus-route-line")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show directions" }));
  expect(screen.getByRole("region", { name: "Directions to Ball Canteen" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close directions" }));
  expect(document.querySelector(".campus-route-line")).toBeNull();
});

test("DOTT map dot offers navigation and its six-floor indoor explorer", () => {
  render(<MemoryRouter initialEntries={["/map"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/map" element={<CampusMap />} />
      <Route path="/map/indoor/dott" element={<Buildings />} />
    </Routes>
  </MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Show DOTT", exact: true }));
  expect(screen.getByRole("region", { name: "Options for DOTT" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "View Level 5" })).toBeNull();
  expect(screen.getByRole("button", { name: "Navigate", exact: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("heading", { name: "DOTT" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "View Level 5" }));
  expect(screen.getByRole("button", { name: "Hall 5.1" })).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Walking directions to DOTT" }));
  expect(screen.getByLabelText("Walking route summary")).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Open indoor directions for DOTT" }));
  fireEvent.click(screen.getByRole("button", { name: "View Level 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Hall 2.1" }));
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByLabelText("Indoor directions")).toBeTruthy();
});

test("preview Navigate draws a walking route for directory places", () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CampusMap mode="dashboard" /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Show Synthetic North Block" }));
  fireEvent.click(screen.getByRole("button", { name: "Navigate", exact: true }));
  expect(screen.getByLabelText("Walking route summary")).toBeTruthy();
  expect(document.querySelector(".campus-route-line")).toBeTruthy();
});

test("Cotton Bhavan opens from campus search and routes between wings and floors", () => {
  render(<MemoryRouter initialEntries={["/map"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/map" element={<CampusMap />} />
      <Route path="/map/indoor/:buildingId" element={<Buildings />} /></Routes>
  </MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Search on map"), { target: { value: "Cotton Bhavan" } });
  fireEvent.keyDown(screen.getByLabelText("Search on map"), { key: "Enter" });
  expect(screen.getByRole("region", { name: "Options for Cotton Bhavan" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Navigate", exact: true }));
  expect(screen.getByLabelText("Walking route summary")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close directions" }));
  fireEvent.change(screen.getByLabelText("Search on map"), { target: { value: "Cotton Bhavan" } });
  fireEvent.keyDown(screen.getByLabelText("Search on map"), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("button", { name: "Accounts" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show Level 2 on building" }));
  fireEvent.click(screen.getByRole("button", { name: "Room 208" }));
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByText("Take the left staircase up to level 2.")).toBeTruthy();
  expect(screen.getByLabelText("Indoor directions").textContent).toContain("opposite wing");
  expect(document.querySelectorAll(".indoor-route-segment")).toHaveLength(5);
  fireEvent.click(screen.getByRole("button", { name: "Show Level 3 on building" }));
  expect(screen.getByRole("button", { name: "View Level 3" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "Room 301" })).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "Search rooms and facilities" }), { target: { value: "308" } });
  fireEvent.click(screen.getByRole("button", { name: /Room 308.*Level 3/ }));
  fireEvent.change(screen.getByLabelText("Starting floor"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByText("Take the left staircase up to level 3.")).toBeTruthy();
  expect(document.querySelectorAll(".indoor-route-segment")).toHaveLength(5);
  fireEvent.click(screen.getByRole("link", { name: "Walking directions to Cotton Bhavan" }));
  expect(screen.getByLabelText("Walking route summary")).toBeTruthy();
});

test("Visveswaraya Bhavan opens by its supplied spelling and navigates on all four mapped floors", () => {
  render(<MemoryRouter initialEntries={["/map"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/map" element={<CampusMap />} />
      <Route path="/map/indoor/:buildingId" element={<Buildings />} /></Routes>
  </MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Search on map"), { target: { value: "Visveswaraya Bhavan" } });
  fireEvent.keyDown(screen.getByLabelText("Search on map"), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("heading", { name: "Visveswaraya Bhavan" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Lab 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByText("Start at the main gate on ground floor.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show Level 1 on building" }));
  fireEvent.click(screen.getByRole("button", { name: "Lab 109" }));
  fireEvent.change(screen.getByLabelText("Start at"), { target: { value: "101" } });
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByText("Start at the room 101 on level 1.")).toBeTruthy();
  expect(document.querySelector(".indoor-route")).toBeTruthy();
  for (const level of [2, 3]) {
    fireEvent.click(screen.getByRole("button", { name: `Show Level ${level} on building` }));
    expect(screen.getByRole("button", { name: `View Level ${level}` }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: `Room ${level}11` })).toBeTruthy();
    const search = screen.getByRole("textbox", { name: "Search rooms and facilities" });
    fireEvent.change(search, { target: { value: `Lab ${level}09` } });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`Lab ${level}09.*Level ${level}`) }));
    fireEvent.change(screen.getByLabelText("Start at"), { target: { value: `${level}01` } });
    fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
    expect(screen.getByText(`Start at the room ${level}01 on level ${level}.`)).toBeTruthy();
    expect(document.querySelector(".indoor-route")).toBeTruthy();
  }
  fireEvent.click(screen.getByRole("link", { name: "Walking directions to Visveswaraya Bhavan" }));
  expect(screen.getByLabelText("Walking route summary")).toBeTruthy();
});

test.each([
  ["Bhaskara Bhavan", "Bhaskara Bhavan", "Main gate"],
  ["Bill Gates Bhavan", "Bill Gates Bhavan", "AZIVIKA Cabin"],
  ["K.L. Rao Bhavan", "KL Rao Bhavan", "Seminar Hall"],
  ["C.V. Raman Bhavan", "CV Raman Bhavan", "Seminar Hall"],
  ["Ratan Tata Bhavan", "Ratan Tata Bhavan", "Examination Center"],
])("%s opens its courtyard indoor map from a campus directory search", (directoryName, name, groundRoom) => {
  mockState.data.pois.push({ _id: "academic-block", type: "block", name: directoryName });
  render(<MemoryRouter initialEntries={["/map"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/map" element={<CampusMap />} />
      <Route path="/map/indoor/:buildingId" element={<Buildings />} /></Routes>
  </MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Search on map"), { target: { value: directoryName } });
  fireEvent.keyDown(screen.getByLabelText("Search on map"), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("heading", { name })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Pro VC Cabin" })).toBeNull();
  expect(screen.getByRole("button", { name: groundRoom })).toBeTruthy();
  if (name === "Bhaskara Bhavan") {
    expect(screen.queryByRole("button", { name: "Seminar Hall" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Right gate" })).toBeNull();
    expect(screen.getByRole("button", { name: "Left gate" })).toBeTruthy();
  }
  if (name === "Ratan Tata Bhavan") {
    expect(screen.getByRole("button", { name: "Seminar Hall" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Search rooms and facilities" }), { target: { value: "Library" } });
    fireEvent.click(screen.getByRole("button", { name: /Library · right wing.*Level 1/ }));
    expect(screen.getByRole("button", { name: "View Level 1" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "Room 101" })).toBeNull();
  }
  fireEvent.click(screen.getByRole("button", { name: "Show Level 3 on building" }));
  fireEvent.click(screen.getByRole("button", { name: "Room 301" }));
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByLabelText("Indoor directions")).toBeTruthy();
});

test.each(["F", "G", "H"])("hostel %s opens from campus search and routes from the ground gate to level four", letter => {
  render(<MemoryRouter initialEntries={["/map"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/map" element={<CampusMap />} />
      <Route path="/map/indoor/:buildingId" element={<Buildings />} /></Routes>
  </MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Search on map"), { target: { value: `Hostel ${letter} Block` } });
  fireEvent.keyDown(screen.getByLabelText("Search on map"), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Show detailed view" }));
  expect(screen.getByRole("heading", { name: `${letter} Block` })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Shuttle court" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Room 001" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show Level 4 on building" }));
  fireEvent.click(screen.getByRole("button", { name: "Room 414" }));
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByText("Take the staircase up to level 4.")).toBeTruthy();
  expect(screen.getByText("Follow the corridor to the staircase.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /View starting floor/ }));
  expect(screen.getByRole("button", { name: "View Ground floor" }).getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelector(".indoor-route-line, .indoor-route-segment")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "View destination floor" }));
  expect(screen.getByRole("button", { name: "Room 414" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("link", { name: `Walking directions to ${letter} Block` }));
  expect(screen.getByLabelText("Walking route summary")).toBeTruthy();
});

test("Navigate automatically locates the user and replaces the temporary gate route, while manual starts remain selected", () => {
  let success, failure;
  const watchPosition = jest.fn((ok, fail) => { success = ok; failure = fail; return 7; });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition, clearWatch: jest.fn() } });
  const polylines = jest.spyOn(L, "polyline");
  mount();
  fireEvent.change(screen.getByLabelText("Search on map"), { target: { value: "Ball Canteen" } });
  fireEvent.keyDown(screen.getByLabelText("Search on map"), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Navigate", exact: true }));
  expect(watchPosition).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Showing a route from the main gate in the meantime/)).toBeTruthy();
  const gateRoute = polylines.mock.calls.filter(([, options]) => options?.className === "campus-route-line").at(-1)[0];
  act(() => success({ timestamp: Date.now(), coords: { latitude: 17.09, longitude: 82.067, accuracy: 12 } }));
  expect(screen.queryByText(/Showing a route from the main gate/)).toBeNull();
  expect(document.querySelector(".campus-user-location")).toBeTruthy();
  const gpsRoute = polylines.mock.calls.filter(([, options]) => options?.className === "campus-route-line").at(-1)[0];
  expect(gpsRoute[0]).not.toEqual(gateRoute[0]);
  fireEvent.change(screen.getByLabelText("Starting point"), { target: { value: "gate" } });
  act(() => success({ timestamp: Date.now(), coords: { latitude: 17.091, longitude: 82.068, accuracy: 10 } }));
  expect(screen.getByLabelText("Starting point").value).toBe("gate");
  act(() => failure({ code: 1 }));
  expect(document.querySelector(".campus-user-location")).toBeNull();
  expect(screen.getByLabelText("Walking route summary")).toBeTruthy();
});
