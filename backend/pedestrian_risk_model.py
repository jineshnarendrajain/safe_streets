"""
XGBoost pedestrian risk-score model.

Features: lat, lon, hour, dow, dist_to_nearest_blackspot_km, local_incident_density.
Target: severity-weighted risk (severity 1/2/3, lightly smoothed) — a regression,
not a classifier, so scores form a continuous risk surface.

Self-trains from data.py and pickles to models/ if no saved model is found, so a
fresh clone just works with: uvicorn main:app --reload
"""
import os
import pickle

import numpy as np
import pandas as pd
from sklearn.model_selection import KFold
from sklearn.metrics import r2_score, mean_absolute_error
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor

from data import NODES, load_data

MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
MODEL_PATH = os.path.join(MODELS_DIR, "risk_model.pkl")
SCALER_PATH = os.path.join(MODELS_DIR, "scaler.pkl")

FEATURE_COLS = ["lat", "lon", "hour", "dow", "dist_to_nearest_blackspot_km", "local_incident_density"]

PARAMS = dict(n_estimators=100, max_depth=3, learning_rate=0.1, subsample=0.8,
              colsample_bytree=0.8, min_child_weight=2, reg_alpha=0.1, reg_lambda=1.0,
              random_state=42)

METHOD = "Representative sample, XGBoost risk model, severity-weighted. Not real incidents."


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dphi = np.radians(lat2 - lat1)
    dlmb = np.radians(lon2 - lon1)
    a = np.sin(dphi / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dlmb / 2) ** 2
    return 2 * r * np.arcsin(np.sqrt(a))


def add_features(df: pd.DataFrame) -> pd.DataFrame:
    """Adds dist_to_nearest_blackspot_km and local_incident_density (within ~300m)."""
    df = df.copy()
    node_lat = np.array([n[1] for n in NODES])
    node_lon = np.array([n[2] for n in NODES])
    dists = np.stack([haversine_km(df["lat"].values, df["lon"].values, la, lo)
                       for la, lo in zip(node_lat, node_lon)], axis=1)
    df["dist_to_nearest_blackspot_km"] = dists.min(axis=1)

    # ponytail: O(n^2) pairwise distance, fine at n~hundreds; switch to a KD-tree if the dataset grows large.
    lat = df["lat"].values
    lon = df["lon"].values
    density = np.zeros(len(df), dtype=int)
    for i in range(len(df)):
        d = haversine_km(lat[i], lon[i], lat, lon)
        density[i] = int((d <= 0.3).sum()) - 1  # exclude self
    df["local_incident_density"] = density
    return df


def _train():
    df = add_features(load_data())
    X = df[FEATURE_COLS].values
    y = df["severity"].astype(float).values + np.random.default_rng(0).normal(0, 0.05, len(df))

    scaler = StandardScaler()
    Xs = scaler.fit_transform(X)

    kf = KFold(n_splits=5, shuffle=True, random_state=42)
    r2s, maes = [], []
    for tr, te in kf.split(Xs):
        m = XGBRegressor(**PARAMS)
        m.fit(Xs[tr], y[tr])
        pred = m.predict(Xs[te])
        r2s.append(r2_score(y[te], pred))
        maes.append(mean_absolute_error(y[te], pred))

    model = XGBRegressor(**PARAMS)
    model.fit(Xs, y)

    metrics = {"r2_mean": float(np.mean(r2s)), "mae_mean": float(np.mean(maes))}
    citations = [
        "Documented pedestrian-crash time patterns: evening/dusk + morning peaks, higher weekend-night severity.",
        METHOD,
    ]

    os.makedirs(MODELS_DIR, exist_ok=True)
    with open(MODEL_PATH, "wb") as f:
        pickle.dump({"model": model, "metrics": metrics, "feature_cols": FEATURE_COLS,
                     "citations": citations}, f)
    with open(SCALER_PATH, "wb") as f:
        pickle.dump(scaler, f)

    return model, scaler, metrics, citations


def load_or_train():
    if os.path.exists(MODEL_PATH) and os.path.exists(SCALER_PATH):
        with open(MODEL_PATH, "rb") as f:
            saved = pickle.load(f)
        with open(SCALER_PATH, "rb") as f:
            scaler = pickle.load(f)
        return saved["model"], scaler, saved["metrics"], saved["citations"]
    return _train()


class RiskModel:
    def __init__(self):
        self.model, self.scaler, self.metrics, self.citations = load_or_train()

    def top_factors(self, top_n: int = 4):
        importances = self.model.feature_importances_
        order = np.argsort(importances)[::-1][:top_n]
        return [{"feature": FEATURE_COLS[i], "importance": float(importances[i])} for i in order]

    def predict(self, df: pd.DataFrame) -> pd.DataFrame:
        """Adds risk_score + category (Low/Med/High/Critical by quantile) to df."""
        feats = add_features(df) if "dist_to_nearest_blackspot_km" not in df.columns else df
        X = self.scaler.transform(feats[FEATURE_COLS].values)
        raw = self.model.predict(X)
        score = np.clip(raw, 0.5, 4.0)
        out = df.copy()
        out["risk_score"] = score
        q1, q2, q3 = np.quantile(score, [0.5, 0.75, 0.92])
        cats = np.select(
            [score < q1, score < q2, score < q3],
            ["Low", "Medium", "High"],
            default="Critical",
        )
        out["category"] = cats
        out["confidence_band"] = self.metrics["mae_mean"]
        return out


if __name__ == "__main__":
    rm = RiskModel()
    print("metrics:", rm.metrics)
    print("top_factors:", rm.top_factors())
    sample = add_features(load_data().head(5))
    print(rm.predict(sample)[["lat", "lon", "severity", "risk_score", "category"]])
