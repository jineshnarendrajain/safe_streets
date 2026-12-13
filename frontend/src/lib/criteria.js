// Maps the 9 safe-street criteria (see src/data/CLAUDE_CODE_BRIEF.md's
// rulebook table) to a label, an icon, and the one intervention from the
// real data/interventions list that most directly addresses it. This
// criterion->fix pairing is our own editorial simplification for the UI
// (there are 9 criteria but only 6 interventions in the data) — it is not
// itself a data field, so it carries no invented numbers: the %/cost shown
// for a matched fix always comes straight from data.interventions.
import { Footprints, ArrowLeftRight, Construction, SeparatorVertical, Milestone, PersonStanding, Lightbulb, Gauge, Eye } from "lucide-react";

export const CRITERIA_META = [
  { id: "footpath_present", label: "Footpath", Icon: Footprints, fix: "foot" },
  { id: "footpath_width", label: "Width", Icon: ArrowLeftRight, fix: "foot" },
  { id: "not_obstructed", label: "Obstruction", Icon: Construction, fix: "foot" },
  { id: "separation", label: "Separation", Icon: SeparatorVertical, fix: "median" },
  { id: "safe_crossing", label: "Crossing", Icon: Milestone, fix: "signal" },
  { id: "people_on_road", label: "Pedestrians on road", Icon: PersonStanding, fix: "table" },
  { id: "lighting", label: "Lighting", Icon: Lightbulb, fix: "light" },
  { id: "speed_lanes", label: "Speed & lanes", Icon: Gauge, fix: "table" },
  { id: "sight_lines", label: "Sight lines", Icon: Eye, fix: "grade" },
];

export const CRITERIA_BY_ID = Object.fromEntries(CRITERIA_META.map((c) => [c.id, c]));
