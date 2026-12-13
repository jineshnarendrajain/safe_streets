import { useState } from "react";
import { ChevronUp, ChevronDown, AlertTriangle, Sparkles } from "lucide-react";
import data from "../data/Bengaluru_safety_data.json";
import { useStore } from "../store.js";
import { costOf, preventedAt } from "../lib/plan.js";
import { useEasedNumber } from "../lib/useEasedNumber.js";

const BUDGET_MIN = 0;
const BUDGET_MAX = 15;
const BUDGET_STEP = 0.5;

export default function BudgetPill() {
  const budget = useStore((s) => s.budget);
  const setBudget = useStore((s) => s.setBudget);
  const fundedByHotspot = useStore((s) => s.fundedByHotspot);
  const isOptimising = useStore((s) => s.isOptimising);
  const runOptimiser = useStore((s) => s.runOptimiser);
  const sheetOpen = useStore((s) => !!s.selectedId);

  const [open, setOpen] = useState(false);

  // City-wide aggregate — same scoring (combinedReduction, cap 0.90) summed
  // across every hotspot, regardless of which are selected on the map.
  const totalCost = data.hotspots.reduce(
    (s, h) => s + costOf(fundedByHotspot[h.id] || [], data.interventions),
    0
  );
  const totalPrevented = data.hotspots.reduce(
    (s, h) => s + preventedAt(h, fundedByHotspot[h.id] || [], data.interventions, data.model.cap),
    0
  );
  const totalFatal = data.hotspots.reduce((s, h) => s + h.crashFatalities, 0);
  const riskCutPct = totalFatal > 0 ? (totalPrevented / totalFatal) * 100 : 0;
  const overBudget = totalCost > budget;

  const costEased = useEasedNumber(totalCost);
  const preventedEased = useEasedNumber(totalPrevented);
  const riskEased = useEasedNumber(riskCutPct);

  return (
    <div
      className={
        "budget-pill" +
        (open ? " open" : "") +
        (overBudget ? " over" : "") +
        (sheetOpen ? " sheet-open" : "")
      }
    >
      <button className="budget-pill-summary" onClick={() => setOpen((v) => !v)}>
        {overBudget && <AlertTriangle size={14} className="budget-warn-icon" />}
        <span className="budget-pill-figs">
          ₹{costEased.toFixed(1)} cr · {preventedEased.toFixed(1)} prevented · {Math.round(riskEased)}% risk ↓
        </span>
        {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>

      {open && (
        <div className="budget-pill-body">
          <div className="budget-stats">
            <div className="budget-stat">
              <span className="n">₹{totalCost.toFixed(1)}</span>
              <span className="k">cr committed</span>
            </div>
            <div className="budget-stat prevented">
              <span className="n">{totalPrevented.toFixed(1)}</span>
              <span className="k">projected fatal incidents prevented</span>
            </div>
            <div className={"budget-stat" + (overBudget ? " over" : "")}>
              <span className="n">{Math.round(riskCutPct)}%</span>
              <span className="k">risk cut</span>
            </div>
          </div>

          {overBudget && (
            <p className="budget-warn-text">
              Funded fixes cost ₹{totalCost.toFixed(1)} cr — over the ₹{budget.toFixed(1)} cr budget
              below. Nothing was unfunded automatically; raise the budget or unfund something.
            </p>
          )}

          <div className="budget-slider-row">
            <span>Budget</span>
            <span className="budget-slider-value">₹{budget.toFixed(1)} cr</span>
          </div>
          <input
            type="range"
            min={BUDGET_MIN}
            max={BUDGET_MAX}
            step={BUDGET_STEP}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
          />

          <button
            className={"budget-auto-btn" + (isOptimising ? " pulsing" : "")}
            onClick={() => runOptimiser(data.hotspots)}
            disabled={isOptimising}
          >
            <Sparkles size={15} />
            {isOptimising ? "Optimising…" : "Auto-allocate best value"}
          </button>
        </div>
      )}
    </div>
  );
}
