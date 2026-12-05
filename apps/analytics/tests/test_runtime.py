import asyncio
import time
import os
from types import SimpleNamespace

import pytest

from greenalert_analytics.runtime import ComputeRuntime, ServiceError


def crash_worker():
    # Fallo controlado exclusivamente en un hijo del pool de prueba.
    os._exit(7)


def fail_or_wait(fail):
    if fail:
        raise ValueError('Entrada de prueba inválida')
    time.sleep(.2)
    return True


@pytest.mark.asyncio
async def test_dead_worker_returns_503_and_never_leaks_capacity():
    runtime = ComputeRuntime(SimpleNamespace(cpu_workers=1, max_cpu_jobs=1, compute_timeout_seconds=15))
    try:
        for function, args in [(crash_worker, ()), (time.sleep, (0,))]:
            with pytest.raises(ServiceError) as failure:
                await runtime.execute(function, *args)
            assert failure.value.status == 503
            assert runtime.broken
            assert not runtime.slots.locked()
    finally:
        runtime.close()


@pytest.mark.asyncio
async def test_group_error_waits_for_other_child_before_releasing_slot():
    runtime = ComputeRuntime(SimpleNamespace(cpu_workers=2, max_cpu_jobs=1, compute_timeout_seconds=15))
    try:
        with pytest.raises(ServiceError) as failure:
            await runtime.execute_many(fail_or_wait, [(True,), (False,)])
        assert failure.value.status == 422
        assert not runtime.slots.locked()
        assert await runtime.execute(int, 1) == 1
    finally:
        runtime.close()


@pytest.mark.asyncio
async def test_timeout_retains_capacity_until_process_finishes():
    runtime = ComputeRuntime(SimpleNamespace(cpu_workers=1, max_cpu_jobs=1, compute_timeout_seconds=.01))
    try:
        with pytest.raises(ServiceError) as timeout:
            await runtime.execute(time.sleep, .5)
        assert timeout.value.status == 504
        with pytest.raises(ServiceError) as busy:
            await runtime.execute(time.sleep, 0)
        assert busy.value.status == 429
        # Esperar únicamente a nuestro hijo, sin asumir tiempo de arranque en CI.
        for _ in range(100):
            if not runtime.slots.locked():
                break
            await asyncio.sleep(.05)
        assert not runtime.slots.locked()
    finally:
        runtime.close()


@pytest.mark.asyncio
@pytest.mark.parametrize("group", [False, True])
async def test_client_cancellation_keeps_slot_until_actual_cpu_completion_then_recovers(group):
    runtime = ComputeRuntime(SimpleNamespace(cpu_workers=1, max_cpu_jobs=1, compute_timeout_seconds=15))
    try:
        task = asyncio.create_task(runtime.execute_many(time.sleep, [(.4,)]) if group else runtime.execute(time.sleep, .4))
        for _ in range(100):
            if runtime.slots.locked():
                break
            await asyncio.sleep(.005)
        assert runtime.slots.locked()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        with pytest.raises(ServiceError) as busy:
            await runtime.execute(int, 1)
        assert busy.value.status == 429
        for _ in range(200):
            if not runtime.slots.locked():
                break
            await asyncio.sleep(.05)
        assert await runtime.execute(int, 42) == 42
    finally:
        runtime.close()
    with pytest.raises(ServiceError) as closed:
        await runtime.execute(int, 0)
    assert closed.value.status == 503
