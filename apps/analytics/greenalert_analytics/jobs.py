"""Trabajos de entrenamiento acotados; Mongo conserva estado, entrada agregada y resultado."""
import asyncio
from datetime import datetime, timezone

from pymongo.errors import DuplicateKeyError

from .runtime import ServiceError


def now():
    return datetime.now(timezone.utc)


def public_job(document):
    return {k: v for k, v in document.items() if k not in ("_id", "payload", "input_hash", "scope")}


class TrainingJobs:
    def __init__(self, repository, execute):
        self.repository, self.execute = repository, execute
        self.collection = repository.database["analytics_jobs"]
        self.tasks = set()
        self.lock = asyncio.Lock()

    async def initialize(self):
        await self.collection.create_index("run_id", unique=True, name="job_run_unique")
        await self.collection.create_index([("scope", 1), ("created_at", -1)], name="job_scope_time")
        # Un solo coordinador Uvicorn. Un reinicio nunca aparenta haber terminado un entrenamiento.
        async for job in self.collection.find({"status": {"$in": ["queued", "running"]}}):
            run = await self.repository.find(job["run_id"], job["scope"])
            if run and run["input_hash"] == job["input_hash"]:
                # Recupera una caída después de guardar el modelo y antes de confirmar el job.
                state = {"status": "completed", "stage": "persistido", "model_id": job["run_id"], "updated_at": now()}
            else:
                state = {"status": "failed", "stage": "interrumpido", "error_code": "PROCESS_INTERRUPTED", "updated_at": now()}
            await self.collection.update_one({"run_id": job["run_id"]}, {"$set": state})

    async def find(self, run_id, scope, private=False):
        row = await self.collection.find_one({"run_id": str(run_id), "scope": scope})
        if not row:
            raise ServiceError(404, "JOB_NOT_FOUND", "Trabajo no encontrado en el ámbito")
        return row if private else public_job(row)

    async def submit(self, payload, scope, digest):
        async with self.lock:
            existing = await self.collection.find_one({"run_id": str(payload.run_id)})
            if existing:
                if existing["scope"] != scope or existing["input_hash"] != digest:
                    raise ServiceError(409, "RUN_CONFLICT", "Identificador ya utilizado")
                return public_job(existing)
            # No cola ilimitada ni pools adicionales. Riesgo e inferencia mantienen su cupo CPU.
            if self.tasks:
                raise ServiceError(429, "TRAINING_BUSY", "Ya hay un entrenamiento activo; consulte su estado")
            document = {"run_id": str(payload.run_id), "scope": scope, "input_hash": digest,
                "payload": payload.model_dump(mode="json"), "status": "queued", "stage": "validado",
                "source_kind": payload.source_kind, "created_at": now(), "updated_at": now()}
            try:
                await self.collection.insert_one(dict(document))
            except DuplicateKeyError:
                raise ServiceError(409, "RUN_CONFLICT", "Identificador ya utilizado") from None
            task = asyncio.create_task(self._run(payload, scope))
            self.tasks.add(task)
            task.add_done_callback(self.tasks.discard)
            return public_job(document)

    async def _run(self, payload, scope):
        query = {"run_id": str(payload.run_id), "scope": scope}

        async def stage(name):
            await self.collection.update_one(query, {"$set": {"status": "running", "stage": name, "updated_at": now()}})

        try:
            await stage("extraccion_validada")
            result = await self.execute(payload, "training", scope, stage)
            await self.collection.update_one(query, {"$set": {"status": "completed", "stage": "persistido",
                "model_id": result["data"]["run_id"], "updated_at": now()}})
        except BaseException as exc:
            # No almacenar cuerpos ni excepciones del driver/proveedor en evidencias o respuestas.
            code = exc.code if isinstance(exc, ServiceError) else "TRAINING_FAILED"
            try:
                await self.collection.update_one(query, {"$set": {"status": "failed", "stage": "fallido",
                    "error_code": code, "updated_at": now()}})
            except Exception:
                pass  # El arranque reconciliará estados pendientes si Mongo no está disponible.
            if isinstance(exc, asyncio.CancelledError):
                raise

    async def listing(self, scope):
        rows = await self.collection.find({"scope": scope}, {"payload": 0, "input_hash": 0, "_id": 0, "scope": 0}).sort(
            "created_at", -1).limit(20).to_list(length=20)
        return rows

    async def close(self):
        # Espera trabajos aceptados; no cancela futuros que todavía consumen CPU.
        if self.tasks:
            await asyncio.gather(*list(self.tasks), return_exceptions=True)
