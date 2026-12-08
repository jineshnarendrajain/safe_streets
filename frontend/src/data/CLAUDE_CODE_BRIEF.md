# Claude Code — autonomous build brief (Safe Streets · ~1–2 hrs unattended)

You're working unattended for 1–2 hours. Work the tasks **in priority order**, commit after each, and if something blocks you, **note it in STATUS.md and move to the next task — don't stall.**

## Demo scope: prove the idea, don't scale it
This is a semester review, not the final (that's ~5–6 months out). Getting **one real location working end-to-end** — image → segmentation → rulebook → verdict shown on the map — is the goal. One clean working example beats a shaky batch. Build everything as reusable modules (batch / many-location / live is next-semester), but a single location proving the pipeline works is a complete success for this round.

## Project in one line
A proactive pedestrian-safety planning tool for Bengaluru: diagnose unsafe streets from **conditions** (street imagery + safe-street criteria), not crash data; turn each failure into a costed fix; prioritise on a budget.

## Direction that matters: the tool should run detection ITSELF
Build detection as a **reusable backend module the tool calls** — not a one-off script — so the tool diagnoses streets automatically. For this build, run it on a **batch** of locations to auto-populate the tool; **architect it so it can later run live per-location** (swap the batch input for an imagery API) without changing the tool. Keep the rulebook in **one module** used by both detection and the tool (single source of truth).

## What already exists
- A React + Vite + Mapbox planning tool (this repo) — 3D map, blackspots, budget optimiser, plan report.
- `bengaluru_safety_data.json` (hotspots + interventions) → `src/data/`.
- `DETECTION_BUILD_SPEC.md` — the model + full rulebook detail. Read it.

## Tasks, in priority order
**1. Detection module (highest value).** Per `DETECTION_BUILD_SPEC.md`: pre-trained Mapillary-Vistas segmentation → the rulebook (9 criteria → pass/fail) → a **safe / at-risk / unsafe** verdict + per-criterion scorecard. Build it as a clean module (`detection/`), runnable on a folder of images.
   - If `input_images/` has images, use them. If not, fetch 3–4 sample street images (Mapillary/Wikimedia) or use clear placeholders so the pipeline runs end-to-end; note that real blackspot images get swapped in.
   - Done when: it outputs an annotated image + a `results.json` scorecard per image + a safe-vs-unsafe summary.

**2. Expose it to the tool (one clean interface).** Prefer a **batch script that writes a JSON** the frontend reads (simple, works offline), structured so swapping to a small FastAPI endpoint (POST location/image → verdict) is trivial later. This is the decoupling that lets it go live in future.

**3. Auto-populate the tool.** Run detection on the batch (blackspots + sample streets) → write the verdicts + failed criteria into the tool's data so the **map shows auto-detected unsafe streets** with their reasons. This is "the tool does it by itself" for the demo zone.

**4. The proof.** For the demo this is simply: a location that IS a known BTP blackspot reads **unsafe**, and (if you have a good-street image) a known-good street reads **safe** — shown side by side. That's enough to prove the pipeline discriminates. Full hit-rate validation across all 64 blackspots is next-semester work; if a batch happens to run, report the overlap, but don't force it.

**5. Tool polish (only if 1–4 are done).** Refine the existing plan report, the include-in-budget filter, and citations. Refine — don't rebuild.

## The rulebook (embed — single source of truth)
| # | Criterion | Signal from segmentation | Pass cut-off (POC) | Source |
|---|---|---|---|---|
| 1 | Footpath present | sidewalk pixels in walkable zone | > ~3% of lower frame | IRC:103 / iRAP |
| 2 | Footpath width (proxy) | sidewalk pixel share | flag if very low | IRC:103 §6.1.5.2 |
| 3 | Not obstructed | vehicle/pole pixels on sidewalk | little/no overlap | IRC:103 |
| 4 | Separation from traffic | buffer (veg/curb/barrier) between sidewalk & road | buffer present | iRAP |
| 5 | Safe crossing | crosswalk-marking class near junction | marking present | iRAP / IRC |
| 6 | People not in carriageway | person pixels on road class | few/none | risk signal |
| 7 | Lighting | street-light/pole class (weak daytime proxy) | lights visible | IS 1944 — needs night imagery (partial) |
| 8 | Speed / lanes | NOT from image — OSM road class/limit | — | iRAP (map data) |
| 9 | Sight lines | parked vehicles blocking crossing | low clutter | iRAP |
Weighting: iRAP-style, speed/separation weigh most → 0–100 score → Safe / At-risk / Unsafe. Tune cut-offs until blackspot images read unsafe and good-street images read safe; document the final cut-offs.

## Handling low confidence (don't let it stall)
- **Judge from aggregate region area, not per-pixel certainty.** Each criterion passes/fails on how much sidewalk / road / buffer area is in the frame — robust even when individual pixels are uncertain. Don't gate a verdict on a per-pixel confidence number.
- **Three bands per criterion and per location:** pass, fail, and **needs-review** — use needs-review ONLY when the evidence is genuinely ambiguous. Never force a verdict the pixels don't support. "Needs-review" is a valid, honest output (triage, not an oracle), so route ambiguous cases there instead of guessing or crashing.
- **Calibrate on the comparison set.** Set cut-offs so they *separate* `blackspot_*` images (should read unsafe) from `good_*` images (should read safe). Relative separation matters more than absolute confidence scores.
- **Expect Indian-street uncertainty.** Mapillary Vistas is trained mostly on cleaner Western imagery, so it may be systematically less confident on cluttered Bengaluru streets. If that happens: note it in STATUS.md (it's a real finding, and the reason a human-in-the-loop layer exists), and try the fallback model. **Do not fabricate confidence or inflate a verdict to avoid a needs-review.**

## Guardrails (unattended work)
- Priority order; blocked → STATUS.md + move on. Commit after each task with a clear message.
- **No** force-push, **no** deleting existing work, **no** touching `.env`/secrets. Tokens via env only.
- CPU-only, laptop-friendly (no GPU). Label every estimate/representative value; **no fabricated results**.
- Finish with **STATUS.md**: what you built, what runs, what's blocked, what's next.

## Honest scope
POC: pre-trained model, a batch of images, some criteria partial (lighting/crossing), speed/lanes from map data. Not a finished city-wide result — the batch-to-live swap and calibration are next-semester work.
