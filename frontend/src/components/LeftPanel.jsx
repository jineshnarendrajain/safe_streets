import { combinedReduction, costOf, preventedAt } from "../lib/plan.js";
import Cite from "./Cite.jsx";

function riskColor(h, fundedByHotspot) {
  if ((fundedByHotspot[h.id] || []).length > 0) return "var(--funded)";
  if (h.pedFatal_2021_23 >= 11) return "var(--risk-high)";
  if (h.pedFatal_2021_23 >= 8) return "var(--risk-mid)";
  return "var(--risk-low)";
}

export default function LeftPanel({
  data,
  hotspots,
  selectedId,
  onSelect,
  budget,
  onBudget,
  fundedByHotspot,
  onToggle,
  onRun,
  isOptimising,
  hasFunding,
  onShowReport,
  includedIds,
  onToggleIncludedOne,
  onToggleIncludedAll,
}) {
  const { interventions, model, cityStats } = data;
  const cap = model.cap;

  const allIncluded = hotspots.every((h) => includedIds.has(h.id));
  const includedHotspots = hotspots.filter((h) => includedIds.has(h.id));

  const totalCost = includedHotspots.reduce((s, h) => s + costOf(fundedByHotspot[h.id] || [], interventions), 0);
  const totalPrevented = includedHotspots.reduce((s, h) => s + preventedAt(h, fundedByHotspot[h.id] || [], interventions, cap), 0);
  const totalFatal = includedHotspots.reduce((s, h) => s + h.pedFatal_2021_23, 0);
  const cityRiskPct = totalFatal > 0 ? (totalPrevented / totalFatal) * 100 : 0;

  const selected = hotspots.find((h) => h.id === selectedId);
  const selFunded = selected ? fundedByHotspot[selected.id] || [] : [];
  const selReduction = selected ? combinedReduction(selFunded, interventions, cap) : 0;
  const selPrevented = selected ? selected.pedFatal_2021_23 * selReduction : 0;

  const overBudget = totalCost > budget;

  // Impact card is contextual: the selected location when one's picked, else city-wide.
  const impactPrevented = selected ? selPrevented : totalPrevented;
  const impactOf = selected ? selected.pedFatal_2021_23 : totalFatal;
  const impactRiskPct = selected ? selReduction * 100 : cityRiskPct;
  const impactEmpty = !selected && totalCost === 0;

  return (
    <div className="panel">
      <div className="brand">
        <div className="mark" />
        <div>
          <h1>Safe Streets Bengaluru</h1>
          <p>Pedestrian-safety budget planner</p>
        </div>
      </div>

      <div className="city-snapshot">
        <div className="cs-item">
          <b>{cityStats.pedestrianDeaths2023}</b>
          <span>pedestrian deaths, 2023<Cite src="ncrb" /></span>
        </div>
        <div className="cs-item">
          <b>{cityStats.ncrbRank}</b>
        </div>
        <div className="cs-item">
          <b>{cityStats.officialBlackspots}</b>
          <span>official blackspots<Cite src="btp" /></span>
        </div>
      </div>

      <div className="sec">
        <div className="head">
          <span className="lab">Locations</span>
          {selected && <button className="link" onClick={() => onSelect(null)}>city view</button>}
        </div>
        <label className="all">
          <input type="checkbox" checked={allIncluded} onChange={onToggleIncludedAll} />
          All
        </label>
        <div className="rows">
          {hotspots.map((h) => (
            <div
              key={h.id}
              role="button"
              tabIndex={0}
              className={"row" + (h.id === selectedId ? " sel" : "")}
              onClick={() => onSelect(h.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(h.id);
                }
              }}
            >
              <input
                type="checkbox"
                checked={includedIds.has(h.id)}
                onChange={() => onToggleIncludedOne(h.id)}
                onClick={(e) => e.stopPropagation()}
                title="Include in city-wide budget totals, impact numbers and the optimiser"
              />
              <span className="name">
                {h.name}
                {h.verify && <span className="verify-dot" title="location needs final verification" />}
              </span>
              <span className="dot" style={{ background: riskColor(h, fundedByHotspot) }} />
              <span className="fatal" style={{ color: riskColor(h, fundedByHotspot) }}>
                {h.pedFatal_2021_23}
                <Cite src="btp" />
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="sec budget">
        <div className="head"><span className="lab">Budget</span></div>
        <div className="val">
          <span className="now">₹{totalCost.toFixed(1)}</span>{" "}
          <span className="max">
            / ₹{budget.toFixed(1)} cr{overBudget && <span className="over-budget"> · over</span>}
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="15"
          step="0.5"
          value={budget}
          onChange={(e) => onBudget(Number(e.target.value))}
        />
        <button
          className={"run" + (isOptimising ? " pulsing" : "")}
          onClick={onRun}
          disabled={isOptimising || includedIds.size === 0}
        >
          {isOptimising ? "Optimising…" : "Run optimiser"}
        </button>
        <p className="run-cap">
          {includedIds.size === 0
            ? "Select at least one spot."
            : "Allocates the budget across included locations for the most fatalities prevented per rupee."}
        </p>
      </div>

      <div className="impact">
        <div className="ihead">
          <span className="ilab">Impact{selected ? ` — ${selected.name}` : ""}</span>
          {hasFunding && <button className="link" onClick={onShowReport}>view plan →</button>}
        </div>
        {impactEmpty ? (
          <p className="hint">Set a budget and run the optimiser to see a plan.</p>
        ) : (
          <div className="nums">
            <div className="metric prevented">
              <div className="n">{impactPrevented.toFixed(1)}</div>
              <div className="k">prevented · of {impactOf}</div>
            </div>
            <div className="metric risk">
              <div className="n">{Math.round(impactRiskPct)}%</div>
              <div className="k">risk reduced</div>
            </div>
          </div>
        )}
      </div>

      <div className="sec">
        <div className="head"><span className="lab">Interventions{selected ? ` — ${selected.name}` : ""}</span></div>
        {!selected && <p className="hint">Select a location to fund it manually.</p>}
        {selected && (
          <div className="iv">
            {interventions.map((iv) => {
              const funded = selFunded.includes(iv.id);
              const wouldExceed = !funded && totalCost + iv.cost_cr > budget;
              return (
                <button
                  key={iv.id}
                  className={"card" + (funded ? " on" : "") + (wouldExceed ? " disabled" : "")}
                  disabled={wouldExceed}
                  onClick={() => onToggle(selected.id, iv.id)}
                  title={iv.note}
                >
                  <div className="r1">
                    {funded && <span className="ck">✓</span>}
                    {iv.label}
                  </div>
                  <div className="r2">
                    <span className="pct">−{Math.round(iv.crashReduction * 100)}%<Cite src="fhwa" /></span>
                    <span className="cost">₹{iv.cost_cr} cr<Cite src="cost" /></span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
