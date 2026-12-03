import copy

import pytest
from types import SimpleNamespace
from greenalert_analytics.runtime import ComputeRuntime
from greenalert_analytics.training import prepare_training, train_parallel, train_sequential

from greenalert_analytics.ml import forecast_job, train_job
from scripts.synthetic import training_payload


def test_reproducible_training_and_future_independence():
    payload = training_payload()
    a = train_job(payload)
    b = train_job(payload)
    assert a == b
    assert a["metrics"]["train_through"] < a["metrics"]["test_from"]
    assert a["metrics"]["mae"] < a["metrics"]["baseline_lag1_mae"]
    assert a["metrics"]["train_samples"] + a["metrics"]["test_samples"] == a["fit_samples"]
    assert "sintética" in a["warning"]
    prediction = forecast_job({**payload, "horizon_weeks": 3}, a)
    assert prediction["synthetic"]
    assert all(len(z["predictions"]) == 3 for z in prediction["zones"])
    assert all(p["expected_reports"] >= 0 for z in prediction["zones"] for p in z["predictions"])


def test_unknown_zone_rejected():
    payload = training_payload()
    model = train_job(payload)
    payload["histories"][0]["zone_id"] = "0.0000:0.0000"
    with pytest.raises(ValueError, match="Zona"):
        forecast_job({**payload, "horizon_weeks": 1}, model)


def test_holdout_has_no_future_target_in_features():
    # Alterar solo el último objetivo no cambia su predicción ni objetivos anteriores.
    payload = training_payload()
    altered = copy.deepcopy(payload)
    for h in altered["histories"]:
        h["points"][-1]["count"] += 100
    a, b = train_job(payload), train_job(altered)
    assert a["metrics"]["train_through"] == b["metrics"]["train_through"]
    assert b["metrics"]["mae"] > a["metrics"]["mae"]
    assert a["selection"]["candidates"] == b["selection"]["candidates"]
    assert a["selection"]["selected_alpha"] == b["selection"]["selected_alpha"]


@pytest.mark.asyncio
async def test_parallel_algorithm_equivalent_and_workers_released():
    runtime = ComputeRuntime(SimpleNamespace(cpu_workers=2, max_cpu_jobs=1, compute_timeout_seconds=30))
    try:
        assert len(await runtime.warmup()) == 2
        payload = training_payload()
        expected = train_sequential(payload)
        actual, diagnostics = await train_parallel(runtime, payload)
        assert actual == expected
        assert diagnostics["cv_fit_count"] == 12
        assert len(diagnostics["used_worker_pids"]) == 2
        assert not runtime.slots.locked()
        assert actual["selection"]["holdout_used_for_selection"] is False
    finally:
        runtime.close()


def test_temporal_folds_align_zones_and_never_cross_holdout():
    prepared = prepare_training(training_payload())
    assert all(start % 4 == end % 4 == 0 for start, end in prepared["folds"])
    assert all(start < end <= prepared["stop"] for start, end in prepared["folds"])


@pytest.mark.parametrize("change", ["short", "negative", "bool", "nan", "gap", "duplicate"])
def test_training_rejects_bad_data_before_fitting(change):
    payload = training_payload()
    if change == "short":
        for history in payload["histories"]:
            history["points"] = history["points"][:19]
    elif change == "gap":
        payload["histories"][0]["points"][8]["week"] = "2024-01-01"
    elif change == "duplicate":
        payload["histories"][1]["zone_id"] = payload["histories"][0]["zone_id"]
    else:
        payload["histories"][0]["points"][2]["count"] = {"negative": -1, "bool": True, "nan": float('nan')}[change]
    with pytest.raises(ValueError):
        train_sequential(payload)
