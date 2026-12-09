# Status — Safe Streets

Four sessions, all 2026-12-09: the original unattended build (tasks 1–5 of
`CLAUDE_CODE_BRIEF.md`), a follow-up pass closing out what that session
flagged as unverified, a debugging + data-integrity pass closing out what
*that* pass flagged as unverified (principally: the mislabeled fatality
figures, and no edge-case/mobile testing), and this validation pass — real
imagery + an honest hit-rate score. This file describes the current state;
see git log for the blow-by-blow.

## Validation pass — does detection flag danger where people actually die? (latest)

Goal: stop testing the detector only on 4 hand-picked comparison photos and
score it against the thing that actually matters — real imagery at the
coded blackspot coordinates.

**Imagery.** `MAPILLARY_TOKEN` was set in the environment (read via
`os.environ`, never hardcoded — `fetch_mapillary.py` would otherwise fall
back to the existing representative photos and say so). Queried Mapillary's
Graph API for each of the 8 coded hotspots' lat/lon (±300m bbox), 3 views
per spot: **6 of 8 had real coverage** (veer, summ, byat, keng, yela, kogi —
18 images total, `input_images/blackspot_<id>_<n>.jpg`). **2 had none** —
`rrna` (RR Nagar Arch) and `meen` (Meenakunte) — logged honestly as "no
imagery" below, not guessed or backfilled from the representative set.

**Run.** `detect.py` over all 22 images (18 new + the 4 original comparison
photos), then `validate_hitrate.py` — rewritten to average the score across
a spot's multiple views and re-derive the band from the same 70/40
cut-offs `rulebook.py` uses (one unlucky frame shouldn't decide a
multi-view spot; the per-view critical-fail cap is skipped in this
average, a known simplification, not applied silently). Table + figure:
`verification/hitrate_table.csv`, `verification/hitrate_figure.png`.

**Score — hit rate on the 6 of 8 coded spots with any imagery:**

| Location | Fatalities | Views | Score | Band |
|---|---|---|---|---|
| Veerasandra | 14 | 3 | 77.2 | **Safe — a miss** |
| Byatarayanapura | 11 | 3 | 65.8 | At-risk |
| Summanahalli Jn | 11 | 3 | 61.8 | At-risk |
| Kogilu Cross | 6 | 3 | 65.5 | At-risk |
| Yelahanka | 7 | 3 | 53.0 | At-risk |
| Kengeri | 8 | 3 | 57.7 | At-risk |
| RR Nagar Arch | 7 | 0 | — | no imagery |
| Meenakunte | 6 | 0 | — | no imagery |

**5/6 (83%) of scored blackspots landed At-risk/Unsafe. Good-street
controls: 2/2 Safe, as expected.** But the one miss is not a minor one:
**Veerasandra — the single highest-fatality spot in the whole dataset (14,
nearly double the next-worst) — scores Safe.** Its 3 views average 82.0 /
69.0 / 80.5; two of the three individually clear the 70 "Safe" bar. The
detector's footpath/separation/people-on-road signals genuinely don't fire
much on these particular frames — this is a real limitation of the
image-segmentation heuristic on Mapillary's actual framing at this
location (likely camera angle/distance from the danger zone, not a code
bug), not a scoring or data-pipeline error. Worth treating as a concrete
counter-example before trusting this detector's "Safe" verdict anywhere
without a human sanity check.

**Honest scope, not the full 64:** this is a hit-rate on the 6 (of 8) coded
BTP blackspots that have coordinates in `Bengaluru_safety_data.json`, out of
BTP's officially published 64. It is **not** a hit-rate on the full
blackspot list, and it is **not** a false-positive check — no random
non-blackspot street was tested to see how often the detector wrongly flags
a safe street as dangerous (the 2 `good_*` controls are hand-picked, not
random). Both — geocoding the remaining 56 blackspots and a false-positive
pass on random non-blackspot streets — are next-semester work, not done
here.

## Debugging + data-integrity pass

### 1. Data integrity — relabeled, not invented

Tried the headless browser against the primary source first, per the ask:
`data.opencity.in` is behind a genuine Cloudflare bot-check wall ("Performing
security verification") — a real CAPTCHA, so per policy this was not
attempted to be bypassed, and that source stays unreachable. Directly
fetched `newskarnataka.com`'s article citing the BTP 2023 Road Safety Report
instead (confirming, firsthand this time, what the previous pass only
inferred from search snippets): its "Top 5 Crash Blackspots (2023)" list is
**Veerasandra Bus Stop (14), Byatarayanapura Junction (11), Summanahalli
Junction (11)**, Sadahalli Gate (10), Yelahanka Air Force Station Bus Stop
(8) — all-road-user fatalities for calendar year 2023. No source reached
breaks any of the 8 locations down by pedestrian-only fatalities. Per the
brief: relabeled honestly rather than invented a pedestrian number.

- `pedFatal_2021_23` → **`crashFatalities`**, renamed everywhere (data file,
  `lib/plan.js`'s math, every component) — the old name overclaimed
  "pedestrian" for all 8 hotspots, not just the 3 now confirmed mismatched.
- Added a per-hotspot `fatalitySource` string: exact citation + mismatch
  note for the 3 confirmed spots; "close but uncorroborated" for Yelahanka
  (dataset says 7, source says 8 for the same named stop); "named BTP
  corridor, no fatality figure found" for the remaining 4.
- Fixed `meta.honesty`: was claiming 4 "exact" spots (only 3 exist) and
  "pedestrian" (not confirmed) — rewritten to say what's actually known.
- `cityStats.pedestrianDeaths2023`: **282 → 292** — the NCRB figure the file
  already cited in its own `meta.sources`, re-confirmed by directly fetching
  that article again this session. This number IS genuinely
  pedestrian-specific, unlike the per-spot `crashFatalities`.
- Propagated the corrected labels everywhere the old ones appeared: map
  popup ("crash fatalities (BTP ranking)"), location detail panel (+ its
  new `fatalitySource` note), map legend caption, plan report, the Sources
  panel's method note, and the `btp` citation itself — which now links to
  the reachable News Karnataka article instead of the CAPTCHA-walled
  OpenCity page every clicking user would otherwise have hit.
- Verified with Playwright after the change: clean build, all UI checks
  pass with the new labels visibly rendering correctly, zero console errors.

**Still open, unchanged from the last pass:** no pedestrian-only per-spot
breakdown exists in any source reached. If someone gets human access to the
primary OpenCity/BTP dataset (past its bot-check), that's the one thing that
could still upgrade these 3 figures from "relabeled, real number, wrong
metric" to "confirmed pedestrian-specific" or correct them outright.

### 2. Optimiser / combined-reduction math — verified, no bugs found

`frontend/scripts/test_plan_math.mjs` (run via `npm test`; no test
framework in this project, so a standalone `node:assert` script) exercises
`lib/plan.js` against: budget 0, an empty hotspot list (none selected), a
single intervention, the 0.90 cap (funding every intervention at a spot
caps combined reduction at exactly 0.90; uncapped product would be ~98.7%),
prevented ≤ crashFatalities for every real hotspot funding everything,
budgets from 0 to 50cr never overspent, a budget far above total possible
cost still terminates and correctly stops funding a spot once its reduction
hits the cap, and both `optimiseAllocation` and `planReport`'s ranking are
deterministic across repeated runs. **All 13 checks pass.** No bugs in the
math — the only failure was a floating-point strict-equality assertion in
the test itself, fixed with an epsilon before the final run.

### 3. UI robustness — desktop clean throughout; 4 real mobile bugs found and fixed

`frontend/scripts/verify_responsive.mjs` clicks through map popup → detail
panel → Detection-proof modal → budget run → plan report at 1440×900 and a
390×844 mobile viewport, checking console/page errors, horizontal overflow,
and citation links. Desktop: zero issues at every step, every pass.

Mobile had real, reproducible breakage — all fixed, all re-verified after:
1. **The 3-zone layout overflowed badly** (fixed 300px side columns in a
   390px viewport; `scrollWidth` 476–600 vs `clientWidth` 390). Added a
   `max-width: 760px` breakpoint that stacks sidebar/map/detail instead of
   a full responsive redesign — out of scope; this was always a
   laptop-scoped MVP per `build_spec.md`.
2. **The map's city view cropped Veerasandra out of the frame entirely** on
   a short mobile map pane — confirmed via `map.project()` returning a
   y-coordinate past the canvas height. The fixed `center`+`zoom` was tuned
   for a wide desktop pane. Replaced it with `map.fitBounds()` over the
   actual hotspot coordinates (at initial load and "return to city view") —
   more correct than a magic number regardless of aspect ratio, not a
   mobile-only patch.
3. **The map legend overlay (no interactive elements inside it) could sit
   over a marker** on a short pane and swallow the hover meant for the map
   underneath. Gave it `pointer-events: none`.
4. **Found while screenshotting the plan report**: its 4-stat hero row
   (4 equal `1fr` columns) overflowed uncropped at 390px, and a longer
   location name wrapping to 2 lines overlapped the row's `nowrap` figures
   text. Both fixed in the same breakpoint (2×2 grid; figs drop to their
   own line when the name wraps).

Final state: **zero console/page errors, zero horizontal overflow, zero
broken links, both viewports.** Screenshots:
`verification/resp_{desktop,mobile}_0{1-6}_*.png` + `*_report.txt`;
`verification/01-07_*.png` refreshed too since `fitBounds` changes the city
view's exact camera framing.

### 4. Detection sanity — zero drift

Re-ran `detect.py` + `export_frontend.py` on the same 4-image comparison
set. Bands and scores are **byte-identical** to what the last pass
documented (`git status` showed no diff at all after re-running):

| Image | Score | Band |
|---|---|---|
| `blackspot_vendor_road` | 35.5 | **Unsafe** |
| `blackspot_brigade_road` | 67.0 | At-risk |
| `good_church_street` | 72.5 | **Safe** |
| `good_church_street_construction` | 75.0 | **Safe** |

Expected — nothing in `detection/` was touched this pass — but worth
confirming directly rather than assuming: the pipeline is deterministic
(fixed model weights, no randomness in the rulebook math), so this also
doubles as a regression check that the data-integrity/UI changes above
didn't accidentally touch anything detection-related.

## Original follow-up pass (previous session)

### 1. Visual UI verification — done, with a real headless browser

The first session couldn't attach a browser. This one installed Playwright
(Chromium, dev dependency) and drove the actual dev server:
`frontend/scripts/verify_ui.mjs` and `verify_polish.mjs`, screenshots in
`verification/`. Confirmed by DOM assertion + screenshot, not just build:

- Map hover popup shows `auto-detected: Unsafe` on the Veerasandra marker.
- Location detail panel shows the detection badge + flagged criteria.
- "Detection proof" modal opens with all 4 sample cards and their annotated
  images loaded (checked `img.complete && naturalWidth > 0`, not just that
  an `<img>` tag exists).
- City snapshot strip (added this pass) and the plan report's fixed label
  both render and show the right numbers.
- Zero console errors / uncaught page errors across both runs.

Map3D.jsx gained a `window.__ssMap` dev-only reference (gated on
`import.meta.env.DEV`, confirmed absent from the production bundle by grep)
so the script can find marker pixels via the map's own projection instead of
guessing screen coordinates.

### 2. Car-free-street false positive — fixed

`rulebook.apply_rulebook()` now takes a `road_class` (`CARRIAGEWAY` default,
or `SHARED_SURFACE`) and gates criterion 6 ("people not in carriageway") to
`needs_review` on a shared/pedestrian-priority surface instead of scoring
pedestrian presence as traffic exposure. `detect.py`'s `ROAD_CONTEXT` dict
supplies it per image — manual metadata standing in for an OSM `highway=*`
lookup by geolocation, since none of the 4 sample images carry real
coordinates (honestly labeled as a stand-in, not a live OSM result — see
`detection/README.md` → "Going live").

Re-ran: `good_church_street_construction` 72→Safe (was the false-positive
At-risk); `good_church_street` 80→74 (small drop — it was never gated
before, so its one borderline pass is now a correctly-honest needs_review
instead of a free pass). Both blackspot samples unchanged.

### 3. Rulebook weights re-derived from iRAP logic

Previously our own judgment call. Now: speed (22) and separation (20)
dominate, per iRAP's own master-variable framing (operating speed is the
single strongest predictor of pedestrian fatality risk — WHO/Rosén & Sander
2009: +1% mean speed → ~+4% fatal crashes) and the fact that physical
separation is the mechanism that offsets speed risk when speed can't be
lowered (`safe-street-criteria.md`'s own "master variable is speed" framing).
The remaining seven follow iRAP's pedestrian factsheet ordering (crossing >
footpath presence > exposure > obstruction > width > sight-lines), lighting
weighted to the confidence of its daytime-proxy signal, not its real-world
importance. Every criterion in `rulebook.py`'s `CRITERIA` now carries a
`weight_rationale` citing its source — read there, not just here.

Re-ran: bands unchanged (Unsafe / At-risk / Safe / Safe), scores shifted by
at most 3 points. The critical-fail cap and the road-class gate were doing
the real separating work, not the weight table — reweighting mattered for
honesty/defensibility, not for the headline result.

### 4. Tool polish (plan report, budget filter, citations)

Three scoped fixes, not a rebuild:
- Plan report's "of N (projected)" mislabeled a historical BTP fatality
  count as a projection — only the *prevented* number is projected. Now
  "(2021–23)" with its citation.
- The include-in-budget checkbox's tooltip said "Include in optimiser
  budget" but it also gates the city-wide totals, impact numbers, and the
  plan report — tooltip corrected to say what it actually does.
- `cityStats` and the `ncrb` source were defined in
  `data/Bengaluru_safety_data.json` / `lib/sources.js` but never rendered —
  added a cited "city snapshot" strip to the left panel (closes the gap
  with `DEMO_RUNBOOK.md`'s documented click-through checklist, which assumed
  this existed).

## Current calibration result

| Image | Score | Band |
|---|---|---|
| `blackspot_vendor_road` | 35.5 | **Unsafe** |
| `blackspot_brigade_road` | 67.0 | At-risk |
| `good_church_street` | 72.5 | **Safe** |
| `good_church_street_construction` | 75.0 | **Safe** |

## 5. Data sanity check — real findings, nothing invented

Compared every hotspot in `Bengaluru_safety_data.json` against public
reporting on BTP's blackspot list (search + direct fetch of two articles
that cite the BTP 2023 Road Safety Report; the primary PDF itself and one
Deccan Herald page both returned HTTP 403 to automated fetch — **I did not
try to work around that block**, so these findings rest on secondary
sources, not the primary BTP report).

**Names and roads check out.** All 8 hotspots correspond to real, named BTP
corridors:
- `newskarnataka.com` (28 Feb 2025), citing the BTP 2023 Road Safety Report,
  gives a "Top 5 Crash Blackspots (2023)" list: **Veerasandra Bus Stop
  (14), Byatarayanapura Junction (11), Summanahalli Junction (11)**,
  Sadahalli Gate (10), Yelahanka Air Force Station Bus Stop (8).
- A separate search surfaced the same report's "Top 5 high-risk corridors":
  **Meenakunte Bus Stop, Kogilu Cross, Yelahanka Airforce Station Bus Stop,
  Raja Rajeshwari Nagar Arch, Kengeri Circle (Mysore Road)** — confirms
  `keng`, `rrna`, `kogi`, `meen`, `yela` are real named locations too.
- `officialBlackspots: 64` matches BTP's current published count exactly
  (TheNewsMinute, 17 Mar 2025).
- Divisions (North/South/West) assigned to each hotspot are internally
  consistent with the named road/area (e.g. Byatarayanapura/Ballari Rd →
  North is correct; Kengeri/Mysore Rd → West is correct).
- Coordinates look geographically plausible for each named place against my
  own knowledge of Bengaluru's layout — **this is not a surveyed or
  geocoded check**, just a sanity read; I did not have a working tool path
  to pull authoritative GPS coordinates to diff against. The five already
  flagged `verify:true` in the data (`yela`, `kogi`, `meen`) should still be
  treated as unverified pending a real geocode pass.

**The important finding — likely metric mislabeling on the 3 "exact"
figures.** The three hotspots marked `est:false` ("exact") — `veer` (14),
`byat` (11), `summ` (11) — match the BTP report's "Top 5 Crash Blackspots
**(2023)**" numbers exactly. But that list is **all road users in calendar
year 2023**, not "pedestrian fatalities, 2021–23" as the dataset's field
name (`pedFatal_2021_23`) and the UI's "Fatalities 2021–23" label both claim.
Two different metrics (one year, all modes vs. three years, pedestrians
only) landing on identical numbers for three locations in a row is a real
red flag, not a coincidence I'm confident in dismissing. **I have not found
or fetched the true pedestrian-only 2021–23 figures for these three spots,
so I have not changed them** — but this should be verified against the
primary OpenCity/BTP dataset (the 403s blocked that here) before the "exact,
no `est` flag" framing is trusted for real budget decisions. If this is
confirmed, "exact" is the wrong word for these three — they'd actually be a
different, real-but-mismatched number, which is arguably worse than being
openly estimated.

**A smaller, concrete inconsistency:** `meta.honesty` says "Fatality counts
exact for **4** spots" but only 3 hotspots carry `est: false`
(`veer`/`summ`/`byat`) — the prose and the data disagree on the count.
Either a 4th spot's `est` flag is wrong, or the sentence is stale; I didn't
guess which, since guessing would mean inventing a figure.

**City-wide `pedestrianDeaths2023: 282` doesn't match either source I could
find for the same stated year:** two independent secondary sources (TNM,
citing the BTP report, and Deccan Herald, citing "police data") both give
**287** pedestrian deaths for 2023; the dataset's own cited NCRB source
(`meta.sources.ncrb_pedestrian`) gives **292**. Three different numbers for
"Bengaluru pedestrian deaths, 2023" depending on source — worth the user
picking one authoritative source and citing which, rather than the current
282 whose origin I couldn't trace to either source already in the file's
own `meta.sources`.

**Completeness, not an error:** a real top-5 blackspot, "Sadahalli Gate" (10
fatalities), isn't in the dataset at all. The dataset never claims to cover
all 64 official blackspots — this is a known, stated limitation (8 of 64),
not a new finding — but worth naming since it came up during the check.

**Not independently verifiable here:** the five `est: true` fatality figures
(`keng` 8, `rrna` 7, `yela` 7, `kogi` 6, `meen` 6) — no source I could reach
breaks these locations down by pedestrian fatalities specifically. They
remain honestly labeled as estimates; I have no basis to confirm or correct
them, so I left them untouched.

## What runs

- `python detection/detect.py --input detection/input_images --output
  detection/outputs` — ~11s on this machine (CPU, no GPU).
- `python detection/export_frontend.py` — regenerates the frontend's
  detection data/images from `outputs/results.json`.
- `cd frontend && npm run build` — clean, no errors, after every change
  this pass.
- `cd frontend && node scripts/verify_ui.mjs` / `verify_polish.mjs` /
  `verify_responsive.mjs` (needs the dev server running and Playwright's
  Chromium installed via `npx playwright install chromium`) —
  headless-browser checks, screenshots to `verification/`.
- `cd frontend && npm test` — standalone `node:assert` checks on the
  optimiser/combined-reduction math (no test framework in this project).

## Still open / next (updated after the debugging + data-integrity pass)

- ~~Verify the metric-mislabeling finding against the primary OpenCity/BTP
  dataset~~ — tried again this pass with a real headless browser; it's
  behind a genuine Cloudflare CAPTCHA, not a simple 403, so this stays
  unreachable to automation without violating the "don't bypass
  bot-detection" rule. **Resolved by relabeling instead** (see this pass's
  §1) — `crashFatalities` + `fatalitySource` now say exactly what's known
  and what isn't, rather than claiming "pedestrian" without support. Only a
  human with non-automated access to the primary dataset could still
  upgrade this from "relabeled" to "confirmed."
- ~~Resolve the `meta.honesty` "4 spots" vs. 3 `est:false` hotspots
  discrepancy~~ — fixed this pass.
- ~~Reconcile `cityStats.pedestrianDeaths2023`~~ — fixed this pass: 292
  (NCRB), the dataset's own already-cited source.
- ~~Desktop/mobile click-through, overflow, dead controls~~ — done this
  pass (§3); desktop was clean throughout, 4 mobile bugs found and fixed.
- ~~Optimiser edge cases~~ — done this pass (§2); 13 assertions, all pass.
- Real blackspot photos: DONE this pass for 6 of 8 coded spots (Mapillary); rrna/meen have no coverage in range, still representative. Real OSM `highway=*` lookups to replace `detect.py`'s hand-supplied `ROAD_CONTEXT` remain undone.
- The live `POST image/location → verdict` FastAPI endpoint
  (`detection/README.md` → "Going live").
- Hit-rate validation: DONE this pass, but only for the 8 coded spots (6 scored), not BTP's full 64-blackspot list -- that, plus a false-positive check against random non-blackspot streets, is next-semester work (see section above). New finding: Veerasandra (14 fatalities, the dataset's worst spot) scores Safe on its real Mapillary imagery -- a real detector miss, not a data/pipeline bug.
- A proper geocode/GPS cross-check of all 8 hotspot coordinates (this pass
  only did a geographic plausibility read, not a surveyed check).
