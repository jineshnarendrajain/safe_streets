# Detection pipeline — build spec (for Claude Code)

Goal: a **proof-of-concept** that takes street images and flags each street **safe or unsafe for pedestrians**, using a pre-trained segmentation model + a rulebook of safe-street criteria. Mirrors Project Sidewalk's "imagery → pedestrian-infrastructure assessment," but automated. **Scope: a demo on a handful of images, not a city-wide system.** Must RUN on a laptop (CPU ok) in a day.

## The idea in one line
The **model names what it sees** (footpath, road, person, crossing, pole); the **rulebook decides safe or unsafe** by checking the 9 safe-street criteria against thresholds.

## Stack
- Python 3, `torch`, `transformers`, `Pillow`, `numpy`, `matplotlib`.
- **Pre-trained semantic segmentation model (Mapillary Vistas — has the classes we need: sidewalk/curb, crosswalk markings, street-light, pole, person, car):**
  - First choice: `facebook/mask2former-swin-large-mapillary-vistas-semantic` (Hugging Face).
  - Lighter/faster fallback: a Cityscapes SegFormer, `nvidia/segformer-b4-finetuned-cityscapes-1024-1024` (has road, sidewalk, person, pole, vegetation — fewer pedestrian classes).
- No training. Download weights from Hugging Face on first run.

## Inputs
- `input_images/` — ~8–12 street images, **two groups, named so we can compare**:
  - `blackspot_*` — images at real BTP blackspots (Veerasandra, Summanahalli, Byatarayanapura…), from Mapillary or Street View screenshots.
  - `good_*` — images of known-good streets (e.g. a Tender-SURE redesigned road) for contrast.
- Daytime images for the POC (lighting needs night imagery — mark as later).

## Pipeline (`detect.py`)
1. Load the model + image processor once.
2. For each image → run semantic segmentation → get a per-pixel class map.
3. Compute signals from the class map (see rulebook).
4. Apply the **rulebook** → pass/fail per criterion + a weighted safety score → **Safe / At-risk / Unsafe**.
5. Render outputs (see below).

## The rulebook — segmentation → the 9 criteria
Each criterion: **what the camera sees → pass/fail cut-off → source.** (Thresholds from `safe-street-criteria.md`.)

| # | Criterion | Signal from segmentation | Pass cut-off (POC) | Source |
|---|---|---|---|---|
| 1 | Footpath present | sidewalk-class pixels present in the walkable zone | sidewalk pixels > ~3% of lower-frame | IRC:103 / iRAP |
| 2 | Footpath width (proxy) | sidewalk pixel share / width band | higher share = wider; flag if very low | IRC:103 §6.1.5.2 |
| 3 | Not obstructed | car/motorcycle/pole pixels overlapping the sidewalk region | little/no vehicle overlap on sidewalk | IRC:103 |
| 4 | Separation from traffic | buffer class (vegetation/curb/barrier) between sidewalk & road | buffer present between sidewalk & road bands | iRAP |
| 5 | Safe crossing | crosswalk-marking class present (Mapillary) near a junction | marking present where road is crossed | iRAP / IRC |
| 6 | People not in carriageway | person-class pixels sitting on road class | few/no person-on-road pixels | — (risk signal) |
| 7 | Lighting | street-light / pole class present (weak daytime proxy) | lights visible | IS 1944 — *needs night imagery; flag as partial* |
| 8 | Speed / lanes | NOT from a single image | from OSM road class / limit | iRAP — *note: map data, not image* |
| 9 | Sight lines | parked vehicles blocking crossing sight | low vehicle clutter at crossing | iRAP |

**Weighting:** follow iRAP — speed/separation weigh most; combine per-criterion pass/fail into a 0–100 score, then band **Safe / At-risk / Unsafe**.
**Tuning:** adjust the cut-offs until the `blackspot_*` images come out unsafe and the `good_*` images come out safe. Document the final cut-offs (that *is* the rulebook).

## Outputs
- For each image: an **annotated overlay** (sidewalk tinted green when present, flagged red when missing/obstructed; person-on-road marked) + a **scorecard** (each criterion pass/fail + the overall band).
- A **summary table / figure**: blackspots vs good streets, showing the blackspots score unsafe and the good streets safe — the proof slide.
- Save a `results.json` (per image: signals, pass/fail, score) + the annotated PNGs in `outputs/`.

## Honest scope (put in the README)
- Pre-trained model, daytime images, ~10 images — a POC, not a city-scale result.
- **Detectable now:** footpath presence, obstruction, separation, people-on-road, crossing markings. **Partial/later:** lighting (night imagery), speed/lanes (map data).
- The rulebook cut-offs are first-pass, tuned on a few images — the calibration against many sites is next-semester work.

## Build order
1. `detect.py`: load model → segment one image → save the raw segmentation overlay (confirm the model runs + classes look right).
2. Add the rulebook (signals → pass/fail → score).
3. Render the annotated overlay + scorecard.
4. Run on the blackspot + good sets; make the summary figure.
5. README: run command, the rulebook table, and the honest-scope note.

## Run
```
pip install torch transformers pillow numpy matplotlib
python detect.py --input input_images --output outputs
```

*Criteria + thresholds: `safe-street-criteria.md`. Method precedent: Project Sidewalk (`sota-by-component.md`). Blackspot list: `bengaluru-data-foundation.md`.*
