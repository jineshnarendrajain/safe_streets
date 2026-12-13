import { X, ExternalLink, ScanSearch, MapPin, Hash, Percent, IndianRupee, AlertTriangle, TrendingDown } from "lucide-react";
import { SOURCES, METHOD_NOTE } from "../lib/sources.js";

const HONESTY_POINTS = [
  { icon: MapPin, text: "Coordinates are approximate — hand-placed at each named junction, not GPS-surveyed." },
  { icon: Hash, text: "Crash counts: exact for 3 of 8 spots; the rest are estimated (est.)." },
  { icon: Percent, text: "Effectiveness % is US (FHWA) data, not yet calibrated for Indian streets." },
  { icon: IndianRupee, text: "Costs are indicative; a BBMP Schedule of Rates pass is pending." },
  { icon: AlertTriangle, text: "On-map problem highlights are indicative zones, not a surveyed audit." },
  { icon: TrendingDown, text: "“Prevented” is a projected estimate from the model, not a guarantee of lives saved." },
];

export default function InfoPanel({ onClose, onOpenDetection }) {
  return (
    <div className="info-backdrop" onClick={onClose}>
      <div className="info-panel" onClick={(e) => e.stopPropagation()}>
        <div className="info-head">
          <h2>About this data</h2>
          <button className="info-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <ul className="info-honesty">
          {HONESTY_POINTS.map(({ icon: Icon, text }) => (
            <li key={text}>
              <Icon size={15} className="info-honesty-icon" />
              <span>{text}</span>
            </li>
          ))}
        </ul>

        <button className="info-detection-link" onClick={onOpenDetection}>
          <ScanSearch size={15} />
          See the detection pipeline, in one view
        </button>

        <h3>Sources</h3>
        <ol className="info-sources">
          {Object.values(SOURCES).map((s) => (
            <li key={s.n}>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.label}
                  <ExternalLink size={11} />
                </a>
              ) : (
                <span>{s.label}</span>
              )}
            </li>
          ))}
        </ol>

        <p className="info-method">{METHOD_NOTE}</p>
      </div>
    </div>
  );
}
