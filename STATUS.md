# Status — Safe Streets

Two sessions: the original unattended build (2026-12-09, tasks 1–5 of
`CLAUDE_CODE_BRIEF.md`), and this follow-up pass (2026-12-09, later the same
day) closing out what the first session flagged as unverified. This file
describes the current state; see git log for the blow-by-blow.

## Follow-up pass — what's now verified that wasn't before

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
- `cd frontend && node scripts/verify_ui.mjs` / `verify_polish.mjs` (needs
  the dev server running and Playwright's Chromium installed via
  `npx playwright install chromium`) — headless-browser checks, screenshots
  to `verification/`.

## Still open / next (updated)

- **Verify the metric-mislabeling finding above against the primary
  OpenCity/BTP dataset** (automated fetch is 403'd; needs a human download
  or an authenticated/allowed path) — the single highest-value thing left
  to check, since it bears on whether the planner's core risk numbers mean
  what the UI says they mean.
- Resolve the `meta.honesty` "4 spots" vs. 3 `est:false` hotspots
  discrepancy, and reconcile `cityStats.pedestrianDeaths2023` (282) against
  one named, chosen source (287 BTP-reported or 292 NCRB) rather than an
  unsourced third number.
- Real blackspot photos (Mapillary/Street View API) in place of the
  representative set; real OSM `highway=*` lookups to replace `detect.py`'s
  hand-supplied `ROAD_CONTEXT`.
- The live `POST image/location → verdict` FastAPI endpoint
  (`detection/README.md` → "Going live").
- Hit-rate validation across the full 64-blackspot set, not just 4 images.
- A proper geocode/GPS cross-check of all 8 hotspot coordinates (this pass
  only did a geographic plausibility read, not a surveyed check).
