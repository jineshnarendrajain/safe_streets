"""FastAPI app for the Safe Streets pedestrian-risk MVP. One endpoint, one JSON blob."""
import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from data import DOW_NAMES, NODES_SNAPPED, load_data
from pedestrian_risk_model import RiskModel, add_features

app = FastAPI(title="Safe Streets API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

risk_model: RiskModel | None = None
_analysis_cache: dict | None = None


@app.on_event("startup")
def warm_model():
    global risk_model, _analysis_cache
    risk_model = RiskModel()  # self-trains if no pickle on disk
    _analysis_cache = _build_analysis()


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/analyse")
def analyse():
    return _analysis_cache


def _build_analysis():
    df = add_features(load_data())
    scored = risk_model.predict(df)

    where = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [row.lon, row.lat]},
                "properties": {
                    "risk_score": round(float(row.risk_score), 3),
                    "severity": int(row.severity),
                    "category": row.category,
                },
            }
            for row in scored.itertuples()
        ],
    }

    agg = (
        scored.groupby("nearest_node")
        .agg(incidents=("severity", "size"),
             fatal=("severity", lambda s: int((s == 3).sum())),
             serious=("severity", lambda s: int((s == 2).sum())))
        .reset_index()
    )
    agg["risk_index"] = agg["incidents"] + 3 * agg["fatal"]
    agg = agg.sort_values("risk_index", ascending=False)
    hotspots = [
        {"name": r.nearest_node, "incidents": int(r.incidents), "fatal": int(r.fatal),
         "serious": int(r.serious), "risk_index": int(r.risk_index)}
        for r in agg.itertuples()
    ]

    by_hour = scored.groupby("hour").size().reindex(range(24), fill_value=0)
    by_dow = scored.groupby("dow").size().reindex(range(7), fill_value=0)
    heat = (scored.groupby(["dow", "hour"]).size()
            .unstack(fill_value=0).reindex(index=range(7), columns=range(24), fill_value=0))

    peak_hours = [int(h) for h in by_hour.sort_values(ascending=False).head(4).index]
    worst_days = [DOW_NAMES[d] for d in by_dow.sort_values(ascending=False).head(2).index]

    return {
        "where": where,
        "hotspots": hotspots,
        "nodes": NODES_SNAPPED,
        "when": {
            "by_hour": [int(x) for x in by_hour.values],
            "by_dow": [int(x) for x in by_dow.values],
            "heat": [[int(x) for x in row] for row in heat.values],
        },
        "peak_hours": peak_hours,
        "worst_days": worst_days,
        "top_factors": risk_model.top_factors(),
        "method": (
            "Road network and incident locations: real street geometry (OpenStreetMap). "
            "Incident timing, severity and counts: representative sample from documented "
            "pedestrian-crash patterns. Not real recorded incidents."
        ),
        "n_incidents": int(len(scored)),
        "n_fatal": int((scored.severity == 3).sum()),
    }
