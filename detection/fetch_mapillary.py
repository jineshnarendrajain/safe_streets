"""Pull real street-level imagery for coded blackspots from the Mapillary API.

Reads MAPILLARY_TOKEN from the environment only — never hardcode a token.
For each hotspot in the safety data (lat/lon), queries Mapillary's Graph API
for the nearest street-level image(s) within a small bbox and downloads up to
MAX_PER_SPOT of them to input_images/blackspot_<id>_<n>.jpg.

If MAPILLARY_TOKEN isn't set, or a spot has no coverage in the bbox, this
does NOT guess or fabricate an image — it skips and reports the gap. Run
validate_hitrate.py afterwards either way; it honestly labels whatever is
(or isn't) on disk.

Run:
    python fetch_mapillary.py
"""
import json
import os
from pathlib import Path

import requests

DATA_PATH = Path(__file__).parent.parent / "frontend/src/data/Bengaluru_safety_data.json"
OUT_DIR = Path(__file__).parent / "input_images"
BBOX_DEG = 0.003  # ~300m half-width around each hotspot
MAX_PER_SPOT = 3


def fetch_for_hotspot(token: str, hotspot: dict) -> list[str]:
    lat, lon = hotspot["lat"], hotspot["lon"]
    bbox = f"{lon-BBOX_DEG},{lat-BBOX_DEG},{lon+BBOX_DEG},{lat+BBOX_DEG}"
    resp = requests.get(
        "https://graph.mapillary.com/images",
        params={
            "access_token": token,
            "fields": "id,thumb_2048_url",
            "bbox": bbox,
            "limit": MAX_PER_SPOT,
        },
        timeout=20,
    )
    resp.raise_for_status()
    images = resp.json().get("data", [])

    saved = []
    for i, img in enumerate(images[:MAX_PER_SPOT]):
        url = img.get("thumb_2048_url")
        if not url:
            continue
        r = requests.get(url, timeout=20)
        r.raise_for_status()
        out_path = OUT_DIR / f"blackspot_{hotspot['id']}_{i}.jpg"
        out_path.write_bytes(r.content)
        saved.append(out_path.name)
    return saved


def main():
    token = os.environ.get("MAPILLARY_TOKEN")
    if not token:
        print("MAPILLARY_TOKEN not set — skipping live fetch. "
              "Validation will fall back to existing input_images/ "
              "(see STATUS.md: 'live coverage pending').")
        return

    data = json.loads(DATA_PATH.read_text())
    coverage = {}
    for h in data["hotspots"]:
        print(f"[{h['id']}] {h['name']} ({h['lat']}, {h['lon']}) querying Mapillary...")
        try:
            saved = fetch_for_hotspot(token, h)
        except requests.RequestException as e:
            print(f"[{h['id']}] request failed: {e}")
            saved = []
        coverage[h["id"]] = saved
        print(f"[{h['id']}] {len(saved)} image(s) saved" if saved else f"[{h['id']}] NO COVERAGE")

    print("\nCoverage summary:")
    for hid, saved in coverage.items():
        print(f"  {hid}: {'ok (' + str(len(saved)) + ')' if saved else 'no imagery'}")


if __name__ == "__main__":
    main()
