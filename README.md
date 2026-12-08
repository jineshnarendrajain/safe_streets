# Safe Streets — Bengaluru pedestrian-safety budget planner (thesis MVP)

A 3D-map planning tool for urban planners: pick a BTP blackspot, fund
interventions against a budget, and watch the illustrative problem highlights
resolve red → green with live impact numbers. No backend — data is bundled
as JSON and the whole thing deploys as a static Vite build.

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

## Data

`frontend/src/data/Bengaluru_safety_data.json` — real BTP/NCRB blackspot
locations and city stats, FHWA-derived intervention effectiveness, indicative
costs. See `meta.honesty` and `meta.sources` in the file (also shown in the
app's footer) for exactly what's real vs. estimated.

## Architecture

- `src/lib/plan.js` — combined-reduction math, cost, prevented fatalities,
  and the illustrative problem-highlight geometry per hotspot.
- `src/components/Map3D.jsx` — Mapbox GL 3D map: building extrusions, hotspot
  markers (colored by funded state), flyTo on selection, highlight overlays.
- `src/components/LeftPanel.jsx` — location switcher, budget slider,
  intervention toggles, live impact readout.

## Deploy to Vercel

Push to GitHub → import in Vercel → framework **Vite**, root directory
`frontend`, build `npm run build`, output `dist`. Add env var
`VITE_MAPBOX_TOKEN` in Vercel project settings.

## Note

`backend/` is an earlier diagnostic prototype (FastAPI + XGBoost "when/where"
risk model) and is unrelated to the planner above — it isn't used by the
current frontend.
