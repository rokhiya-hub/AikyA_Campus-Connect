import { useEffect, useMemo } from "react";
import L from "leaflet";
import { campusLayout as savedLayout, featureToPlace, OSM_ATTRIBUTION, MAP_COLORS } from "../../lib/campusOsm.js";

const overviewNames = new Map([
  ["way/1592644404", "Ratan Tata Bhavan"],
  ["way/1434240681", "Cotton Bhavan"],
  ["way/1592662567", "Bhaskara Bhavan"],
  ["way/1324023949", "CV Raman Bhavan"],
]);

export default function useCampusLayout(mapRef, { layout: campusLayout = savedLayout, visible, labels = true, filter = "all", selectedId, onSelect }) {
  const mappedPlaceIndex = useMemo(() => new Map(campusLayout.features.map(feature => [feature.id, featureToPlace(feature)])), [campusLayout]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !visible) return;
    const roadCasing = L.geoJSON(campusLayout, {
      filter: feature => !!feature.properties.highway,
      interactive: false,
      style: feature => ({ color: "#fff", weight: ["path", "footway", "steps"].includes(feature.properties.highway) ? 5 : 8, opacity: 0.85 }),
    }).addTo(map);
    const layer = L.geoJSON(campusLayout, {
      attribution: OSM_ATTRIBUTION,
      filter: feature => filter === "all" || mappedPlaceIndex.get(feature.id).type === filter || !!feature.properties.highway,
      style: feature => {
        const place = mappedPlaceIndex.get(feature.id);
        const selected = place._id === selectedId;
        const road = !!feature.properties.highway;
        const path = ["path", "footway", "steps"].includes(feature.properties.highway);
        const campus = !feature.properties.building && ["college", "university"].includes(feature.properties.amenity) && place.type === "block";
        return {
          className: `osm-feature osm-${road ? "road" : "area"}${feature.properties.building ? " osm-building" : ""}${selected ? " osm-selected" : ""}`,
          color: selected ? "#e3993c" : road ? (path ? "#b59b76" : MAP_COLORS.road) : MAP_COLORS[place.type],
          weight: selected ? 3.5 : road ? (path ? 2 : 3) : campus ? 1 : 1.8,
          fillOpacity: selected ? 0.5 : campus ? 0.035 : 0.3, opacity: 0.95,
          dashArray: path || campus ? "5 5" : undefined,
        };
      },
      pointToLayer: (feature, latlng) => L.circleMarker(latlng, { radius: 7, color: "#fff", weight: 2, fillColor: MAP_COLORS[mappedPlaceIndex.get(feature.id).type], fillOpacity: 1, className: "osm-feature osm-point" }),
      onEachFeature: (feature, featureLayer) => {
        const place = mappedPlaceIndex.get(feature.id);
        featureLayer.on("click", event => {
          if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
          onSelect(place);
        });
        featureLayer.options.bubblingMouseEvents = false;
        featureLayer.on("add", () => {
          const element = featureLayer.getElement?.();
          if (!element) return;
          element.setAttribute("tabindex", "0");
          element.setAttribute("role", "button");
          element.setAttribute("aria-label", `Show ${place.name}`);
          L.DomEvent.on(element, "keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
              L.DomEvent.stop(event);
              onSelect(place);
            }
          });
        });
      },
    }).addTo(map);
    const labelPlaces = () => {
      const occupied = [];
      const size = map.getSize();
      const labelBox = (position, halfWidth) => ({
        left: position.x - halfWidth, right: position.x + halfWidth,
        top: position.y - 22, bottom: position.y + 22,
      });
      const available = box => box.left >= 0 && box.right <= size.x && box.top >= 0 && box.bottom <= size.y &&
        !occupied.some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top);
      const layers = layer.getLayers().sort((a, b) => {
        const priority = feature => mappedPlaceIndex.get(feature.id)._id === selectedId ? 0
          : overviewNames.has(feature.id) ? 1 : feature.properties.building ? 2 : 3;
        return priority(a.feature) - priority(b.feature);
      });
      layers.forEach(featureLayer => {
        const feature = featureLayer.feature;
        const place = mappedPlaceIndex.get(feature.id);
        const overviewName = overviewNames.get(feature.id);
        const displayName = feature.id === "way/1324024051"
          ? "Flag"
          : feature.id === "node/12252014779" || /^ball canteen$/i.test(place.name || "")
            ? "Canteens"
            : overviewName || place.name;
        const label = document.createElement("span");
        label.textContent = displayName;
        const anchor = map.latLngToContainerPoint([place.latitude, place.longitude]);
        const isVerticalLabel = /laund|^canteens$/i.test(displayName || "");
        const span = overviewName ? 82 : Math.min(110, Math.max(36, displayName.length * 4.4 + 8));
        const halfWidth = isVerticalLabel ? 7 : span / 2 + 2;
        const halfHeight = isVerticalLabel ? span / 2 + 2 : 9;
        let position = anchor;
        // Place nearby western campus overview labels around their building centres when
        // they would otherwise overlap at the full-campus zoom level.
        if (overviewName && anchor.x >= 0 && anchor.x <= size.x && anchor.y >= 0 && anchor.y <= size.y) {
          const offsets = [[0, 0], [0, -44], [0, 44], [-46, 0], [46, 0],
            [-46, -44], [46, -44], [-46, 44], [46, 44], [0, -88], [0, 88]];
          const candidates = offsets.map(([x, y]) => L.point(
            Math.max(halfWidth, Math.min(size.x - halfWidth, anchor.x + x)),
            Math.max(22, Math.min(size.y - 22, anchor.y + y)),
          ));
          position = candidates.find(candidate => available(labelBox(candidate, halfWidth))) || anchor;
        }
        const box = {
          left: position.x - halfWidth,
          right: position.x + halfWidth,
          top: position.y - halfHeight,
          bottom: position.y + halfHeight,
        };
        const isBuilding = !!feature.properties.building;
        const isNamedArtwork = feature.id === "way/1324024051" || feature.id === "way/1324007509" || feature.id === "node/12252014779";
        const isHiddenLabel = feature.id === "node/12251987840" || /^aditya college of engineering and technology$/i.test(displayName || "");
        const hasLabel = labels && !isHiddenLabel && !!(overviewName || feature.properties.name || feature.properties["name:en"] || feature.id === "way/1324024051") && !feature.properties.highway;
        const inView = box.left >= 0 && box.right <= size.x && box.top >= 0 && box.bottom <= size.y;
        const permanent = hasLabel && inView && (isBuilding || isNamedArtwork || available(box));
        if (permanent) occupied.push(box);
        featureLayer.unbindTooltip();
        featureLayer.bindTooltip(label, {
          permanent,
          offset: overviewName ? position.subtract(anchor) : [0, 0],
          direction: "center",
          className: `osm-place-label${overviewName ? " osm-overview-label" : ""}${isVerticalLabel ? " osm-label-vertical" : ""}${place._id === selectedId ? " osm-label-selected" : ""}`,
          opacity: 1,
        });
      });
    };
    labelPlaces();
    map.on("zoomend moveend resize", labelPlaces);
    return () => { map.off("zoomend moveend resize", labelPlaces); layer.remove(); roadCasing.remove(); };
  }, [mapRef, campusLayout, mappedPlaceIndex, visible, labels, filter, selectedId, onSelect]);
}
