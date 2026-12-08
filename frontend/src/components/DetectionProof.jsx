import detection from "../data/detection_results.json";

const BAND_CLASS = { Safe: "safe", "At-risk": "atrisk", Unsafe: "unsafe" };

export default function DetectionProof({ onClose }) {
  return (
    <div className="sources-backdrop" onClick={onClose}>
      <div className="sources-card detection-proof-card" onClick={(e) => e.stopPropagation()}>
        <div className="sources-header">
          <h2>The detection pipeline, in one view</h2>
          <button className="report-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <p className="sources-method">
          Street image → segmentation → the 9 safe-street criteria → a verdict. The tool ran this
          itself (see <code>detection/</code>) — these aren't hand-labeled.
        </p>

        <div className="detection-grid">
          {detection.samples.map((s) => (
            <div className="detection-card" key={s.id}>
              <img src={s.annotatedImage} alt={s.id} />
              <div className="detection-card-head">
                <span>{s.id.replace(/_/g, " ")}</span>
                <span className={"detection-badge " + BAND_CLASS[s.band]}>{s.band}</span>
              </div>
              <ul>
                {s.flagged.filter((f) => f.status === "fail").map((f) => (
                  <li key={f.id} className="fail">{f.detail}</li>
                ))}
                {s.flagged.filter((f) => f.status !== "fail").slice(0, 2).map((f) => (
                  <li key={f.id} className="needs_review">{f.detail}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="sources-method">{detection.note}</p>
      </div>
    </div>
  );
}
