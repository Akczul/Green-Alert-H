from datetime import datetime, timezone
from uuid import UUID

import pytest
from pydantic import ValidationError

from greenalert_analytics.schemas import JobEnvelope, SummaryEnvelope


def test_job_contract_preserves_absent_optional_fields_and_rejects_private_payload():
    data = {"run_id": "00000000-0000-4000-8000-000000000001", "status": "queued",
            "stage": "validado", "source_kind": "synthetic",
            "created_at": datetime.now(timezone.utc), "updated_at": datetime.now(timezone.utc)}
    result = JobEnvelope(status="success", data=data).model_dump(mode="json", exclude_unset=True)
    assert "model_id" not in result["data"]
    assert "error_code" not in result["data"]
    with pytest.raises(ValidationError):
        JobEnvelope(status="success", data={**data, "payload": {"private": True}})


def test_summary_rejects_fictitious_nonfinite_metrics_and_allows_empty_history():
    assert SummaryEnvelope(status="success", data=[]).data == []
    row = {"source_kind": "synthetic", "version": "ridge-v2", "runs": 1,
           "mean_mae": float("nan"), "mean_baseline_mae": 1,
           "latest_run_id": UUID(int=1), "latest_at": datetime.now(timezone.utc)}
    with pytest.raises(ValidationError):
        SummaryEnvelope(status="success", data=[row])
