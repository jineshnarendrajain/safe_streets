import { Check } from "lucide-react";

export default function CriteriaRow({ criteria, fundedIds, expandedId, onToggle }) {
  return (
    <div className="criteria-row">
      {criteria.map((c) => {
        const Icon = c.Icon;
        const isFunded = fundedIds.includes(c.fix);
        const isOpen = expandedId === c.id;
        return (
          <button
            key={c.id}
            className={"criterion-btn" + (isFunded ? " funded" : "") + (isOpen ? " open" : "")}
            onClick={() => onToggle(c.id)}
            title={c.label}
            aria-label={c.label}
            aria-expanded={isOpen}
          >
            <Icon size={18} />
            {isFunded && <Check size={11} className="criterion-check" />}
          </button>
        );
      })}
    </div>
  );
}
