import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { resolvedHighlights, highlightFeatures, statusOf } from "../lib/plan.js";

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

const MOTION_OK = typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const HOVER_TRANSITION = { duration: MOTION_OK ? 150 : 0 };

// Mirrors --unsafe/--at-risk/--safe in index.css — Mapbox paint expressions
// need literal colors, not CSS custom properties. "safe" covers both a
// genuinely safe detection verdict and a funded fix — same color, same
// meaning to a planner reading the map.
const STATUS_COLOR = [
  "match",
  ["get", "status"],
  "unsafe", "#E35728",
  "at-risk", "#D98A1E",
  "safe", "#15976A",
  "funded", "#15976A",
  "#D98A1E",
];

// Small, tidy dots: ~6-13px, nudged by fatalities, scaling gently with zoom
// so they don't balloon on zoom-in. A "zoom" expression must be the direct,
// top-level input of its interpolate (GL JS rejects it nested inside a "+"
// or "case") — so the hover bump is added to each zoom stop's own output,
// not wrapped around the whole expression.
const HOVER_BONUS = ["case", ["boolean", ["feature-state", "hover"], false], 3, 0];
const GLOW_HOVER_BONUS = ["case", ["boolean", ["feature-state", "hover"], false], 6, 0];

const CORE_RADIUS = [
  "interpolate", ["linear"], ["zoom"],
  10, ["+", ["interpolate", ["linear"], ["get", "fatal"], 6, 6, 14, 8], HOVER_BONUS],
  14, ["+", ["interpolate", ["linear"], ["get", "fatal"], 6, 8, 14, 10], HOVER_BONUS],
  17, ["+", ["interpolate", ["linear"], ["get", "fatal"], 6, 10, 14, 13], HOVER_BONUS],
];
// Kept tight at city zoom (10) so two real blackspots that sit only a few
// km apart (e.g. Yelahanka <-> Kogilu Cross, ~2.2km) read as two distinct
// dots instead of their soft halos fusing into one blob. Opens back up by
// zoom 14+ where spacing on screen is no longer tight.
const GLOW_RADIUS = [
  "interpolate", ["linear"], ["zoom"],
  10, ["+", ["interpolate", ["linear"], ["get", "fatal"], 6, 6, 14, 8], GLOW_HOVER_BONUS],
  14, ["+", ["interpolate", ["linear"], ["get", "fatal"], 6, 15, 14, 19], GLOW_HOVER_BONUS],
  17, ["+", ["interpolate", ["linear"], ["get", "fatal"], 6, 19, 14, 25], GLOW_HOVER_BONUS],
];
const CORE_OPACITY = 1;
const GLOW_OPACITY = ["case", ["boolean", ["feature-state", "hover"], false], 0.4, 0.22];
const STROKE_WIDTH = ["case", ["boolean", ["feature-state", "selected"], false], 3.5, 1.5];
const STROKE_OPACITY = ["case", ["boolean", ["feature-state", "selected"], false], 1, 0.8];

const STATUS_LABEL = { unsafe: "Unsafe", "at-risk": "At-risk", safe: "Safe", funded: "Funded" };

function spotsGeoJSON(hotspots, fundedByHotspot) {
  return {
    type: "FeatureCollection",
    features: hotspots.map((h) => {
      const funded = (fundedByHotspot[h.id] || []).length > 0;
      return {
        type: "Feature",
        id: h.id,
        properties: {
          id: h.id,
          name: h.name,
          road: h.road,
          division: h.division,
          fatal: h.crashFatalities,
          est: !!h.est,
          score: h.detection?.score ?? null,
          detectionBand: h.detection?.band ?? null,
          funded,
          status: statusOf(h, funded),
        },
        geometry: { type: "Point", coordinates: [h.lon, h.lat] },
      };
    }),
  };
}

function tooltipHTML(p) {
  return (
    `<div class="pin-tip">` +
    `<div class="pin-tip-name">${p.name}</div>` +
    `<span class="pin-tip-chip pin-tip-${p.status}">${STATUS_LABEL[p.status]} · ${p.fatal}${p.est ? " est." : ""} fatal</span>` +
    (p.detectionBand ? `<div class="pin-tip-note">auto-detected from street imagery${p.score != null ? ` (${p.score})` : ""}</div>` : "") +
    `</div>`
  );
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
        "circle-radius": GLOW_RADIUS,
        "circle-color": STATUS_COLOR,
        "circle-blur": 0.7,
        "circle-opacity": GLOW_OPACITY,
        "circle-emissive-strength": 1,
        "circle-radius-transition": HOVER_TRANSITION,
        "circle-opacity-transition": HOVER_TRANSITION,
      },
    });
    map.addLayer({
      id: "spots-core",
      type: "circle",
      source: "spots",
      slot: "top",
      paint: {
        "circle-radius": CORE_RADIUS,
        "circle-color": STATUS_COLOR,
        "circle-stroke-width": STROKE_WIDTH,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-opacity": STROKE_OPACITY,
        "circle-opacity": CORE_OPACITY,
        "circle-emissive-strength": 1,
        "circle-radius-transition": HOVER_TRANSITION,
        "circle-stroke-width-transition": HOVER_TRANSITION,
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
        "line-color": ["case", ["get", "resolved"], "#15976A", "#E35728"],
        "line-width": ["case", ["==", ["get", "kind"], "unlit"], 5, 4],
        "line-dasharray": ["case", ["==", ["get", "kind"], "unlit"], ["literal", [0.5, 1.5]], ["literal", [1, 0]]],
        "line-emissive-strength": 1,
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
        "circle-color": ["case", ["get", "resolved"], "#15976A", "#E35728"],
        "circle-opacity": 0.35,
        "circle-stroke-width": 2,
        "circle-stroke-color": ["case", ["get", "resolved"], "#15976A", "#E35728"],
        "circle-emissive-strength": 1,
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

export default function Map3D({ hotspots, selectedId, onSelect, fundedByHotspot, basemap, legendVisible, recenterTick }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const popupRef = useRef(null);
  const loadedRef = useRef(false);
  const styleGroupRef = useRef("standard");
  const hoveredIdRef = useRef(null);
  const prevSelectedId = useRef(null);
  const seenHotspotsRef = useRef(false);
  const geocodeRefitDoneRef = useRef(false);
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

    // Test seam for the Playwright verification script: locate marker
    // pixels and read the live GeoJSON source (status/funded flags) without
    // guessing from pixels alone. Always on in dev; on prod only behind
    // ?qa=1 so it never ships to real visitors by default.
    if (import.meta.env.DEV || new URLSearchParams(window.location.search).get("qa") === "1") {
      window.__ssMap = map;
    }

    // Fires on first load AND after every setStyle (basemap switch), so this
    // is the single place sources/layers get (re)built.
    map.on("style.load", () => {
      if (styleGroupRef.current === "standard") {
        applyLightPreset(map, latest.current.basemap === "satellite" ? "dusk" : latest.current.basemap);
      }
      addSourcesAndLayers(map, latest.current);
      loadedRef.current = true;
    });

    // One generic click handler (rather than a spots-core-only one) so a
    // click on empty map — not a pin — deselects and dismisses the sheet.
    map.on("click", (e) => {
      if (!map.getLayer("spots-core")) return;
      const feats = map.queryRenderedFeatures(e.point, { layers: ["spots-core"] });
      onSelect(feats.length ? feats[0].properties.id : null);
    });

    map.on("mousemove", "spots-core", (e) => {
      if (!e.features.length) return;
      const f = e.features[0];
      if (hoveredIdRef.current !== null && hoveredIdRef.current !== f.id) {
        map.setFeatureState({ source: "spots", id: hoveredIdRef.current }, { hover: false });
      }
      hoveredIdRef.current = f.id;
      map.setFeatureState({ source: "spots", id: f.id }, { hover: true });
      map.getCanvas().style.cursor = "pointer";

      popupRef.current?.remove();
      popupRef.current = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 16, className: "pin-popup" })
        .setLngLat(f.geometry.coordinates)
        .setHTML(tooltipHTML(f.properties))
        .addTo(map);
    });
    map.on("mouseleave", "spots-core", () => {
      if (hoveredIdRef.current !== null) {
        map.setFeatureState({ source: "spots", id: hoveredIdRef.current }, { hover: false });
        hoveredIdRef.current = null;
      }
      map.getCanvas().style.cursor = "";
      popupRef.current?.remove();
      popupRef.current = null;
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

  // The mount effect fits the city view using each hotspot's seed lat/lon,
  // before the async geocode (App.jsx) has resolved — a hotspot whose real
  // geocoded position lands meaningfully away from its seed can end up
  // outside that original frame. hotspots changes reference exactly once
  // more, when geocoding finishes; re-fit then so every pin ends up inside
  // the city view the user actually sees.
  useEffect(() => {
    if (!seenHotspotsRef.current) {
      seenHotspotsRef.current = true;
      return;
    }
    if (geocodeRefitDoneRef.current) return;
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    geocodeRefitDoneRef.current = true;
    const bounds = cityBounds(hotspots);
    if (bounds) {
      map.fitBounds(bounds, { pitch: CITY_VIEW.pitch, bearing: CITY_VIEW.bearing, padding: 60, maxZoom: 12, duration: 1200 });
    }
  }, [hotspots]);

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

  // Mark the selected pin (thicker ring via feature-state), fly to it, and
  // draw/update its problem highlights. Dismissing (selectedId -> null)
  // only clears the ring and the highlights — the camera stays where the
  // user left it; "return to city view" is its own control (see the
  // recenterTick effect below), not something that fires on every dismiss.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    if (prevSelectedId.current !== null && prevSelectedId.current !== selectedId) {
      map.setFeatureState({ source: "spots", id: prevSelectedId.current }, { selected: false });
    }
    if (selectedId != null) {
      map.setFeatureState({ source: "spots", id: selectedId }, { selected: true });
    }
    prevSelectedId.current = selectedId;

    if (!selectedId) {
      map.getSource("highlights")?.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    const h = hotspots.find((x) => x.id === selectedId);
    if (!h) return;
    map.flyTo({ center: [h.lon, h.lat], zoom: 16, pitch: 60, duration: 1800 });

    const resolved = resolvedHighlights(fundedByHotspot[selectedId] || []);
    map.getSource("highlights")?.setData(highlightFeatures(h, resolved));
  }, [selectedId, hotspots, fundedByHotspot]);

  // "Return to city view" — the only thing that flies back out, triggered
  // explicitly via MapControls, never automatically on dismiss.
  const firstRecenter = useRef(true);
  useEffect(() => {
    if (firstRecenter.current) {
      firstRecenter.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const bounds = cityBounds(hotspots);
    if (bounds) {
      map.fitBounds(bounds, { pitch: CITY_VIEW.pitch, bearing: CITY_VIEW.bearing, padding: 60, maxZoom: 12, duration: 1500 });
    } else {
      map.easeTo({ ...CITY_VIEW, duration: 1500 });
    }
  }, [recenterTick]);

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
            <span className="legend-dot legend-dot-unsafe" />
            <span>Unsafe</span>
          </div>
          <div className="legend-row">
            <span className="legend-dot legend-dot-atrisk" />
            <span>At-risk</span>
          </div>
          <div className="legend-row">
            <span className="legend-dot legend-dot-safe" />
            <span>Safe / funded</span>
          </div>
          <p className="legend-caption">Marker size = crash fatalities (BTP blackspot ranking, not pedestrian-specific).</p>
        </div>
      )}
    </>
  );
}
