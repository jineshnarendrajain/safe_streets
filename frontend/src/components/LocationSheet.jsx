import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import data from "../data/Bengaluru_safety_data.json";
import { useStore } from "../store.js";
import { costOf, statusOf } from "../lib/plan.js";
import { CRITERIA_BY_ID } from "../lib/criteria.js";
import CriteriaRow from "./CriteriaRow.jsx";
import CriterionCard from "./CriterionCard.jsx";

const STATUS_LABEL = { unsafe: "Unsafe", "at-risk": "At-risk", safe: "Safe", funded: "Funded" };

const interventionsById = Object.fromEntries(data.interventions.map((iv) => [iv.id, iv]));

export default function LocationSheet() {
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const fundedByHotspot = useStore((s) => s.fundedByHotspot);
  const toggleIntervention = useStore((s) => s.toggleIntervention);
  const budget = useStore((s) => s.budget);

  const [expandedId, setExpandedId] = useState(null);
  const dragRef = useRef({ startY: 0, dragging: false });
  const [dragY, setDragY] = useState(0);

  const hotspot = data.hotspots.find((h) => h.id === selectedId);

  // Reset per-sheet UI state whenever the selected pin changes.
  useEffect(() => {
    setExpandedId(null);
    setDragY(0);
  }, [selectedId]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") select(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [select]);

  if (!hotspot) return null;

  const fundedIds = fundedByHotspot[hotspot.id] || [];
  const status = statusOf(hotspot, fundedIds.length > 0);

  const totalCost = data.hotspots.reduce(
    (s, h) => s + costOf(fundedByHotspot[h.id] || [], data.interventions),
    0
  );

  const failingCriteria = hotspot.detection
    ? hotspot.detection.flagged
        .filter((f) => f.status === "fail")
        .map((f) => CRITERIA_BY_ID[f.id])
        .filter(Boolean)
    : [];

  const expandedCriterion = expandedId ? CRITERIA_BY_ID[expandedId] : null;
  const expandedIntervention = expandedCriterion ? interventionsById[expandedCriterion.fix] : null;
  const expandedFunded = expandedIntervention ? fundedIds.includes(expandedIntervention.id) : false;
  const expandedOverBudget =
    expandedIntervention && !expandedFunded && totalCost + expandedIntervention.cost_cr > budget;
  const expandedIssuesCount = expandedIntervention
    ? failingCriteria.filter((c) => c.fix === expandedIntervention.id).length
    : 0;

  function fund(ivId) {
    toggleIntervention(hotspot.id, ivId);
  }

  function handlePointerDown(e) {
    dragRef.current = { startY: e.clientY, dragging: true };
    e.target.setPointerCapture(e.pointerId);
  }
  function handlePointerMove(e) {
    if (!dragRef.current.dragging) return;
    setDragY(Math.max(0, e.clientY - dragRef.current.startY));
  }
  function handlePointerUp() {
    dragRef.current.dragging = false;
    setDragY((y) => {
      if (y > 70) {
        select(null);
        return 0;
      }
      return 0;
    });
  }

  return (
    <div
      className="location-sheet"
      style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}
    >
      <div
        className="sheet-handle-area"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div className="sheet-handle" />
      </div>

      <button className="sheet-close" onClick={() => select(null)} aria-label="Close">
        <X size={18} />
      </button>

      <div className="sheet-header">
        <h2>
          {hotspot.name}
          {hotspot.verify && <span className="verify-dot" title="location needs final verification" />}
        </h2>
        <p className="sheet-sub">
          {hotspot.road} · {hotspot.division}
        </p>
        <div className="sheet-stats">
          <span className={"sheet-chip sheet-chip-" + status}>
            {hotspot.detection?.score != null ? `${hotspot.detection.score}/100` : STATUS_LABEL[status]}
          </span>
          <span className="sheet-fatal">
            {hotspot.crashFatalities}
            {hotspot.est ? " est." : ""} fatalities
          </span>
        </div>
      </div>

      <div className="sheet-body">
        {hotspot.detection ? (
          failingCriteria.length > 0 ? (
            <>
              <CriteriaRow
                criteria={failingCriteria}
                fundedIds={fundedIds}
                expandedId={expandedId}
                onToggle={(id) => setExpandedId((cur) => (cur === id ? null : id))}
              />
              {expandedCriterion && (
                <CriterionCard
                  criterion={expandedCriterion}
                  intervention={expandedIntervention}
                  funded={expandedFunded}
                  disabledOverBudget={expandedOverBudget}
                  issuesCount={expandedIssuesCount}
                  onFund={() => fund(expandedIntervention.id)}
                />
              )}
              <p className="sheet-honesty">Indicative problem zones — not a surveyed audit.</p>
            </>
          ) : (
            <p className="sheet-hint">No failing criteria flagged from this spot's street imagery.</p>
          )
        ) : (
          <>
            <p className="sheet-hint">
              No street-level read for this spot yet — the fixes below are general best practice
              for this blackspot, not a diagnosed cause.
            </p>
            <div className="sheet-fixes">
              {[...data.interventions]
                .sort((a, b) => b.crashReduction - a.crashReduction)
                .map((iv) => {
                  const funded = fundedIds.includes(iv.id);
                  const wouldExceed = !funded && totalCost + iv.cost_cr > budget;
                  return (
                    <button
                      key={iv.id}
                      className={"sheet-fix-row" + (funded ? " on" : "") + (wouldExceed ? " disabled" : "")}
                      disabled={wouldExceed}
                      onClick={() => fund(iv.id)}
                    >
                      <span className="sheet-fix-label">
                        {funded && "✓ "}
                        {iv.label}
                      </span>
                      <span className="sheet-fix-figs">
                        −{Math.round(iv.crashReduction * 100)}% · ₹{iv.cost_cr} cr
                      </span>
                    </button>
                  );
                })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
