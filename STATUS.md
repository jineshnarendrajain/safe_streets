# Status — unattended build session (2026-12-09)

Worked the `CLAUDE_CODE_BRIEF.md` task list in priority order, committing
after each. All 5 tasks were attempted; 1–4 are done, 5 was deliberately
skipped per the brief ("only if 1–4 are done").

## What was built

**1. Detection module** (`detection/`) — pre-trained
`facebook/mask2former-swin-large-mapillary-vistas-semantic` segmentation →
a single-source-of-truth rulebook (`rulebook.py`) implementing all 9
safe-street criteria → Safe / At-risk / Unsafe verdict + per-criterion
scorecard. CPU-only, ~3s/image after the one-time ~900MB model download.
`signals.py` holds the segmentation→signal math, `segmentation.py` the model
wrapper — both reusable by a future live endpoint untouched.

**2. Batch JSON interface** — `detect.py` writes `outputs/results.json`
(signals + rulebook + verdict per image), the documented hand-off point for
swapping in a `POST image → verdict` FastAPI route later with no change to
`rulebook.py`/`signals.py`.

**3. Auto-populate the tool** — `detection/export_frontend.py` turns that
batch output into what the frontend reads: `frontend/src/data/
detection_results.json` (all 4 samples) and a `detection` block patched onto
the real "Veerasandra" hotspot in `Bengaluru_safety_data.json`, honestly
labeled `representative: true` (the photo isn't of that literal spot — see
`detection/input_images/SOURCES.md`). Wired into `Map3D.jsx`'s hover popup,
`LocationDetail.jsx`'s detail panel, and a new "Detection proof" modal
(`DetectionProof.jsx`) reachable from the header.

**4. The proof** — `blackspot_vendor_road` (no footpath, people walking in
traffic) reads **Unsafe**; `good_church_street` (raised footpath, bollard
separation) reads **Safe**, shown side by side in the new modal and in
`detection/outputs/comparison.png`. The pipeline discriminates.

## Calibration result

| Image | Score | Band |
|---|---|---|
| `blackspot_vendor_road` | 32.5 | **Unsafe** |
| `blackspot_brigade_road` | 68.0 | At-risk |
| `good_church_street_construction` | 72.0 | At-risk |
| `good_church_street` | 80.0 | **Safe** |

Full reasoning, cut-offs and the critical-fail cap rule are in
`detection/README.md`.

## Honest findings (not fabricated, not hidden)

- **Confirms the brief's prediction:** Mapillary Vistas reads cluttered
  Bengaluru scenes less cleanly than it would cleaner Western streets. On
  `blackspot_brigade_road`, a raised median gets picked up as "footpath" and
  "separation," which on raw weighted score would read At-risk rather than
  Unsafe — the pipeline only gets it right because of an added critical-fail
  cap (a people-in-carriageway fail caps the band), not because the base
  signals were clean. Documented in `detection/README.md`, not smoothed over.
- **A real false-positive mode:** `good_church_street_construction` (the
  same Tender SURE street, mid-redesign) reads At-risk because pedestrians
  on the pedestrianized, car-free carriageway get flagged by the
  "people-on-road" signal — the model can't yet distinguish a car-free
  street surface from an ordinary trafficked road. Needs OSM road-class
  context to fix properly; not attempted here.
- **Lighting and speed/lanes are structurally partial** for every image —
  daytime-only proxy and no OSM lookup in this POC, each marked
  `needs_review` with a fixed, honest note rather than guessed.
- **None of the 4 input images are photographed at the real blackspot
  coordinates** — representative Bengaluru street photography from
  Wikimedia Commons stands in, per the brief's explicit allowance. See
  `detection/input_images/SOURCES.md` for provenance/credit.

## What runs

- `python detection/detect.py --input detection/input_images --output
  detection/outputs` — end-to-end in ~12s on this machine (CPU, no GPU).
- `python detection/export_frontend.py` — regenerates the frontend's
  detection data/images from `outputs/results.json`.
- `cd frontend && npm run build` — clean, no errors.
- Dev-server smoke test: `GET /`, `/detection/comparison.png`,
  `/src/data/detection_results.json` all returned HTTP 200.

## Not verified

**No browser was available in this unattended session** (the Claude-in-Chrome
extension wasn't connected), so the new UI (detection badges, the popup
line, the "Detection proof" modal) was checked by production build + HTTP
smoke test only — not clicked through visually. Worth a manual click-through
before the demo.

## Skipped (not blocked — by priority, per the brief)

**Task 5, tool polish** (plan report refinement, include-in-budget filter,
citations) — the brief says only touch this once 1–4 are solid, and the
unattended time budget was fully spent getting detection right and wired in
honestly rather than polishing the existing planner UI. Nothing here is
broken; it's simply untouched.

## Next (next semester, per the brief's own scope note)

- Real blackspot photos (Mapillary/Street View API) in place of the
  representative set.
- OSM road-class/speed-limit lookup for criterion 8, and to fix the
  pedestrianized-street false positive above.
- The live `POST image/location → verdict` FastAPI endpoint
  (`detection/README.md` → "Going live").
- Hit-rate validation across the full 64-blackspot set, not just 4 images.
