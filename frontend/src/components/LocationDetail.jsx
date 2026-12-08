import Cite from "./Cite.jsx";

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;
const TOKEN_MISSING = !MAPBOX_TOKEN || MAPBOX_TOKEN === "your_token_here";

function riskColor(hotspot, fundedIds) {
  if (fundedIds.length > 0) return "var(--funded)";
  if (hotspot.crashFatalities >= 11) return "var(--risk-high)";
  if (hotspot.crashFatalities >= 8) return "var(--risk-mid)";
  return "var(--risk-low)";
}

function staticMapUrl(hotspot) {
  return (
    `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/static/` +
    `pin-s+e00(${hotspot.lon},${hotspot.lat})/${hotspot.lon},${hotspot.lat},16.5,0/480x320@2x` +
    `?access_token=${MAPBOX_TOKEN}`
  );
}

export default function LocationDetail({ hotspot, interventions, fundedIds }) {
  const ranked = [...interventions].sort((a, b) => b.crashReduction - a.crashReduction);

  return (
    <div className="detail-pane">
      {!TOKEN_MISSING && (
        <img className="detail-img" src={staticMapUrl(hotspot)} alt={`${hotspot.name} satellite view`} />
      )}

      <h3>{hotspot.name}{hotspot.verify && <span className="verify-dot" title="location needs final verification" />}</h3>

      <div className="detail-row"><span>Division</span><b>{hotspot.division}</b></div>
      <div className="detail-row"><span>Road</span><b>{hotspot.road}</b></div>
      <div className="detail-row">
        <span>Crash fatalities (BTP blackspot ranking)</span>
        <b style={{ color: riskColor(hotspot, fundedIds) }}>
          {hotspot.crashFatalities}{hotspot.est ? " (est.)" : ""}<Cite src="btp" />
        </b>
      </div>
      {hotspot.fatalitySource && <p className="detection-note">{hotspot.fatalitySource}</p>}

      {hotspot.detection && (
        <>
          <h4>Auto-detected from street imagery<span className={"detection-badge " + hotspot.detection.band.toLowerCase().replace("-", "")}>{hotspot.detection.band}</span></h4>
          <ul className="fix-list detection-flags">
            {hotspot.detection.flagged.map((f) => (
              <li key={f.id} className={f.status}>
                <span>{f.detail}</span>
              </li>
            ))}
          </ul>
          <p className="detection-note">{hotspot.detection.note}</p>
        </>
      )}

      <h4>Recommended fixes</h4>
      <ul className="fix-list">
        {ranked.map((iv) => (
          <li key={iv.id} className={fundedIds.includes(iv.id) ? "funded" : ""}>
            <span>{fundedIds.includes(iv.id) ? "✓ " : ""}{iv.label}</span>
            <b>−{Math.round(iv.crashReduction * 100)}%<Cite src="fhwa" /></b>
          </li>
        ))}
      </ul>
    </div>
  );
}
