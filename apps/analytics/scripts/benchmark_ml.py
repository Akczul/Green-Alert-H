"""Benchmark del MISMO algoritmo: 12 ajustes CV + evaluación + reajuste; sin red ni Mongo."""
import asyncio
import json
import os
import platform
import statistics
import time
from pathlib import Path
from types import SimpleNamespace

from greenalert_analytics.datasets import training_payload
from greenalert_analytics.runtime import ComputeRuntime
from greenalert_analytics.training import train_parallel, train_sequential
from scripts.benchmark import Resources, digest


async def main():
    runtime = ComputeRuntime(SimpleNamespace(cpu_workers=2, max_cpu_jobs=1, compute_timeout_seconds=120))
    started = time.perf_counter()
    try:
        pids = await runtime.warmup()
        startup = time.perf_counter() - started
        cases = []
        for weeks, zones in [(104, 4), (520, 100)]:
            payload = training_payload(weeks=weeks, zones=zones)
            # Ambos caminos precalentados con la misma configuración antes de medir.
            train_sequential(payload)
            await train_parallel(runtime, payload)
            repeats = []
            for repeat in range(3):
                async def sequential():
                    with Resources() as resources:
                        result = train_sequential(payload)
                    return result, resources.result()

                async def parallel():
                    with Resources() as resources:
                        result, compute = await train_parallel(runtime, payload)
                    return result, resources.result(), compute

                if repeat % 2:
                    par, pt, compute = await parallel()
                    seq, st = await sequential()
                else:
                    seq, st = await sequential()
                    par, pt, compute = await parallel()
                assert seq == par, "Resultados del algoritmo diferentes"
                blocks = compute["blocks"]
                overlap = max(0, min(b["finished_ns"] for b in blocks) - max(b["started_ns"] for b in blocks)) / 1e9
                repeats.append({"order": "parallel-first" if repeat % 2 else "sequential-first",
                    "sequential": st, "parallel": pt, "algorithm_overlap_seconds": overlap,
                    "worker_pids": compute["used_worker_pids"], "result_sha256": digest(seq)})
            sm = statistics.median(r["sequential"]["wall_seconds"] for r in repeats)
            pm = statistics.median(r["parallel"]["wall_seconds"] for r in repeats)
            cases.append({"source_kind": "synthetic", "seed": 20261124, "weeks": weeks, "zones": zones,
                "records": weeks * zones, "fit_samples": (weeks - 4) * zones,
                "cv_fits": 12, "final_fits": 2, "workers": 2, "repetitions": 3,
                "sequential_median_seconds": sm, "parallel_median_seconds": pm,
                "speedup": sm / pm, "parallel_extra_wall_seconds": pm - sm,
                "equivalent": True, "tolerance": "igualdad exacta de todo el artefacto determinista",
                "dataset_sha256": seq["selection"]["dataset_hash"], "repeats": repeats})
        print(json.dumps({"algorithm": "StandardScaler + Ridge; CV temporal expansiva de alpha",
            "version": "weekly-count-ridge-temporal-v2", "cases": cases, "pool_startup_seconds": startup,
            "worker_pids": pids, "python": platform.python_version(), "platform": platform.platform(),
            "host_logical_cpus": os.cpu_count(), "cpu_quota": Path('/sys/fs/cgroup/cpu.max').read_text().strip(),
            "memory_limit_bytes": Path('/sys/fs/cgroup/memory.max').read_text().strip(),
            "blas_threads": 1, "notes": "Contenedor aislado sin red, pool caliente. Incluye preparación, serialización, coordinación, evaluación y ajuste final. RSS sumado puede contar memoria compartida. La aceleración no se presupone."}, ensure_ascii=False))
    finally:
        runtime.close()


if __name__ == '__main__':
    asyncio.run(main())
