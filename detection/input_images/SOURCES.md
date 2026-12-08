# Image sources

None of these are photographed at the exact BTP blackspot coordinates in
`Bengaluru_safety_data.json` — they're representative Bengaluru street
photography from Wikimedia Commons, standing in for real blackspot/good-street
photos per `CLAUDE_CODE_BRIEF.md` ("fetch 3-4 sample street images ... or use
clear placeholders ... note that real blackspot images get swapped in").
Swap in real Mapillary/Street-View captures of the actual blackspots later —
the pipeline is unchanged either way.

| File | Commons page | Why it's in this set |
|---|---|---|
| `blackspot_vendor_road.jpg` | [Street view in Bangalore, India.jpg](https://commons.wikimedia.org/wiki/File:Street_view_in_Bangalore,_India.jpg) | Pedestrians walking directly in the carriageway, no footpath visible |
| `blackspot_brigade_road.jpg` | [Brigade Road, Bangalore (346711598).jpg](https://commons.wikimedia.org/wiki/File:Brigade_Road,_Bangalore_(346711598).jpg) | Crowding in the carriageway, mixed with vehicles |
| `good_church_street.jpg` | [Bangalore Church street trees 2.jpg](https://commons.wikimedia.org/wiki/File:Bangalore_Church_street_trees_2.jpg) | Finished Tender SURE-style street: raised footpath, bollard separation, street lighting |
| `good_church_street_construction.jpg` | [TenderSURE urban road project for Church Street in progress.jpg](https://commons.wikimedia.org/wiki/File:TenderSURE_urban_road_project_for_Church_Street_in_progress.jpg) | Same Tender SURE redesign, mid-construction — kept deliberately to show a real limitation (see detection/README.md) |

All from Wikimedia Commons, used under their respective licenses (see each
Commons page) — not for redistribution outside this thesis demo without
checking those terms.
