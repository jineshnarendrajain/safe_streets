import { Moon, Sunset, Satellite, Layers } from "lucide-react";
import { useStore } from "../store.js";

const BASEMAPS = [
  { id: "dusk", icon: Sunset, label: "Dusk" },
  { id: "night", icon: Moon, label: "Night" },
  { id: "satellite", icon: Satellite, label: "Satellite" },
];

export default function MapControls() {
  const basemap = useStore((s) => s.basemap);
  const setBasemap = useStore((s) => s.setBasemap);
  const legendVisible = useStore((s) => s.legendVisible);
  const setLegendVisible = useStore((s) => s.setLegendVisible);

  return (
    <div className="map-controls">
      <button
        className={"map-control-btn" + (legendVisible ? " active" : "")}
        onClick={() => setLegendVisible(!legendVisible)}
        title="Toggle legend"
        aria-label="Toggle legend"
      >
        <Layers size={16} />
      </button>
      <div className="map-controls-sep" />
      {BASEMAPS.map(({ id, icon: Icon, label }) => (
        <button
          key={id}
          className={"map-control-btn" + (basemap === id ? " active" : "")}
          onClick={() => setBasemap(id)}
          title={label}
          aria-label={label}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
