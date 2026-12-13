import Cite from "./Cite.jsx";

export default function CriterionCard({ criterion, intervention, funded, disabledOverBudget, issuesCount, onFund }) {
  const Icon = criterion.Icon;

  if (!intervention) {
    return (
      <div className="criterion-card">
        <div className="criterion-card-head">
          <Icon size={14} />
          <span>{criterion.label}</span>
        </div>
        <p className="criterion-card-roadmap">
          No costed fix yet for this one — none of the 6 modelled interventions directly
          addresses it (roadmap).
        </p>
      </div>
    );
  }

  return (
    <div className="criterion-card">
      <div className="criterion-card-head">
        <Icon size={14} />
        <span>{criterion.label}</span>
      </div>
      <div className="criterion-card-fix">{intervention.label}</div>
      {issuesCount > 1 && (
        <p className="criterion-card-multi">Fixes {issuesCount} issues here</p>
      )}
      <div className="criterion-card-figs">
        <span className="pct">
          −{Math.round(intervention.crashReduction * 100)}%<Cite src="fhwa" />
        </span>
        <span className="cost">
          ₹{intervention.cost_cr} cr<Cite src="cost" />
        </span>
      </div>
      <button
        className={"criterion-fund-btn" + (funded ? " on" : "")}
        disabled={disabledOverBudget}
        onClick={onFund}
      >
        {funded ? "✓ Funded — tap to undo" : disabledOverBudget ? "Over budget" : "Fund this"}
      </button>
    </div>
  );
}
