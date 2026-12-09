# Image sources

**`blackspot_<id>_<n>.jpg` files (veer, summ, byat, keng, yela, kogi) are
real street-level imagery from the Mapillary API**, fetched by
`fetch_mapillary.py` from within ~300m of each hotspot's lat/lon in
`Bengaluru_safety_data.json`, 3 views per spot. `rrna` and `meen` had no
Mapillary coverage in that radius as of this run — see STATUS.md's
validation pass for the honest gap, not a guessed substitute.

The four files below are NOT at real blackspot coordinates — they're
representative Bengaluru street photography from Wikimedia Commons, standing
in for real blackspot/good-street photos per `CLAUDE_CODE_BRIEF.md` ("fetch
3-4 sample street images ... or use clear placeholders ... note that real
blackspot images get swapped in"). Still used as the `good_*` control pair
and as `veer`'s original fallback proxy (`detection.sourceImage` in the data
file) and the UI's "Detection proof" sample set.

| File | Commons page | Why it's in this set |
|---|---|---|
| `blackspot_vendor_road.jpg` | [Street view in Bangalore, India.jpg](https://commons.wikimedia.org/wiki/File:Street_view_in_Bangalore,_India.jpg) | Pedestrians walking directly in the carriageway, no footpath visible |
| `blackspot_brigade_road.jpg` | [Brigade Road, Bangalore (346711598).jpg](https://commons.wikimedia.org/wiki/File:Brigade_Road,_Bangalore_(346711598).jpg) | Crowding in the carriageway, mixed with vehicles |
| `good_church_street.jpg` | [Bangalore Church street trees 2.jpg](https://commons.wikimedia.org/wiki/File:Bangalore_Church_street_trees_2.jpg) | Finished Tender SURE-style street: raised footpath, bollard separation, street lighting |
| `good_church_street_construction.jpg` | [TenderSURE urban road project for Church Street in progress.jpg](https://commons.wikimedia.org/wiki/File:TenderSURE_urban_road_project_for_Church_Street_in_progress.jpg) | Same Tender SURE redesign, mid-construction — kept deliberately to show a real limitation (see detection/README.md) |

All from Wikimedia Commons, used under their respective licenses (see each
Commons page) — not for redistribution outside this thesis demo without
checking those terms.
