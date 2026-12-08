import { SOURCES, METHOD_NOTE } from "../lib/sources.js";

export default function SourcesPanel({ onClose }) {
  return (
    <div className="sources-backdrop" onClick={onClose}>
      <div className="sources-card" onClick={(e) => e.stopPropagation()}>
        <div className="sources-header">
          <h2>Sources &amp; method</h2>
          <button className="report-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <ol className="sources-list">
          {Object.values(SOURCES).map((s) => (
            <li key={s.n}>
              <span className="sources-n">[{s.n}]</span>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a>
              ) : (
                <span>{s.label}</span>
              )}
            </li>
          ))}
        </ol>

        <p className="sources-method">{METHOD_NOTE}</p>
        <p className="sources-method">Problem highlights on the map are illustrative overlays, not a surveyed audit.</p>
      </div>
    </div>
  );
}
