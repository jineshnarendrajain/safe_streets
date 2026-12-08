# Safe-Street Criteria — the proactive diagnosis & metrics library

The backbone of the thesis. One list that is, at the same time: the **diagnosis checklist** (how we find danger), the **metrics library** (what "safe by design" means, measurably), the **design brief** (what a fix must achieve), and the **validation basis** (what we check crash data against). Pedestrian-first, v1.

## Why this method — proactive, not reactive
Road safety has two paradigms:
- **Reactive / blackspot:** find danger from recorded crashes. The problem we hit: data is fatal-only, underreported, and it waits for people to die ("tombstone" method).
- **Proactive / condition-based:** assess the street's *inherent* danger from its physical features, whether or not a crash is recorded there. This is the **iRAP Star Rating** approach, and it is the methodologically stronger one.

We adopt the proactive approach. **It does not need injury data** — that dissolves our core data gap. Crash/fatality data flips role: from our *diagnosis* to our *validation* ("do the streets our criteria flag as unsafe match where people actually die?" — and it catches dangerous places the crash record would miss).

**The master variable is speed.** Per iRAP, a street is 5-star for pedestrians at ≤30 km/h regardless of other features, because the human body tolerates ~30 km/h impacts; risk climbs steeply above it (Rosén & Sander; WHO: +1% mean speed → ~+4% fatal crashes). Full physical separation (footpath + barrier + grade-separated crossing) can offset speed. Everything below sits inside this logic.

## The criteria (pedestrian, v1)

| # | Criterion (a safe street has…) | Measurable threshold | Source | How we measure it | Fix if it fails |
|---|---|---|---|---|---|
| 1 | **A continuous footpath** | present on both sides, no gaps | IRC:103-2012; iRAP "along" | SVI + segmentation; OSM | Build/connect footpath |
| 2 | **Adequate clear width** | ≥1.8 m residential · ≥2.5 m commercial · ≥4.0 m high-intensity | IRC:103-2012 §6.1.5.2 | SVI + segmentation | Widen footpath |
| 3 | **Unobstructed, walkable surface** | clear of encroachment, parking, utilities, even surface | IRC:103-2012 §6.1.10.2 | SVI + segmentation | Clear/repair; relocate to furniture zone |
| 4 | **Separation from fast traffic** | kerb/buffer/barrier between footpath and carriageway | iRAP (separation offsets speed risk) | SVI + segmentation | Add buffer/median/barrier |
| 5 | **Safe crossings at desire lines** | controlled crossing at junctions, bus stops, generators; refuge island on multi-lane roads | iRAP "crossing"; IRC:103 | OSM + SVI | Add signalised/raised crossing, refuge |
| 6 | **Low vehicle speed where people mix** | operating speed ≤30 km/h in pedestrian areas | iRAP; Rosén & Sander; WHO | speed-limit/road-class data; GPS | Traffic calming, raised crossings |
| 7 | **Few lanes to cross** | minimise crossing exposure; refuge if >1 lane each way | iRAP (lanes) | OSM + SVI | Road diet, median refuge |
| 8 | **Adequate lighting** | ≥15 lux arterial / ≥8 lux secondary-shopping (service mean) | IS 1944 (Table 1) | night SVI; lighting GIS | Add/upgrade street lighting |
| 9 | **Clear sight lines at crossings** | no parking/obstruction blocking visibility | iRAP (sight distance) | SVI + segmentation | Remove parking, daylighting |

*Exposure note:* pedestrian **volume** isn't a safety criterion but a **weighting** — a failing criterion on a high-footfall street is higher priority. Volume data is scarce in India; treat it as a known limitation and approximate (land use, bus stops, POIs) rather than claim precision.

## How it works, end to end
1. **Measure** every street segment against criteria 1–9 (street imagery + segmentation + OSM/GIS).
2. **Score / star-rate** each segment (iRAP-style composite, or a per-criterion pass/fail).
3. **Flag failures** → a proactive risk map — built *without* needing injury data.
4. **Validate** the flags against the fatality data we do have (BTP blackspots) → proves the method and shows what the crash record missed.
5. **Prescribe** → each failed criterion maps to a specific intervention with a target metric (the design brief), then prioritised + budgeted by the tool.

## Data sources to measure the conditions
- **Street imagery:** Mapillary / Google Street View → the model's "eyes."
- **Semantic segmentation:** Cityscapes, Mapillary Vistas → extract footpath, kerb, crossing, pole, tree, lighting, etc.
- **OSM / GIS:** road network, footpaths, crossings, lanes, lighting infrastructure.
- **Speed / road class:** limits, road hierarchy; GPS/probe speed where available.
- **Context:** satellite land use, POIs/bus stops as an exposure proxy.

## Why this is the thesis spine
The same nine criteria are the diagnosis, the metrics, the brief, and the validation — and they are what turns an AI *reading* of a street into an architectural *prescription*. This is the contribution: a measurable, evidence-based bridge from "this street is dangerous" to "here is exactly what, by how much, must change."

## Sources
- iRAP Star Rating methodology & pedestrian factors — [iRAP](https://irap.org/?p=30531) · [pedestrian factsheet](https://www.southnorfolkandbroadland.gov.uk/asset-library/imported-assets/cd-8.25-irap-factsheet-7.pdf)
- IRC:103-2012, *Guidelines for Pedestrian Facilities* — [full text](https://law.resource.org/pub/in/bis/irc/irc.gov.in.103.2012.pdf) · [ITDP summary](https://www.itdp.in/wp-content/uploads/2014/04/11.-Footpath-Design_Handout.pdf)
- IS 1944, *Code of practice for lighting of public thoroughfares* — [text](https://law.resource.org/pub/in/bis/S05/is.1944.1-2.1970.pdf)
- Speed–fatality: Rosén & Sander (2009); WHO road-safety guidance (see `literature-and-background.md`)
- Pedestrian LOS / walkability basis: NYC PLOS, NACTO (to be added in detail)

*v1 — pedestrian, Bengaluru context.*
