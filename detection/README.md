# Detection — street imagery → safe/at-risk/unsafe verdict

A proof-of-concept pipeline: street photo → pre-trained semantic segmentation
→ the 9 safe-street criteria (`../frontend/src/data/safe-street-criteria.md`)
→ a pass/fail/needs-review scorecard → **Safe / At-risk / Unsafe**.

The model *names what it sees* (sidewalk, road, person, crossing, pole); the
rulebook *decides* safe or unsafe. No training — pre-trained weights only.

## Run

```
pip install -r requirements.txt
python detect.py --input input_images --output outputs
```

First run downloads `facebook/mask2former-swin-large-mapillary-vistas-semantic`
(~900 MB) from Hugging Face. CPU-only; ~3s/image after that on a laptop.

Outputs in `outputs/`:
- `<name>_annotated.png` — sidewalk tinted green, vehicles amber, pedestrians
  red, crossing markings blue.
- `<name>_scorecard.png` — per-criterion pass/fail/needs-review + the band.
- `results.json` — the same data as structured JSON (signals + rulebook +
  verdict per image) — this is the interface the frontend / a future API
  consumes (see "Going live" below).
- `comparison.png` — blackspot vs. good-street scores side by side, the proof
  figure for task 4 of the build brief.

## Architecture (single source of truth)

- `segmentation.py` — loads the model once, runs it on a `PIL.Image`, returns
  a per-pixel class map.
- `signals.py` — class map → the aggregate-area signals the rulebook needs
  (sidewalk share, buffer share, vehicle-on-footpath share, person-on-road
  share, crossing/lighting presence). Judges on **region area**, not
  per-pixel confidence, per the build brief.
- `rulebook.py` — **the one place** the 9 criteria, their cut-offs and
  weights live. `detect.py` (batch) imports it; a future FastAPI endpoint
  (`POST {image|location} → verdict`) would import the exact same module, so
  the tool and the detector never disagree.
- `detect.py` — the CLI: wires the above together, renders the overlays and
  `results.json`.

## The rulebook

Weights are re-derived from iRAP Star Rating logic, not chosen by feel —
**speed is iRAP's master variable** (a street is effectively 5-star for
pedestrians at ≤30 km/h regardless of other features, since the human body
tolerates ~30 km/h impacts; WHO/Rosén & Sander 2009: +1% mean speed → ~+4%
fatal crashes) and **separation is the mechanism that offsets speed risk**
when speed itself can't be lowered (`safe-street-criteria.md`: "Full physical
separation ... can offset speed") — so those two dominate. The rest follow
iRAP's pedestrian factsheet ordering (crossing > footpath presence > exposure
> obstruction > width > sight-lines), with lighting weighted to the
confidence of this POC's signal (a weak daytime proxy), not to lighting's
real-world importance at night. Full per-criterion rationale is in
`rulebook.py`'s `CRITERIA` (`weight_rationale` on each entry).

| # | Criterion | Signal | Weight | Source |
|---|---|---|---|---|
| 8 | Speed / lanes | **not assessed** — needs OSM road class/limit, not this image | 22 | iRAP |
| 4 | Separation from traffic | kerb/barrier/vegetation share of lower frame | 20 | iRAP |
| 5 | Safe crossing | crosswalk-marking pixels anywhere in frame | 14 | iRAP / IRC |
| 1 | Footpath present | sidewalk-class share of the lower frame | 13 | IRC:103 / iRAP |
| 6 | People not in carriageway | person pixels inside the road's column-zone — gated off on a pedestrian-priority/shared surface (`road_class`) | 11 | risk signal |
| 3 | Not obstructed | vehicle pixels inside the footpath's own column-zone | 8 | IRC:103 |
| 2 | Footpath width (proxy) | same share, higher = wider | 5 | IRC:103 §6.1.5.2 |
| 9 | Sight lines | vehicle clutter share of lower frame | 4 | iRAP |
| 7 | Lighting | street-light/pole pixels (daytime proxy — always partial) | 3 | IS 1944 |

Exact cut-offs and the pass/fail/needs-review bands are in `rulebook.py`
(`CUTOFFS`). Needs-review is a valid output — used whenever a criterion can't
honestly be read from one still frame (crossing markings and lighting, almost
always; obstruction, when there's no footpath to judge it on).

**Critical-fail cap:** a "people walking in the carriageway" fail caps the
band at *At-risk* even if other criteria pass, and forces *Unsafe* when
there's also no footpath at all — people already forced into traffic is the
primary pedestrian-death mechanism, so one lucky median strip elsewhere in
frame shouldn't read as "Safe." This is the one deliberate rule layered on
top of the plain weighted score.

## Calibration result (this comparison set)

| Image | Score | Band |
|---|---|---|
| `blackspot_vendor_road` | 35.5 | **Unsafe** |
| `blackspot_brigade_road` | 67.0 | At-risk |
| `good_church_street` | 72.5 | **Safe** |
| `good_church_street_construction` | 75.0 | **Safe** |

The blackspot set reads worse than the good-street set — the pipeline
discriminates, with daylight between the two groups (67 vs. 72.5), and the
iRAP-derived reweighting (above) barely moved these numbers (largest shift:
+3) since the critical-fail cap and the road-class gate were already doing
the real separating work, not the weight table. `blackspot_brigade_road`
doesn't clear into "Unsafe" on its own (there's some infrastructure in
frame; the danger is crowding, which the critical-fail cap catches instead)
— a documented limitation below, not tuned away.

## Honest scope — read before citing a number from this

- **Pre-trained model, 4 images, daytime only.** A POC, not a city-scale
  result. Mapillary Vistas is trained mostly on cleaner Western street
  imagery — expect it to be less confident on cluttered Bengaluru scenes
  (small sidewalks, informal vendors, mixed traffic). That's a real finding,
  not a bug to hide; it's the reason "needs-review" exists as a band at all.
- **None of the 4 images are photographed at the real BTP blackspot
  coordinates** in `Bengaluru_safety_data.json` — see `input_images/SOURCES.md`.
  They're representative Bengaluru street photography standing in for the
  real thing, as the build brief explicitly allows. Swapping in real
  blackspot photos later needs no pipeline change.
- **Lighting (7) and speed/lanes (8) are structurally partial.** Lighting is
  a weak daytime proxy (pole/street-light visibility, not lux); speed/lanes
  needs OSM road-class/limit data this POC doesn't fetch — it's always
  `needs_review` with a fixed, honest note, never fabricated.
- **A known false-positive mode, now gated:** pedestrians on a
  pedestrianized/traffic-calmed street surface used to get flagged by the
  "people in carriageway" signal, since the model has no way to tell a
  car-free street surface from an ordinary trafficked road from pixels
  alone. Fixed by gating criterion 6 on `road_class` (`rulebook.py`'s
  `CARRIAGEWAY`/`SHARED_SURFACE`) — on this POC, `road_class` is manual
  per-image metadata (`detect.py`'s `ROAD_CONTEXT`) standing in for what a
  live system would get from an OSM `highway=*` lookup by geolocation, since
  none of these 4 images carry real coordinates. **Still a real limitation:**
  that metadata is hand-supplied here, not looked up — the live system needs
  the actual OSM call before this gate can run unsupervised.
- **Column-zone proxies (obstruction, people-on-road) are an aggregate-area
  heuristic**, not precise geometric overlap — matches the build brief's
  explicit instruction to judge by region area, not per-pixel certainty, but
  it means a vehicle elsewhere in frame, far from the actual footpath, won't
  be miscounted — the trade-off is coarser localisation.
- **Full hit-rate validation across many blackspots is next-semester work**
  (see `CLAUDE_CODE_BRIEF.md`). This is 4 images proving the pipeline
  discriminates, not a calibrated detector.

## Going live (next semester)

Swap the batch loop in `detect.py` for a `POST {lat, lon} or {image} →
verdict` FastAPI endpoint that calls `segmentation.segment()` +
`rulebook.apply_rulebook()` on one image fetched from an imagery API
(Mapillary/Street View) instead of a folder — `signals.py` and `rulebook.py`
don't change at all, which is the point of keeping them separate from the
CLI wrapper. The one new input, `road_class`, would come from an OSM
`highway=*` lookup at `{lat, lon}` instead of `detect.py`'s hand-supplied
`ROAD_CONTEXT` dict — same `apply_rulebook(signals, road_class=...)` call.
