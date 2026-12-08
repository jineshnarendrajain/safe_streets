"""
Data for the Safe Streets pedestrian-risk MVP — central Bengaluru pilot zone.

DATA NOTE: generate_representative_data() produces a REPRESENTATIVE sample grounded
in documented pedestrian-crash patterns (evening/dusk + morning peaks, Fri/Sat worse,
night incidents more often fatal). Severity and time-of-day are synthetic, NOT real
incident records. Positions ARE snapped onto real OpenStreetMap road geometry
(data_files/osm_road_points.json, fetched once via the Overpass API) so points sit on
actual streets near each hotspot instead of scattering over buildings/open ground.

To use real incident data, swap the call at the bottom of this file — see the
"SWAP REAL DATA HERE" marker. Everything downstream (model, API) keeps working as
long as the real CSV has columns: lat, lon, hour, dow, severity.
"""
import json
import os

import numpy as np
import pandas as pd

rng = np.random.default_rng(42)

# Central Bengaluru pilot zone — real-ish arterial nodes (name, lat, lon, relative risk weight)
NODES = [
    ("KR Market / Majestic", 12.9670, 77.5810, 1.00),
    ("Shivajinagar",         12.9855, 77.6050, 0.90),
    ("Richmond Circle",      12.9620, 77.5980, 0.80),
    ("Hudson Circle",        12.9700, 77.5950, 0.62),
    ("Corporation Circle",   12.9640, 77.5900, 0.55),
]

ROAD_POINTS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data_files", "osm_road_points.json")


def _haversine_m(lat1, lon1, lat2, lon2):
    r = 6371000.0
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dphi = np.radians(lat2 - lat1)
    dlmb = np.radians(lon2 - lon1)
    a = np.sin(dphi / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dlmb / 2) ** 2
    return 2 * r * np.arcsin(np.sqrt(a))


def _load_road_points():
    if not os.path.exists(ROAD_POINTS_PATH):
        return None
    with open(ROAD_POINTS_PATH) as f:
        return np.array(json.load(f))  # shape (N, 2): lat, lon


ROAD_POINTS = _load_road_points()


def _build_road_pools(radius_m: float = 450):
    """Per-node pools of real OSM road points within radius_m, for snapping
    synthetic incidents onto real streets instead of scattering them over
    buildings/open ground. Falls back to None if the road-points file (fetched
    once from OpenStreetMap's Overpass API) isn't present."""
    if ROAD_POINTS is None:
        return None
    pools = []
    for _, node_lat, node_lon, _ in NODES:
        d = _haversine_m(node_lat, node_lon, ROAD_POINTS[:, 0], ROAD_POINTS[:, 1])
        pool = ROAD_POINTS[d <= radius_m]
        pools.append(pool if len(pool) > 0 else ROAD_POINTS[np.argsort(d)[:20]])
    return pools


ROAD_POOLS = _build_road_pools()


def _snap_node_markers():
    """Nearest real-road point for each hotspot node, so its marker/label can
    never render on a rooftop even if NODES' coordinate is slightly off."""
    if ROAD_POINTS is None:
        return [{"name": name, "lat": lat, "lon": lon} for name, lat, lon, _ in NODES]
    snapped = []
    for name, lat, lon, _ in NODES:
        d = _haversine_m(lat, lon, ROAD_POINTS[:, 0], ROAD_POINTS[:, 1])
        i = int(np.argmin(d))
        snapped.append({"name": name, "lat": float(ROAD_POINTS[i, 0]), "lon": float(ROAD_POINTS[i, 1])})
    return snapped


NODES_SNAPPED = _snap_node_markers()

# WHEN priors (documented): dusk/evening + morning peaks; Fri/Sat worse; night = more fatal
HOUR_W = np.array([.6, .4, .3, .25, .25, .35, .6, 1.1, 1.7, 1.5, 1.0, .9,
                    1.0, .95, .9, 1.0, 1.3, 1.8, 2.3, 2.4, 2.0, 1.6, 1.2, .9])
DOW_W = np.array([.9, .95, 1.0, 1.0, 1.15, 1.35, 1.2])  # Mon..Sun

DOW_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def generate_representative_data(n: int = 450) -> pd.DataFrame:
    w = np.array([x[3] for x in NODES])
    w = w / w.sum()
    idx = rng.choice(len(NODES), size=n, p=w)

    if ROAD_POOLS is not None:
        lat = np.empty(n)
        lon = np.empty(n)
        for k, node_i in enumerate(idx):
            pool = ROAD_POOLS[node_i]
            p_lat, p_lon = pool[rng.integers(len(pool))]
            # Small jitter (~5m) so incidents on the same road segment don't stack exactly.
            lat[k] = p_lat + rng.normal(0, 0.00004)
            lon[k] = p_lon + rng.normal(0, 0.00004)
    else:
        # ponytail: no OSM road snapping available — falls back to the original
        # gaussian scatter, which can land off-road. Re-fetch data_files/osm_road_points.json to restore snapping.
        lat = np.array([NODES[i][1] for i in idx]) + rng.normal(0, 0.0035, n)
        lon = np.array([NODES[i][2] for i in idx]) + rng.normal(0, 0.0035, n)

    hour = rng.choice(np.arange(24), size=n, p=HOUR_W / HOUR_W.sum())
    dow = rng.choice(np.arange(7), size=n, p=DOW_W / DOW_W.sum())
    night = (hour >= 19) | (hour <= 5)
    sev = np.empty(n, dtype=int)
    for k in range(n):
        p = [0.50, 0.33, 0.17] if night[k] else [0.64, 0.28, 0.08]  # minor, serious, fatal
        sev[k] = rng.choice([1, 2, 3], p=p)
    node = [NODES[i][0] for i in idx]
    return pd.DataFrame({"lat": lat, "lon": lon, "hour": hour, "dow": dow,
                          "severity": sev, "nearest_node": node})


def load_data() -> pd.DataFrame:
    # === SWAP REAL DATA HERE ===
    #   df = pd.read_csv("bengaluru_pedestrian_crashes.csv")  # columns: lat, lon, hour, dow, severity
    df = generate_representative_data()
    return df


if __name__ == "__main__":
    d = load_data()
    print(d.head())
    print(f"n={len(d)}, fatal={(d.severity == 3).sum()}")
