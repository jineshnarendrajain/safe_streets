"""Safe Streets detection pipeline: street image -> segmentation -> rulebook
-> Safe / At-risk / Unsafe verdict + per-criterion scorecard.

Run:
    python detect.py --input input_images --output outputs

Outputs (per image): <name>_annotated.png, <name>_scorecard.png.
Outputs (batch): results.json (signals + rulebook + verdict per image),
comparison.png (blackspot_* vs good_* scores — the proof figure).
"""
import argparse
import json
import time
from pathlib import Path

import numpy as np
from PIL import Image
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

from rulebook import apply_rulebook, CRITERIA, CARRIAGEWAY, SHARED_SURFACE
from segmentation import load_model, segment
from signals import compute_signals, SIDEWALK, VEHICLE, PERSON, CROSSING

# Road-class context per image — stands in for an OSM `highway=*` lookup by
# geolocation (see rulebook.py). None of these 4 images carry real
# coordinates (see input_images/SOURCES.md), so this is manual metadata,
# honestly labeled as such rather than fabricated as a live OSM result.
# Church Street, Bengaluru is a TenderSURE-redesigned shared/pedestrian-
# priority surface (restricted vehicle access, footpath-level paving across
# the full width); both Brigade Road and the vendor-road scene are ordinary
# trafficked arterial roads.
ROAD_CONTEXT = {
    "good_church_street": SHARED_SURFACE,
    "good_church_street_construction": SHARED_SURFACE,
}

OVERLAY_COLORS = {
    "sidewalk": (46, 204, 113),   # green
    "vehicle": (241, 196, 15),    # amber
    "person": (231, 76, 60),      # red
    "crossing": (52, 152, 219),   # blue
}


def render_overlay(image: Image.Image, cls_map: np.ndarray) -> Image.Image:
    base = np.array(image.convert("RGB")).astype(np.float32)
    overlay = base.copy()

    def tint(mask, color, alpha):
        color_arr = np.array(color, dtype=np.float32)
        overlay[mask] = overlay[mask] * (1 - alpha) + color_arr * alpha

    tint(np.isin(cls_map, list(SIDEWALK)), OVERLAY_COLORS["sidewalk"], 0.45)
    tint(np.isin(cls_map, list(VEHICLE)), OVERLAY_COLORS["vehicle"], 0.35)
    tint(np.isin(cls_map, list(CROSSING)), OVERLAY_COLORS["crossing"], 0.6)
    tint(np.isin(cls_map, list(PERSON)), OVERLAY_COLORS["person"], 0.55)

    return Image.fromarray(overlay.astype(np.uint8))


def render_scorecard(name: str, verdict: dict, out_path: Path):
    band_color = {"Safe": "#2ecc71", "At-risk": "#f1c40f", "Unsafe": "#e74c3c"}[verdict["band"]]
    status_color = {"pass": "#2ecc71", "needs_review": "#f1c40f", "fail": "#e74c3c"}

    fig, ax = plt.subplots(figsize=(6, 4.2))
    ax.axis("off")
    ax.text(0, 1.0, name, fontsize=13, fontweight="bold", va="top")
    ax.text(0, 0.93, f"{verdict['band']}  ·  score {verdict['score']}/100", fontsize=11,
            color=band_color, fontweight="bold", va="top")

    y = 0.82
    for c in CRITERIA:
        r = verdict["criteria"][c["id"]]
        ax.add_patch(plt.Circle((0.02, y), 0.018, color=status_color[r["status"]], transform=ax.transAxes))
        ax.text(0.07, y, c["name"], fontsize=8.5, va="center", transform=ax.transAxes)
        ax.text(0.98, y, r["status"].replace("_", " "), fontsize=7.5, va="center", ha="right",
                color=status_color[r["status"]], transform=ax.transAxes)
        y -= 0.095

    fig.tight_layout()
    fig.savefig(out_path, dpi=130)
    plt.close(fig)


def render_comparison(results: list, out_path: Path):
    fig, ax = plt.subplots(figsize=(7, 4))
    band_color = {"Safe": "#2ecc71", "At-risk": "#f1c40f", "Unsafe": "#e74c3c"}
    names = [r["image"] for r in results]
    scores = [r["verdict"]["score"] for r in results]
    colors = [band_color[r["verdict"]["band"]] for r in results]
    ax.barh(names, scores, color=colors)
    ax.set_xlabel("Safety score (0-100)")
    ax.set_xlim(0, 100)
    ax.set_title("Blackspot vs. good-street imagery — detection verdicts")
    ax.axvline(70, color="#999", linestyle="--", linewidth=1)
    ax.axvline(40, color="#999", linestyle="--", linewidth=1)
    fig.tight_layout()
    fig.savefig(out_path, dpi=130)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default="input_images")
    ap.add_argument("--output", default="outputs")
    args = ap.parse_args()

    in_dir = Path(args.input)
    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)

    images = sorted([p for p in in_dir.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png")])
    if not images:
        raise SystemExit(f"No images found in {in_dir}")

    print(f"Loading {Path(__file__).parent / 'segmentation.py'}'s model (first run downloads weights)...")
    processor, model = load_model()

    results = []
    for p in images:
        t0 = time.time()
        print(f"[{p.name}] segmenting...")
        image = Image.open(p).convert("RGB")
        cls_map = segment(image, processor, model)
        sig = compute_signals(cls_map)
        road_class = ROAD_CONTEXT.get(p.stem, CARRIAGEWAY)
        verdict = apply_rulebook(sig, road_class=road_class)

        overlay = render_overlay(image, cls_map)
        overlay.save(out_dir / f"{p.stem}_annotated.png")
        render_scorecard(p.stem, verdict, out_dir / f"{p.stem}_scorecard.png")

        results.append({
            "image": p.stem,
            "group": "blackspot" if p.stem.startswith("blackspot_") else ("good" if p.stem.startswith("good_") else "sample"),
            "road_class": road_class,
            "signals": sig,
            "verdict": verdict,
        })
        print(f"[{p.name}] {verdict['band']} ({verdict['score']}/100) in {time.time()-t0:.1f}s")

    (out_dir / "results.json").write_text(json.dumps(results, indent=2))
    render_comparison(results, out_dir / "comparison.png")
    print(f"\nWrote {len(results)} results to {out_dir / 'results.json'}")


if __name__ == "__main__":
    main()
