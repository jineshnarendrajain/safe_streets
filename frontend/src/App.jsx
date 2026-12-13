import { useEffect, useMemo } from "react";
import data from "./data/Bengaluru_safety_data.json";
import Map3D from "./components/Map3D.jsx";
import CityChip from "./components/CityChip.jsx";
import SearchBar from "./components/SearchBar.jsx";
import InfoPanel from "./components/InfoPanel.jsx";
import MapControls from "./components/MapControls.jsx";
import LocationSheet from "./components/LocationSheet.jsx";
import BudgetPill from "./components/BudgetPill.jsx";
import FirstRunHint from "./components/FirstRunHint.jsx";
import DetectionProof from "./components/DetectionProof.jsx";
import PlanReport from "./components/PlanReport.jsx";
import { geocodeHotspots } from "./lib/geocode.js";
import { useStore } from "./store.js";

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

export default function App() {
  const coords = useStore((s) => s.coords);
  const setCoords = useStore((s) => s.setCoords);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const budget = useStore((s) => s.budget);
  const fundedByHotspot = useStore((s) => s.fundedByHotspot);
  const includedIds = useStore((s) => s.includedIds);
  const basemap = useStore((s) => s.basemap);
  const legendVisible = useStore((s) => s.legendVisible);
  const recenterTick = useStore((s) => s.recenterTick);
  const infoOpen = useStore((s) => s.infoOpen);
  const setInfoOpen = useStore((s) => s.setInfoOpen);
  const detectionOpen = useStore((s) => s.detectionOpen);
  const setDetectionOpen = useStore((s) => s.setDetectionOpen);
  const showReport = useStore((s) => s.showReport);
  const setShowReport = useStore((s) => s.setShowReport);

  // Geocode each hotspot by name once at startup (cached); seed lat/lon
  // renders immediately and is replaced if/when a better match comes back.
  useEffect(() => {
    if (!MAPBOX_TOKEN || MAPBOX_TOKEN === "your_token_here") return;
    geocodeHotspots(data.hotspots, MAPBOX_TOKEN).then(setCoords);
  }, [setCoords]);

  const hotspots = useMemo(
    () =>
      data.hotspots.map((h) => ({
        ...h,
        lat: coords[h.id]?.lat ?? h.lat,
        lon: coords[h.id]?.lon ?? h.lon,
      })),
    [coords]
  );

  const includedHotspots = hotspots.filter((h) => includedIds.has(h.id));

  return (
    <div className="page">
      <div className="map-shell">
        <Map3D
          hotspots={hotspots}
          selectedId={selectedId}
          onSelect={select}
          fundedByHotspot={fundedByHotspot}
          basemap={basemap}
          legendVisible={legendVisible}
          recenterTick={recenterTick}
        />
        <MapControls />
      </div>

      <CityChip cityStats={data.cityStats} onInfo={() => setInfoOpen(true)} />

      <SearchBar />

      <FirstRunHint />

      <LocationSheet />

      <BudgetPill />

      {infoOpen && (
        <InfoPanel
          onClose={() => setInfoOpen(false)}
          onOpenDetection={() => {
            setInfoOpen(false);
            setDetectionOpen(true);
          }}
        />
      )}

      {detectionOpen && <DetectionProof onClose={() => setDetectionOpen(false)} />}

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
    </div>
  );
}
