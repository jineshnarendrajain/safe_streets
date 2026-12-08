# Safe Streets — Demo Runbook

## 1. Start from scratch

```
cd safe-streets/frontend
npm install
npm run dev
```
Wait for `VITE ... ready in ...ms`.

## 2. Mapbox token

Copy `frontend/.env.example` to `frontend/.env` if `.env` doesn't exist yet,
and paste your token:
```
VITE_MAPBOX_TOKEN=pk.your_actual_token
```
Restart `npm run dev` after editing `.env`. No token? The app still runs —
the map pane shows a notice instead of a blank screen.

## 3. Open it

**http://localhost:5173**

### Click-through checklist

- [ ] Header reads "Safe Streets Bengaluru" with the illustrative-highlights
      banner, top right.
- [ ] City view: dark 3D map, pitched, red circle markers sized by fatality
      count at each of the 9 blackspots.
- [ ] Left panel: city snapshot, location list, budget slider (default ₹5 cr),
      "select a location" hint, city-wide impact totals.
- [ ] Click a location → map flies to it in 3D (zoom ~16.5, pitch 60) and
      three red overlays appear: a footpath line, a crossing circle, a dashed
      unlit stretch.
- [ ] Toggle an intervention on → its mapped highlight turns green, the
      marker recolors (red → amber → green as combined reduction rises), and
      the impact numbers (cost, fatalities prevented, % risk cut) update
      immediately.
- [ ] Toggle enough cost to exceed the budget slider → remaining
      interventions grey out (disabled) until you raise the budget or untoggle.
- [ ] "city view" returns to the full 3D city with all markers.
- [ ] Click **Run optimiser** → brief "Optimising…" state, then it allocates
      the whole budget across hotspots by best fatalities-prevented-per-rupee,
      markers fade red→green, and the city-wide impact number fills in.

## 4. Screenshots for slides

1. **City view** — whole browser window at load. Shows the 3D map with all
   blackspots and the left panel together.
2. **Location, before funding** — a selected hotspot with all three problem
   highlights red.
3. **Location, after funding** — same hotspot with one or more highlights
   green and the impact readout showing a nonzero % risk cut.

## 5. What to say (30 seconds)

"This is a budget-planning tool for Bengaluru's pedestrian blackspots — real
BTP/NCRB locations and fatality counts. Pick a spot, it flies in 3D and shows
the problems: missing footpath, unsafe crossing, dark stretch. Fund an
intervention and the matching problem resolves red to green live, with the
cost and estimated fatalities-prevented tracked against your budget slider.
Effectiveness numbers are FHWA (US) studies — flagged as needing local
validation — and costs are indicative, both shown in the honesty footer with
sources."

## 6. Troubleshooting

- **Map pane shows "Add your Mapbox token..."**: put a real token in
  `frontend/.env` as `VITE_MAPBOX_TOKEN=...` and restart `npm run dev`.
- **`vite` fails to bind, port already in use**: something's still listening
  on 5173 (Windows: `netstat -ano | findstr :5173` then `taskkill /F /PID <pid>`).
