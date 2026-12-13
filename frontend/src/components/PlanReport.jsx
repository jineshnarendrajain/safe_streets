import { planReport } from "../lib/plan.js";
import { SOURCES } from "../lib/sources.js";
import Cite from "./Cite.jsx";

export default function PlanReport({ hotspots, interventions, fundedByHotspot, budget, cap, onClose }) {
  const { locations, totals } = planReport(hotspots, interventions, fundedByHotspot, budget, cap);

  return (
    <div className="report-backdrop" onClick={onClose}>
      <div className="report-card" onClick={(e) => e.stopPropagation()}>
        <div className="report-header">
          <h2>Recommended plan</h2>
          <button className="report-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <p className="report-sub">
          Budget ₹{budget.toFixed(1)} cr · greedy best-value allocation over the risk data — not a predictive model
        </p>

        {locations.length === 0 ? (
          <p className="hint">No interventions funded yet — run the optimiser or fund a location manually.</p>
        ) : (
          <>
            <div className="report-hero">
              <div className="metric prevented">
                <div className="num">{Math.round(totals.prevented)}</div>
                <div className="lab">projected fatal incidents prevented</div>
                <div className="sub">of {totals.totalFatal} (BTP blackspot ranking)<Cite src="btp" /></div>
              </div>
              <div className="metric">
                <div className="num">₹{totals.cost.toFixed(1)}cr</div>
                <div className="lab">investment</div>
              </div>
              <div className="metric">
                <div className="num">{Math.round(totals.riskCutPct)}%</div>
                <div className="lab">risk reduced</div>
              </div>
              <div className="metric">
                <div className="num">{locations.length}</div>
                <div className="lab">blackspots funded</div>
              </div>
            </div>

            <div className="report-list">
              {locations.map(({ hotspot, funded, cost, reduction, prevented, rationale }) => (
                <details className="loc-row-wrap" key={hotspot.id}>
                  <summary className="loc-row">
                    <span className="name">
                      <span className="chevron">▸</span>
                      {hotspot.name}
                    </span>
                    <span className="figs">
                      ₹{cost.toFixed(2)}cr · {prevented.toFixed(1)} prevented · {Math.round(reduction * 100)}%
                    </span>
                  </summary>
                  <div className="loc-detail">
                    {funded.map((iv) => (
                      <div className="line" key={iv.id}>
                        <span>{iv.label}</span>
                        <span>₹{iv.cost_cr} cr</span>
                      </div>
                    ))}
                    <p className="rationale">{rationale}</p>
                  </div>
                </details>
              ))}
            </div>
          </>
        )}

        <div className="report-footnotes">
          {[SOURCES.btp, SOURCES.fhwa, SOURCES.cost].map((s) => (
            <p key={s.n}>[{s.n}] {s.label}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
