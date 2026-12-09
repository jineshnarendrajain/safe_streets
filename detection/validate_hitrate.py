"""Validation pass: does the detector flag danger where people actually die?

For each of the 8 coded BTP blackspots (lat/lon in Bengaluru_safety_data.json)
and the good-street controls, looks up whatever detection result actually
exists for that location — real per-spot imagery if fetch_mapillary.py found
coverage, the existing representative-photo mapping the data file already
declares otherwise, or honestly "no imagery" — and scores the hit rate.

No fabrication: a location with no image on disk gets no score, not a
guessed one. Run after detect.py (needs outputs/results.json) and, if
MAPILLARY_TOKEN was set, after fetch_mapillary.py.

Outputs: verification/hitrate_table.csv, verification/hitrate_figure.png.
"""
import csv
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

from rulebook import WEIGHT_BY_ID

ROOT = Path(__file__).parent.parent
DATA_PATH = ROOT / "frontend/src/data/Bengaluru_safety_data.json"
RESULTS_PATH = Path(__file__).parent / "outputs/results.json"
INPUT_DIR = Path(__file__).parent / "input_images"
VERIFICATION_DIR = ROOT / "verification"

AT_RISK_BANDS = {"At-risk", "Unsafe"}


def top_failed_criteria(verdicts: list, n: int = 2) -> str:
    """Union of fail-status criteria across one or more views, by weight."""
    fails = {cid for v in verdicts for cid, r in v["criteria"].items() if r["status"] == "fail"}
    ranked = sorted(fails, key=lambda cid: WEIGHT_BY_ID[cid], reverse=True)
    return ", ".join(ranked[:n]) if ranked else "none"


def band_from_score(score: float) -> str:
    if score >= 70:
        return "Safe"
    if score >= 40:
        return "At-risk"
    return "Unsafe"


def combine_views(verdicts: list) -> dict:
    """Multiple views of the same stretch -> one score/band, by averaging.

    Averages the per-view score and re-derives the band from the same
    cut-offs rulebook.py uses, rather than picking one view arbitrarily —
    several views "along the stretch" (per the brief) should outvote a
    single unlucky frame. Skips the per-view critical-fail cap for
    simplicity; noted as a known gap, not applied silently.
    """
    avg_score = round(sum(v["score"] for v in verdicts) / len(verdicts), 1)
    return {"score": avg_score, "band": band_from_score(avg_score)}


def main():
    data = json.loads(DATA_PATH.read_text())
    results = {r["image"]: r for r in json.loads(RESULTS_PATH.read_text())}

    rows = []  # location, imagery, score, band, top_failed
    consumed_stems = set()

    for h in data["hotspots"]:
        hid = h["id"]
        per_id_files = sorted(INPUT_DIR.glob(f"blackspot_{hid}_*.jpg")) + \
            sorted(INPUT_DIR.glob(f"blackspot_{hid}_*.png"))
        proxy_image = h.get("detection", {}).get("sourceImage")

        view_results = [results[p.stem] for p in per_id_files if p.stem in results]
        consumed_stems.update(p.stem for p in per_id_files if p.stem in results)

        if view_results:
            combined = combine_views([r["verdict"] for r in view_results])
            score, band = combined["score"], combined["band"]
            failed = top_failed_criteria([r["verdict"] for r in view_results])
            imagery = f"real (Mapillary, {len(view_results)} view{'s' if len(view_results) != 1 else ''})"
        elif proxy_image and proxy_image in results:
            r = results[proxy_image]
            score, band = r["verdict"]["score"], r["verdict"]["band"]
            failed = top_failed_criteria([r["verdict"]])
            imagery = f"proxy only (representative photo, not this spot — {proxy_image})"
        else:
            score, band, failed = "", "", ""
            imagery = "no imagery"

        rows.append([h["name"], imagery, score, band, failed])

    proxy_images = {h.get("detection", {}).get("sourceImage") for h in data["hotspots"]}

    good_rows = []
    for stem, r in results.items():
        if r["group"] == "good":
            good_rows.append([stem, "real (existing control photo)", r["verdict"]["score"],
                               r["verdict"]["band"], top_failed_criteria([r["verdict"]])])

    unmapped_rows = []
    for stem, r in results.items():
        if r["group"] == "blackspot" and stem not in proxy_images and stem not in consumed_stems:
            unmapped_rows.append([stem + " (unmapped to a coded id)", "real (existing proxy photo)",
                                   r["verdict"]["score"], r["verdict"]["band"],
                                   top_failed_criteria([r["verdict"]])])

    all_rows = rows + good_rows + unmapped_rows

    VERIFICATION_DIR.mkdir(exist_ok=True)
    with open(VERIFICATION_DIR / "hitrate_table.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["location", "imagery found?", "score", "band", "top failed criteria"])
        w.writerows(all_rows)

    scored_blackspots = [r for r in rows if r[2] != ""]
    hits = [r for r in scored_blackspots if r[3] in AT_RISK_BANDS]
    scored_good = [r for r in good_rows if r[2] != ""]
    good_safe = [r for r in scored_good if r[3] == "Safe"]

    print(f"Coded blackspots: {len(rows)} total, {len(scored_blackspots)} have any imagery "
          f"(real or proxy), {len(hits)}/{len(scored_blackspots)} of those scored At-risk/Unsafe.")
    print(f"Good-street controls: {len(good_safe)}/{len(scored_good)} scored Safe.")
    print(f"Wrote {VERIFICATION_DIR / 'hitrate_table.csv'}")

    fig, ax = plt.subplots(figsize=(10, 5))
    band_color = {"Safe": "#2ecc71", "At-risk": "#f1c40f", "Unsafe": "#e74c3c", "": "#bbb"}
    names = [r[0] for r in all_rows]
    scores = [r[2] if r[2] != "" else 0 for r in all_rows]
    colors = [band_color[r[3]] for r in all_rows]
    ax.barh(names, scores, color=colors)
    for i, r in enumerate(all_rows):
        label = "no imagery" if r[2] == "" else ""
        if label:
            ax.text(1, i, label, va="center", fontsize=8, color="#666")
    ax.set_xlabel("Safety score (0-100)")
    ax.set_xlim(0, 100)
    ax.set_title("Hit-rate validation: coded BTP blackspots vs. good-street controls")
    ax.axvline(70, color="#999", linestyle="--", linewidth=1)
    ax.axvline(40, color="#999", linestyle="--", linewidth=1)
    fig.tight_layout()
    fig.savefig(VERIFICATION_DIR / "hitrate_figure.png", dpi=130)
    plt.close(fig)
    print(f"Wrote {VERIFICATION_DIR / 'hitrate_figure.png'}")


if __name__ == "__main__":
    main()
