import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { resolvedHighlights, highlightFeatures } from "../lib/plan.js";

const CITY_CENTER = [77.59, 12.97];
const CITY_VIEW = { center: CITY_CENTER, zoom: 10.8, pitch: 55, bearing: -17 };
const DIVISIONS = ["All", "North", "South", "West"];

// A fixed center+zoom was tuned for a wide desktop map pane — on a short
// mobile viewport it can crop southern hotspots (e.g. Veerasandra) out of
// the frame entirely. Fit the camera to wherever the hotspots actually are
// instead, so every marker stays visible regardless of the pane's aspect
// ratio.
function cityBounds(hotspots) {
  if (!hotspots.length) return null;
  const bounds = new mapboxgl.LngLatBounds();
  for (const h of hotspots) bounds.extend([h.lon, h.lat]);
  return bounds;
}

const SATELLITE_STYLE = "mapbox://styles/mapbox/standard-satellite";

// Single switch for the map's look — change these two lines to flip the
// whole product dark<->light. Defaults to the dark 3D "night" preset.
export const MAP_STYLE = "mapbox://styles/mapbox/standard";
export const LIGHT_PRESET = "night";

const token = import.meta.env.VITE_MAPBOX_TOKEN;
const TOKEN_MISSING = !token || token === "your_token_here";

// Mirrors the --risk-low/mid/high and --funded tokens in index.css — Mapbox
// paint expressions need literal colors, not CSS custom properties.
const RISK_COLOR = ["interpolate", ["linear"], ["get", "fatal"], 6, "#F7B500", 10, "#F2683C", 14, "#E5484D"];
const SPOT_COLOR = ["case", ["boolean", ["get", "funded"], false], "#2FB380", RISK_COLOR];

function spotsGeoJSON(hotspots, fundedByHotspot) {
  return {
    type: "FeatureCollection",
    features: hotspots.map((h) => ({
      type: "Feature",
      id: h.id,
      properties: {
        id: h.id,
        name: h.name,
        division: h.division,
        fatal: h.crashFatalities,
        funded: (fundedByHotspot[h.id] || []).length > 0,
        detectionBand: h.detection?.band ?? null,
      },
      geometry: { type: "Point", coordinates: [h.lon, h.lat] },
    })),
  };
}

function buildFilter(division, unfundedOnly) {
  const conds = [];
  if (division !== "All") conds.push(["==", ["get", "division"], division]);
  if (unfundedOnly) conds.push(["!", ["boolean", ["get", "funded"], false]]);
  if (conds.length === 0) return null;
  if (conds.length === 1) return conds[0];
  return ["all", ...conds];
}

function addSourcesAndLayers(map, data) {
  if (!map.getSource("spots")) {
    map.addSource("spots", { type: "geojson", data: spotsGeoJSON(data.hotspots, data.fundedByHotspot), promoteId: "id" });
    map.addLayer({
      id: "spots-glow",
      type: "circle",
      source: "spots",
      slot: "top",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["get", "fatal"], 6, 16, 14, 36],
        "circle-color": SPOT_COLOR,
        "circle-blur": 1,
        "circle-opacity": 0.3,
      },
    });
    map.addLayer({
      id: "spots-core",
      type: "circle",
      source: "spots",
      slot: "top",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["get", "fatal"], 6, 6, 14, 12],
        "circle-color": SPOT_COLOR,
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#0B1220",
        "circle-opacity": 0.95,
      },
    });
  }

  if (!map.getSource("highlights")) {
    map.addSource("highlights", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
      id: "highlight-lines",
      type: "line",
      source: "highlights",
      slot: "top",
      filter: ["in", ["get", "kind"], ["literal", ["footpath", "unlit"]]],
      paint: {
        "line-color": ["case", ["get", "resolved"], "#2FB380", "#E5484D"],
        "line-width": ["case", ["==", ["get", "kind"], "unlit"], 5, 4],
        "line-dasharray": ["case", ["==", ["get", "kind"], "unlit"], ["literal", [0.5, 1.5]], ["literal", [1, 0]]],
      },
    });
    map.addLayer({
      id: "highlight-crossing",
      type: "circle",
      source: "highlights",
      slot: "top",
      filter: ["==", ["get", "kind"], "crossing"],
      paint: {
        "circle-radius": 10,
        "circle-color": ["case", ["get", "resolved"], "#2FB380", "#E5484D"],
        "circle-opacity": 0.35,
        "circle-stroke-width": 2,
        "circle-stroke-color": ["case", ["get", "resolved"], "#2FB380", "#E5484D"],
      },
    });
  }

  map.setFilter("spots-core", buildFilter(data.division, data.unfundedOnly));
  map.setFilter("spots-glow", buildFilter(data.division, data.unfundedOnly));
}

function applyLightPreset(map, preset) {
  map.setConfigProperty("basemap", "lightPreset", preset);
  map.setConfigProperty("basemap", "showPointOfInterestLabels", false);
  map.setConfigProperty("basemap", "showRoadLabels", true);
}

export default function Map3D({ hotspots, selectedId, onSelect, fundedByHotspot, basemap, legendVisible }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const popupRef = useRef(null);
  const loadedRef = useRef(false);
  const styleGroupRef = useRef("standard");
  const [division, setDivision] = useState("All");
  const [unfundedOnly, setUnfundedOnly] = useState(false);

  // Always-fresh snapshot for handlers registered once (style.load fires
  // again after setStyle, well after the render that changed these props).
  const latest = useRef({});
  latest.current = { hotspots, fundedByHotspot, division, unfundedOnly, basemap };

  // Create the map once.
  useEffect(() => {
    if (TOKEN_MISSING) return;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      ...CITY_VIEW,
      antialias: true,
    });
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "bottom-right");

    const bounds = cityBounds(latest.current.hotspots);
    if (bounds) {
      map.fitBounds(bounds, { pitch: CITY_VIEW.pitch, bearing: CITY_VIEW.bearing, padding: 60, maxZoom: 12, animate: false });
    }

    // Dev-only test seam (dead-code-eliminated from prod builds since
    // import.meta.env.DEV is a build-time constant) — lets the Playwright
    // verification script locate marker pixels to hover without guessing.
    if (import.meta.env.DEV) window.__ssMap = map;

    // Fires on first load AND after every setStyle (basemap switch), so this
    // is the single place sources/layers get (re)built.
    map.on("style.load", () => {
      if (styleGroupRef.current === "standard") {
        applyLightPreset(map, latest.current.basemap === "satellite" ? "dusk" : latest.current.basemap);
      }
      addSourcesAndLayers(map, latest.current);
      loadedRef.current = true;
    });

    map.on("click", "spots-core", (e) => onSelect(e.features[0].properties.id));
    map.on("mouseenter", "spots-core", (e) => {
      map.getCanvas().style.cursor = "pointer";
      const f = e.features[0];
      popupRef.current?.remove();
      popupRef.current = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 14 })
        .setLngLat(f.geometry.coordinates)
        .setHTML(
          `<div class="map-popup"><b>${f.properties.name}</b><br/>${f.properties.fatal} crash fatalities (BTP ranking)` +
            (f.properties.detectionBand
              ? `<br/><span class="popup-detection">auto-detected: ${f.properties.detectionBand}</span>`
              : "") +
            `</div>`
        )
        .addTo(map);
    });
    map.on("mouseleave", "spots-core", () => {
      map.getCanvas().style.cursor = "";
      popupRef.current?.remove();
    });

    return () => {
      loadedRef.current = false;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep marker colors in sync with funding state.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    map.getSource("spots")?.setData(spotsGeoJSON(hotspots, fundedByHotspot));
  }, [hotspots, fundedByHotspot]);

  // Division / unfunded-only filter chips.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const filter = buildFilter(division, unfundedOnly);
    map.setFilter("spots-core", filter);
    map.setFilter("spots-glow", filter);
  }, [division, unfundedOnly]);

  // Basemap: light preset swap is free; satellite needs a full style switch
  // (which wipes custom layers — the style.load handler above re-adds them).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const wantGroup = basemap === "satellite" ? "satellite" : "standard";
    if (wantGroup !== styleGroupRef.current) {
      styleGroupRef.current = wantGroup;
      map.setStyle(wantGroup === "satellite" ? SATELLITE_STYLE : MAP_STYLE);
    } else if (wantGroup === "standard") {
      applyLightPreset(map, basemap);
    }
  }, [basemap]);

  // Fly to the selected hotspot and draw/update its problem highlights.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    if (!selectedId) {
      const bounds = cityBounds(hotspots);
      if (bounds) {
        map.fitBounds(bounds, { pitch: CITY_VIEW.pitch, bearing: CITY_VIEW.bearing, padding: 60, maxZoom: 12, duration: 1500 });
      } else {
        map.easeTo({ ...CITY_VIEW, duration: 1500 });
      }
      map.getSource("highlights")?.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    const h = hotspots.find((x) => x.id === selectedId);
    if (!h) return;
    map.flyTo({ center: [h.lon, h.lat], zoom: 15.5, pitch: 55, bearing: -10, duration: 2000 });

    const resolved = resolvedHighlights(fundedByHotspot[selectedId] || []);
    map.getSource("highlights")?.setData(highlightFeatures(h, resolved));
  }, [selectedId, hotspots, fundedByHotspot]);

  if (TOKEN_MISSING) {
    return <div className="map-notice">Add your Mapbox token to frontend/.env (VITE_MAPBOX_TOKEN) to see the map.</div>;
  }

  return (
    <>
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />

      <div className="map-filters">
        {DIVISIONS.map((d) => (
          <button
            key={d}
            className={"chip" + (division === d ? " active" : "")}
            onClick={() => setDivision(d)}
          >
            {d}
          </button>
        ))}
        <button
          className={"chip" + (unfundedOnly ? " active" : "")}
          onClick={() => setUnfundedOnly((v) => !v)}
        >
          Unfunded only
        </button>
      </div>

      {legendVisible && (
        <div className="map-legend">
          <div className="legend-row">
            <span className="legend-ramp" />
            <span>Risk (fatalities, low → high)</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch legend-swatch-funded" />
            <span>Funded</span>
          </div>
          <p className="legend-caption">Marker size = crash fatalities (BTP blackspot ranking, not pedestrian-specific).</p>
        </div>
      )}
    </>
  );
}
