import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from greenalert_analytics.jobs import TrainingJobs
from greenalert_analytics.runtime import ServiceError
from greenalert_analytics.schemas import TrainingRequest
from greenalert_analytics.datasets import training_payload


class Collection:
    def __init__(self, rows=None):
        self.rows = rows or []
        self.create_index = AsyncMock()

    def find(self, query):
        async def cursor():
            for row in self.rows:
                if row['status'] in query['status']['$in']:
                    yield row
        return cursor()

    async def find_one(self, query):
        return next((row for row in self.rows if all(row.get(k) == v for k, v in query.items())), None)

    async def insert_one(self, row):
        self.rows.append(row)

    async def update_one(self, query, change):
        row = await self.find_one(query)
        row.update(change['$set'])


@pytest.mark.asyncio
async def test_restart_recovers_persisted_model_and_marks_unfinished_failed():
    collection = Collection([{'run_id': 'a', 'scope': 'user:1', 'input_hash': 'h', 'status': 'running'},
                             {'run_id': 'b', 'scope': 'user:1', 'input_hash': 'h', 'status': 'queued'}])
    repository = SimpleNamespace(database={'analytics_jobs': collection}, find=AsyncMock(side_effect=[{'input_hash': 'h'}, None]))
    jobs = TrainingJobs(repository, AsyncMock())
    await jobs.initialize()
    assert collection.rows[0]['status'] == 'completed'
    assert collection.rows[0]['model_id'] == 'a'
    assert collection.rows[1]['status'] == 'failed'
    assert collection.rows[1]['error_code'] == 'PROCESS_INTERRUPTED'


@pytest.mark.asyncio
async def test_job_capacity_replay_privacy_and_failure_release():
    collection = Collection()
    entered, release = asyncio.Event(), asyncio.Event()

    async def execute(payload, kind, scope, stage):
        await stage('entrenamiento_paralelo')
        entered.set()
        await release.wait()
        raise ServiceError(504, 'COMPUTE_TIMEOUT', 'sin datos privados')

    jobs = TrainingJobs(SimpleNamespace(database={'analytics_jobs': collection}), execute)
    payload = TrainingRequest.model_validate(training_payload())
    first = await jobs.submit(payload, 'user:1', 'h')
    assert 'payload' not in first and 'input_hash' not in first and 'scope' not in first
    await entered.wait()
    assert (await jobs.submit(payload, 'user:1', 'h'))['run_id'] == first['run_id']
    with pytest.raises(ServiceError) as conflict:
        await jobs.submit(payload, 'user:2', 'h')
    assert conflict.value.status == 409
    with pytest.raises(ServiceError) as full:
        await jobs.submit(TrainingRequest.model_validate(training_payload()), 'user:1', 'another')
    assert full.value.status == 429
    release.set()
    await jobs.close()
    await asyncio.sleep(0)
    assert not jobs.tasks
    assert collection.rows[0]['status'] == 'failed'
    assert collection.rows[0]['error_code'] == 'COMPUTE_TIMEOUT'
