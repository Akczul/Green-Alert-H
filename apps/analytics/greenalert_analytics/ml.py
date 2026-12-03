"""Regresión múltiple con evaluación temporal y artefacto JSON sin pickle."""
import math
from datetime import date, timedelta

import numpy as np

ALGORITHM_VERSION = "weekly-count-ridge-temporal-v2"
FEATURES = ["lag_1", "lag_2", "mean_4", "season_sin", "season_cos", "trend_weeks"]


def features(history, target, anchor, zone, zones):
    target = date.fromisoformat(target) if isinstance(target, str) else target
    anchor = date.fromisoformat(anchor) if isinstance(anchor, str) else anchor
    week = target.isocalendar().week
    return [history[-1], history[-2], sum(history[-4:]) / 4,
            math.sin(2 * math.pi * week / 52.18), math.cos(2 * math.pi * week / 52.18),
            (target - anchor).days / 7] + [int(zone == z) for z in zones[1:]]


def train_job(payload):
    """Puente compatible al pipeline secuencial de entrenamiento."""
    from .training import train_sequential
    return train_sequential(payload)


def forecast_job(payload, model):
    if model["model_version"] not in (ALGORITHM_VERSION, "weekly-count-ols-v1"):
        raise ValueError("Versión del modelo incompatible")
    output = []
    for h in payload["histories"]:
        if h["zone_id"] not in model["zones"]:
            raise ValueError("Zona no presente en el entrenamiento")
        last = date.fromisoformat(h["points"][-1]["week"])
        if last < date.fromisoformat(model["trained_through"]):
            raise ValueError("La historia de inferencia precede al fin del entrenamiento")
        counts = [p["count"] for p in h["points"]]
        predictions = []
        for i in range(1, payload["horizon_weeks"] + 1):
            target = last + timedelta(weeks=i)
            x = features(counts, target, model["anchor"], h["zone_id"], model["zones"])
            prediction = max(0.0, float(np.dot(x, model["coefficients"]) + model["intercept"]))
            if not math.isfinite(prediction) or prediction > 1_000_000:
                raise ValueError("Predicción fuera del rango operativo")
            counts.append(prediction)
            predictions.append({"week": target.isoformat(), "expected_reports": prediction})
        output.append({"zone_id": h["zone_id"], "predictions": predictions})
    synthetic = "synthetic" in (model["source_kind"], payload["source_kind"])
    return {"model_id": model["model_id"], "model_version": model["model_version"],
            "training_source_kind": model["source_kind"], "inference_source_kind": payload["source_kind"],
            "synthetic": synthetic,
            "warning": "Datos sintéticos; no acredita precisión predictiva real." if synthetic else model["warning"], "zones": output}
