import { useEffect, useMemo, useState } from "react";
import data from "./data/Bengaluru_safety_data.json";
import Map3D from "./components/Map3D.jsx";
import LeftPanel from "./components/LeftPanel.jsx";
import LocationDetail from "./components/LocationDetail.jsx";
import PlanReport from "./components/PlanReport.jsx";
import SourcesPanel from "./components/SourcesPanel.jsx";
import DetectionProof from "./components/DetectionProof.jsx";
import { geocodeHotspots } from "./lib/geocode.js";
import { optimiseAllocation } from "./lib/plan.js";

const BASEMAPS = ["dusk", "night", "satellite"];

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

export default function App() {
  const [selectedId, setSelectedId] = useState(null);
  const [budget, setBudget] = useState(5);
  const [fundedByHotspot, setFundedByHotspot] = useState({});
  const [isOptimising, setIsOptimising] = useState(false);
  const [coords, setCoords] = useState({});
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [detectionOpen, setDetectionOpen] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [basemap, setBasemap] = useState("dusk");
  const [legendVisible, setLegendVisible] = useState(true);
  const [includedIds, setIncludedIds] = useState(() => new Set(data.hotspots.map((h) => h.id)));

  // Geocode each hotspot by name once at startup (cached); seed lat/lon
  // renders immediately and is replaced if/when a better match comes back.
  useEffect(() => {
    if (!MAPBOX_TOKEN || MAPBOX_TOKEN === "your_token_here") return;
    geocodeHotspots(data.hotspots, MAPBOX_TOKEN).then(setCoords);
  }, []);

  const hotspots = useMemo(
    () =>
      data.hotspots.map((h) => ({
        ...h,
        lat: coords[h.id]?.lat ?? h.lat,
        lon: coords[h.id]?.lon ?? h.lon,
      })),
    [coords]
  );

  function toggleIntervention(hotspotId, ivId) {
    setFundedByHotspot((prev) => {
      const current = prev[hotspotId] || [];
      const next = current.includes(ivId) ? current.filter((id) => id !== ivId) : [...current, ivId];
      return { ...prev, [hotspotId]: next };
    });
  }

  function toggleIncludedOne(hotspotId) {
    setIncludedIds((prev) => {
      const next = new Set(prev);
      next.has(hotspotId) ? next.delete(hotspotId) : next.add(hotspotId);
      return next;
    });
  }

  function toggleIncludedAll() {
    const allIncluded = hotspots.every((h) => includedIds.has(h.id));
    setIncludedIds(allIncluded ? new Set() : new Set(hotspots.map((h) => h.id)));
  }

  function runOptimiser() {
    const pool = hotspots.filter((h) => includedIds.has(h.id));
    if (pool.length === 0) return;
    setIsOptimising(true);
    setTimeout(() => {
      setFundedByHotspot(optimiseAllocation(pool, data.interventions, budget, data.model.cap));
      setIsOptimising(false);
      setShowReport(true);
    }, 600);
  }

  const hasFunding = Object.values(fundedByHotspot).some((ids) => ids.length > 0);
  const includedHotspots = hotspots.filter((h) => includedIds.has(h.id));

  return (
    <div className="page">
      <header className="app-header">
        <div className="app-header-right">
          <button className={"topbar-btn" + (legendVisible ? " active" : "")} onClick={() => setLegendVisible((v) => !v)}>
            Legend
          </button>
          <div className="basemap-group">
            {BASEMAPS.map((b) => (
              <button
                key={b}
                className={"topbar-btn" + (basemap === b ? " active" : "")}
                onClick={() => setBasemap(b)}
              >
                {b[0].toUpperCase() + b.slice(1)}
              </button>
            ))}
          </div>
          <button className="topbar-btn" onClick={() => setDetectionOpen(true)}>Detection proof</button>
          <button className="topbar-btn" onClick={() => setSourcesOpen(true)}>Sources</button>
        </div>
      </header>

      <div className={"app" + (selectedId ? " with-detail" : "")}>
        <div className="sidebar">
          <LeftPanel
            data={data}
            hotspots={hotspots}
            selectedId={selectedId}
            onSelect={setSelectedId}
            budget={budget}
            onBudget={setBudget}
            fundedByHotspot={fundedByHotspot}
            onToggle={toggleIntervention}
            onRun={runOptimiser}
            isOptimising={isOptimising}
            hasFunding={hasFunding}
            onShowReport={() => setShowReport(true)}
            includedIds={includedIds}
            onToggleIncludedOne={toggleIncludedOne}
            onToggleIncludedAll={toggleIncludedAll}
          />
        </div>
        <div className="map-pane">
          <Map3D
            hotspots={hotspots}
            selectedId={selectedId}
            onSelect={setSelectedId}
            fundedByHotspot={fundedByHotspot}
            basemap={basemap}
            legendVisible={legendVisible}
          />
        </div>
        {selectedId && (
          <div className="detail-sidebar">
            <LocationDetail
              hotspot={hotspots.find((h) => h.id === selectedId)}
              interventions={data.interventions}
              fundedIds={fundedByHotspot[selectedId] || []}
            />
          </div>
        )}
      </div>

      {showReport && (
        <PlanReport
          hotspots={includedHotspots}
          interventions={data.interventions}
          fundedByHotspot={fundedByHotspot}
          budget={budget}
          cap={data.model.cap}
          onClose={() => setShowReport(false)}
        />
      )}

      {sourcesOpen && <SourcesPanel onClose={() => setSourcesOpen(false)} />}
      {detectionOpen && <DetectionProof onClose={() => setDetectionOpen(false)} />}
    </div>
  );
}
