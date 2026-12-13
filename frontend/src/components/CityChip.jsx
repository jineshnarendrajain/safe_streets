import { Info } from "lucide-react";

export default function CityChip({ cityStats, onInfo }) {
  return (
    <div className="city-chip">
      <span className="city-chip-text">
        <b>Bengaluru</b>
        <span className="dot">·</span>
        {cityStats.officialBlackspots} blackspots
        <span className="dot">·</span>
        {cityStats.pedestrianDeaths2023} pedestrian deaths (2023)
      </span>
      <button className="city-chip-info" onClick={onInfo} aria-label="About this data">
        <Info size={15} strokeWidth={2.25} />
      </button>
    </div>
  );
}
