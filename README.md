# Safe Streets — Bengaluru pedestrian-safety budget planner (thesis MVP)

A map-first planning tool for urban planners: search or click a BTP
blackspot, fund interventions against a city-wide budget, and watch the
map's pins and the illustrative problem highlights resolve red → green
with live impact numbers. No backend — data is bundled as JSON and the
whole thing deploys as a static Vite build.

## Run it

Prerequisites: Node 18+, and a free [Mapbox](https://www.mapbox.com/) access
token.

```
cd frontend
cp .env.example .env
```
Edit `frontend/.env`:
```
VITE_MAPBOX_TOKEN=pk.your_actual_token
```
Then:
```
npm install
npm run dev
```
Open **http://localhost:5173**. No token yet? The app still runs — the map
pane shows a notice instead of a blank screen.

`.env` is gitignored and never committed — each environment (local, Vercel)
supplies its own `VITE_MAPBOX_TOKEN`.

## Data

`frontend/src/data/Bengaluru_safety_data.json` — real BTP/NCRB blackspot
locations and city stats, FHWA-derived intervention effectiveness, indicative
costs. See `meta.honesty` and `meta.sources` in the file — surfaced in the
app behind the **(i)** button next to the city chip, not a permanent banner.

## Architecture

- `src/lib/plan.js` — combined-reduction math, cost, prevented fatalities,
  the greedy budget optimiser, and the illustrative problem-highlight
  geometry per hotspot.
- `src/lib/criteria.js` — maps the 9 safe-street rulebook criteria to the
  6 real interventions (editorial pairing, documented in the file; the one
  criterion with no defensible real fix is labelled "roadmap" rather than
  force-matched).
- `src/store.js` — Zustand store: selected hotspot, budget, funded
  interventions per hotspot, map UI state. Single source of truth shared by
  every floating component.
- `src/components/Map3D.jsx` — Mapbox GL 3D map: building extrusions, a
  GeoJSON circle layer for hotspot pins (colour + radius by status/
  fatalities, hover/selection via feature-state), flyTo on selection,
  red/green highlight overlays.
- `src/components/SearchBar.jsx`, `CityChip.jsx`, `InfoPanel.jsx`,
  `MapControls.jsx`, `LocationSheet.jsx` (+ `CriteriaRow.jsx` /
  `CriterionCard.jsx`), `BudgetPill.jsx` — the floating glass UI: search,
  city stats + honesty notes, basemap/legend/recenter controls, the
  per-location bottom sheet, and the city-wide budget pill.

## Deploy to Vercel

Push to GitHub → import in Vercel → framework **Vite**, root directory
`frontend`, build `npm run build`, output `dist`. Add env var
`VITE_MAPBOX_TOKEN` in the Vercel project's settings (Production — and
Preview if you want preview deploys to render the map too).

If your Mapbox token has URL restrictions configured, add the project's
`*.vercel.app` domain (and any custom domain) to the token's allowed URLs,
or the production map will fail to load even with the env var set.

## Note

`backend/` is an earlier diagnostic prototype (FastAPI + XGBoost "when/where"
risk model) and is unrelated to the planner above — it isn't used by the
current frontend.
