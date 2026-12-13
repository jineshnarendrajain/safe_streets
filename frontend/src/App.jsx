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
import data from "./data/Bengaluru_safety_data.json";
import { useStore } from "./store.js";

export default function App() {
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

  // The 8 curated hotspots' seed lat/lon (data file) is the source of
  // truth, not live geocoding — a geocoder matching "Hosur Rd" instead of
  // the actual Veerasandra junction once put that pin 15km away in the
  // CBD. These are real, specific blackspots we've already placed; nothing
  // here calls out to Mapbox to re-locate them.
  const hotspots = data.hotspots;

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
