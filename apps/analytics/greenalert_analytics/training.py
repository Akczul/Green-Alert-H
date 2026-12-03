"""Pipeline Ridge temporal: validación, selección de alpha paralela, evaluación y artefacto JSON."""
import hashlib
import json
import math
import os
import time

import numpy as np
from sklearn import __version__ as sklearn_version
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from .ml import ALGORITHM_VERSION, FEATURES, features

ALPHAS = (0.1, 1.0, 10.0, 100.0)


def prepare_training(payload):
    """Valida y ordena por semana; separa el holdout sin mezclar zonas del futuro."""
    from .schemas import TrainingRequest
    try:
        payload = TrainingRequest.model_validate(payload).model_dump(mode="json")
    except ValueError:
        raise ValueError("Historial de entrenamiento inválido o insuficiente") from None
    histories = sorted(payload["histories"], key=lambda h: h["zone_id"])
    zones = [h["zone_id"] for h in histories]
    dates = [p["week"] for p in histories[0]["points"]]
    split = len(dates) - max(4, math.ceil((len(dates) - 4) * 0.2))
    counts = [[p["count"] for p in h["points"]] for h in histories]
    x, y, previous = [], [], []
    for i in range(4, len(dates)):
        for h, values in zip(histories, counts):
            x.append(features(values[:i], dates[i], dates[0], h["zone_id"], zones))
            y.append(values[i])
            previous.append(values[i - 1])
    train_weeks = split - 4
    stop = train_weeks * len(zones)
    if stop <= len(FEATURES) + len(zones) - 1:
        raise ValueError("Muestras insuficientes para el número de variables")
    # Tres ventanas expansivas, todas anteriores al holdout externo.
    boundaries = [train_weeks // 2, train_weeks * 2 // 3, train_weeks * 5 // 6, train_weeks]
    folds = [(boundaries[i] * len(zones), boundaries[i + 1] * len(zones)) for i in range(3)]
    if any(start < 2 or end <= start for start, end in folds):
        raise ValueError("Semanas insuficientes para evaluación temporal")
    dataset_hash = hashlib.sha256(json.dumps({"histories": histories,
        "source_kind": payload["source_kind"]}, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    return {"x": np.asarray(x, dtype=np.float64), "y": np.asarray(y, dtype=np.float64),
            "previous": np.asarray(previous, dtype=np.float64), "stop": stop, "folds": folds,
            "dates": dates, "split": split, "zones": zones, "run_id": payload["run_id"],
            "source_kind": payload["source_kind"], "dataset_hash": dataset_hash}


def _estimator(alpha):
    # Cada scaler aprende únicamente con el tramo pasado de su ajuste.
    return make_pipeline(StandardScaler(), Ridge(alpha=alpha, solver="cholesky"))


def fit_candidate_block(prepared, alphas):
    """Trabajo del algoritmo en cada proceso: ajustes Ridge y evaluación temporal de candidatos."""
    started = time.monotonic_ns()
    scores = []
    with threadpool_limits(limits=1):
        for alpha in alphas:
            folds = []
            for start, end in prepared["folds"]:
                model = _estimator(alpha).fit(prepared["x"][:start], prepared["y"][:start])
                prediction = np.maximum(0, model.predict(prepared["x"][start:end]))
                folds.append({"mae": float(mean_absolute_error(prepared["y"][start:end], prediction)),
                              "train_samples": start, "validation_samples": end - start})
            weighted = sum(f["mae"] * f["validation_samples"] for f in folds) / sum(f["validation_samples"] for f in folds)
            scores.append({"alpha": float(alpha), "mae": weighted, "folds": folds})
    return {"scores": scores, "worker_pid": os.getpid(), "fits": len(alphas) * len(prepared["folds"]),
            "started_ns": started, "finished_ns": time.monotonic_ns()}


def finalize_training(prepared, blocks):
    """Selecciona con CV pasada, evalúa en holdout una vez y reajusta para inferencia."""
    candidates = sorted((score for block in blocks for score in block["scores"]), key=lambda s: s["alpha"])
    selected = min(candidates, key=lambda score: (score["mae"], score["alpha"]))
    x, y, stop = prepared["x"], prepared["y"], prepared["stop"]
    with threadpool_limits(limits=1):
        model = _estimator(selected["alpha"]).fit(x[:stop], y[:stop])
        predictions = np.maximum(0, model.predict(x[stop:]))
        metrics = {
            "mae": float(mean_absolute_error(y[stop:], predictions)),
            "rmse": float(math.sqrt(mean_squared_error(y[stop:], predictions))),
            "r2": float(r2_score(y[stop:], predictions)) if len(set(y[stop:])) > 1 else None,
            "baseline_lag1_mae": float(mean_absolute_error(y[stop:], prepared["previous"][stop:])),
            "train_samples": stop, "test_samples": len(y) - stop,
            "train_through": prepared["dates"][prepared["split"] - 1],
            "test_from": prepared["dates"][prepared["split"]], "test_through": prepared["dates"][-1],
            "protocol": "temporal_holdout_one_step_observed_lags",
        }
        model.fit(x, y)
    scaler, ridge = model.steps[0][1], model.steps[1][1]
    # Equivalente numérico al Pipeline, sin persistir pickle ni objetos ejecutables.
    coefficients = ridge.coef_ / scaler.scale_
    intercept = float(ridge.intercept_ - np.dot(coefficients, scaler.mean_))
    return {"model_id": prepared["run_id"], "model_version": ALGORITHM_VERSION,
            "library_version": sklearn_version, "source_kind": prepared["source_kind"],
            "anchor": prepared["dates"][0], "trained_through": prepared["dates"][-1], "zones": prepared["zones"],
            "feature_names": FEATURES + [f"zone:{z}" for z in prepared["zones"][1:]],
            "coefficients": coefficients.tolist(), "intercept": intercept, "metrics": metrics,
            "fit_samples": len(y), "selection": {"algorithm": "StandardScaler + Ridge",
                "selected_alpha": selected["alpha"], "candidates": candidates,
                "cv_folds": 3, "cv_fit_count": len(candidates) * 3, "total_fit_count": len(candidates) * 3 + 2,
                "dataset_hash": prepared["dataset_hash"], "holdout_used_for_selection": False,
                "scaler_mean": scaler.mean_.tolist(), "scaler_scale": scaler.scale_.tolist()},
            "warning": "Validación sintética; no acredita precisión predictiva real." if prepared["source_kind"] == "synthetic" else
                       "Reportes registrados, no contaminación física. Evaluación retrospectiva de un paso; no acredita precisión multisemana ni causalidad ambiental."}


def train_sequential(payload):
    """Referencia comparable: mismas alphas, ventanas, evaluación y ajuste final."""
    prepared = prepare_training(payload)
    return finalize_training(prepared, [fit_candidate_block(prepared, ALPHAS)])


def ml_worker_probe():
    """Precalienta imports de cada proceso; coste separado del benchmark caliente."""
    time.sleep(0.025)
    return os.getpid()


async def train_parallel(runtime, payload, stage=None):
    """Distribuye ajustes de selección del mismo modelo en el pool CPU existente."""
    async def progress(name):
        if stage:
            await stage(name)
    await progress("preprocesamiento")
    prepared = await runtime.execute(prepare_training, payload)
    workers = min(runtime.workers, len(ALPHAS))
    partitions = [tuple(ALPHAS[i::workers]) for i in range(workers)]
    await progress("entrenamiento_paralelo")
    blocks = await runtime.execute_many(fit_candidate_block, [(prepared, part) for part in partitions])
    await progress("evaluacion_y_ajuste_final")
    result = await runtime.execute(finalize_training, prepared, blocks)
    diagnostics = {"mechanism": "ProcessPoolExecutor: ajustes Ridge de seleccion temporal",
        "configured_workers": runtime.workers, "used_worker_pids": sorted({b["worker_pid"] for b in blocks}),
        "cv_fit_count": sum(b["fits"] for b in blocks), "blas_threads_per_worker": 1,
        "blocks": [{k: v for k, v in b.items() if k != "scores"} for b in blocks]}
    return result, diagnostics
