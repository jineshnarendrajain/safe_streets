"""Task 2/3 glue: turn outputs/results.json into what the frontend reads.

Simple batch-writes-JSON interface (per the build brief) rather than a live
endpoint — swapping this for a `POST image -> verdict` FastAPI route later
needs no change to rulebook.py/signals.py, only to how the verdict gets to
the frontend.

Writes:
  frontend/src/data/detection_results.json   — trimmed verdict per sample
  frontend/public/detection/*.png            — annotated overlays + comparison
Patches:
  frontend/src/data/Bengaluru_safety_data.json — adds a `detection` block to
  one real hotspot (Veerasandra), sourced from the clearest-unsafe sample.
"""
import json
import shutil
from pathlib import Path

HERE = Path(__file__).parent
OUTPUTS = HERE / "outputs"
FRONTEND_DATA = HERE.parent / "frontend" / "src" / "data"
FRONTEND_PUBLIC = HERE.parent / "frontend" / "public" / "detection"

# Which hotspot id (in Bengaluru_safety_data.json) the demo pairs the clearest
# "Unsafe" sample with, for the "map shows an auto-detected unsafe street"
# proof. Veerasandra is named as a real blackspot example in the build brief.
REPRESENTATIVE_HOTSPOT_ID = "veer"
REPRESENTATIVE_IMAGE = "blackspot_vendor_road"


def trimmed_criteria(verdict):
    out = []
    for cid, r in verdict["criteria"].items():
        if r["status"] in ("fail", "needs_review"):
            out.append({"id": cid, "status": r["status"], "detail": r["detail"]})
    return out


def main():
    results = json.loads((OUTPUTS / "results.json").read_text(encoding="utf-8"))

    FRONTEND_PUBLIC.mkdir(parents=True, exist_ok=True)
    samples = []
    for r in results:
        name = r["image"]
        src = OUTPUTS / f"{name}_annotated.png"
        if src.exists():
            shutil.copy(src, FRONTEND_PUBLIC / src.name)
        samples.append({
            "id": name,
            "group": r["group"],
            "band": r["verdict"]["band"],
            "score": r["verdict"]["score"],
            "flagged": trimmed_criteria(r["verdict"]),
            "annotatedImage": f"/detection/{name}_annotated.png" if src.exists() else None,
        })
    cmp_src = OUTPUTS / "comparison.png"
    if cmp_src.exists():
        shutil.copy(cmp_src, FRONTEND_PUBLIC / cmp_src.name)

    (FRONTEND_DATA / "detection_results.json").write_text(json.dumps({
        "note": "Representative Bengaluru street imagery (see detection/input_images/SOURCES.md) — "
                "not photographed at these exact blackspot coordinates. Proves the detection "
                "pipeline discriminates unsafe from safe streets; see detection/README.md for scope.",
        "samples": samples,
    }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    rep = next((r for r in results if r["image"] == REPRESENTATIVE_IMAGE), None)
    if rep is None:
        raise SystemExit(f"{REPRESENTATIVE_IMAGE} not found in results.json")

    data_path = FRONTEND_DATA / "Bengaluru_safety_data.json"
    data = json.loads(data_path.read_text(encoding="utf-8"))
    for h in data["hotspots"]:
        if h["id"] == REPRESENTATIVE_HOTSPOT_ID:
            h["detection"] = {
                "band": rep["verdict"]["band"],
                "score": rep["verdict"]["score"],
                "flagged": trimmed_criteria(rep["verdict"]),
                "representative": True,
                "sourceImage": REPRESENTATIVE_IMAGE,
                "note": "Auto-detected from representative street imagery, not a photo of this "
                        "exact spot — see detection/input_images/SOURCES.md.",
            }
            break
    data_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Patched hotspot '{REPRESENTATIVE_HOTSPOT_ID}' with detection verdict: {rep['verdict']['band']}")
    print(f"Wrote {len(samples)} samples to frontend/src/data/detection_results.json")


if __name__ == "__main__":
    main()
