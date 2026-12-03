"""Demostración sintética explícita; nunca inserta reportes ni personas en MySQL."""
import math
import random
from datetime import date, timedelta
from uuid import uuid4


def training_payload(seed=20261124, weeks=104, zones=4, anchor=date(2024, 1, 1)):
    if not 20 <= weeks <= 520 or not 1 <= zones <= 100 or anchor.weekday() != 0:
        raise ValueError("Dimensiones sintéticas inválidas")
    rng = random.Random(seed)
    histories = []
    for z in range(zones):
        points = []
        for i in range(weeks):
            week = anchor + timedelta(weeks=i)
            seasonal = 8 * math.sin(2 * math.pi * week.isocalendar().week / 52.18)
            count = max(0, round(25 + z * 6 + i * .12 + seasonal + rng.gauss(0, 2)))
            points.append({"week": week.isoformat(), "count": count})
        histories.append({"zone_id": f"{1 + z * .05:.4f}:-76.6500", "points": points})
    return {"run_id": str(uuid4()), "source_revision": f"synthetic-weekly-v1-seed-{seed}",
            "source_kind": "synthetic", "histories": histories}
