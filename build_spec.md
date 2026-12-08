BUILD SPEC — Bengaluru Pedestrian Safety Planner

A professional, map-based web tool for urban planners / designers. It answers: where should Bengaluru spend its pedestrian-safety budget to save the most lives per rupee — and what does the fix look like on the actual street? Build a good-looking MVP that RUNS and deploys by tomorrow. A polished working core beats a broken full build.

Layout — three zones
CENTER — 3D map. Mapbox GL, pitched (~55–60°) with 3D building extrusions, clean professional style (dark). The blackspot hotspots are tagged markers on it.
LEFT PANEL — controls. (1) Location switcher — list of tagged blackspots; clicking one flies the map to it in 3D. (2) Budget slider (₹ crore). (3) Intervention add/remove toggles for the selected location, each showing its crash-reduction % and cost. (4) Live impact readout: cost, fatal incidents prevented, % risk cut.
ON THE STREET — problem highlights. At each location, draw illustrative overlays of the issues (missing/broken footpath, unsafe crossing, dark stretch). Funding the matching fix resolves the highlight red → green and updates the numbers.
CHROME — title, honesty banner, sources (from the data file meta).
Interaction flow
City view: 3D map with all hotspots + city stats panel.
Click a location → flyTo in 3D → its problem highlights + data + recommended fixes appear.
Move the budget slider / toggle interventions → highlights resolve red→green, impact numbers update live.
(nice-to-have) a city-wide "auto-allocate best value" button.
The 3D map (Mapbox GL JS)
Style mapbox://styles/mapbox/dark-v11 (or light). pitch: 55, enable the composite building source as a fill-extrusion layer for 3D buildings (height from height property).
Center Bengaluru (~12.97, 77.59), zoom ~11 for city view.
Hotspot markers from the data (size = fatalities, colour = funded/unfunded).
map.flyTo({ center:[lon,lat], zoom:16, pitch:60, bearing, duration:2000 }) on location select.
Token via env VITE_MAPBOX_TOKEN — never hardcode.
Problem highlights — ILLUSTRATIVE (label clearly)

At each hotspot, add a few simple GeoJSON overlays near its coordinates:

"missing/broken footpath" → red line offset alongside the road
"unsafe crossing" → red circle/marker at the junction
"unlit stretch" → shaded line/polygon Author these programmatically from the hotspot centre (small offsets) — they don't need real geometry. Label them "indicative problem zones — not a surveyed audit" (the real street-reading via imagery/segmentation is roadmap). Map interventions → which highlight they resolve: foot→footpath; signal/table/median→crossing; light→unlit stretch; grade→crossing. When funded, flip that overlay to green (or fade it).
Data — src/data/bengaluru_safety_data.json (provided)
cityStats — overview numbers for the stats panel.
hotspots[] — id, name, division, road, lat, lon, pedFatal_2021_23, est (true = estimated count → flag in UI).
interventions[] — id, label, crashReduction (0–1), cost_cr.
model — risk = pedFatal; combined reduction at a spot = 1 - Π(1 - r_i), capped 0.90; prevented = pedFatal × combinedReduction; optimiser (if built) = greedy by marginal prevented / cost until budget spent.
Honesty (bake into UI): coordinates approximate; 4 fatality counts exact, rest estimated (est); effectiveness US-derived; costs indicative. Show meta.sources.
Tech stack

React 18 + Vite + Mapbox GL JS (3D) + recharts (optional). Data bundled as JSON — no backend. Deploys as a static build to Vercel.

Build order
3D Mapbox map (pitch + building extrusions) + hotspot markers + flyTo location switching. Get this looking good first.
Left panel: location switcher + budget slider + intervention toggles + impact readout.
Problem-highlight overlays per location that toggle red→green on funding.
Polish: professional styling, responsive (laptop + projector), honesty banner + sources.
README (run + env steps); deploy to Vercel.
Scope discipline
Must work tomorrow: 3D map, location-switching flyTo, budget + interventions + live impact, professional look.
Wow-but-simple: the problem-highlight toggling.
Skip if short on time: city-wide optimizer, charts, all 64 blackspots, real OSM footpath geometry.
Prioritise a good-looking working core over completeness.
Rules for the agent
Mapbox token via env only; no hardcoded paths or secrets.
Label all estimated/representative values; keep sources visible.
No fake ML — risk comes from the real blackspot data; describe the diagnostic/AI layer honestly as current (data-driven) + roadmap (street-reading).
Laptop-only, no GPU, no backend for the MVP.
Confirm your folder plan in one short paragraph, get the 3D map rendering with markers + flyTo first, then build outward.
Deploy to Vercel
Push repo to GitHub → import in Vercel → framework Vite → build npm run build, output dist.
Add env var VITE_MAPBOX_TOKEN in Vercel settings. Share the live URL.