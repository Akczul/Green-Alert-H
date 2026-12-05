import asyncio
import multiprocessing
import time
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool


class ServiceError(Exception):
    def __init__(self, status, code, message):
        self.status, self.code, self.message = status, code, message


class ComputeRuntime:
    """Sin cola ilimitada. Un timeout HTTP conserva el cupo hasta terminar el hijo."""
    def __init__(self, settings):
        self.workers = settings.cpu_workers
        self.pool = ProcessPoolExecutor(max_workers=settings.cpu_workers,
                                       mp_context=multiprocessing.get_context("spawn"))
        self.slots = asyncio.Semaphore(settings.max_cpu_jobs)
        self.timeout = settings.compute_timeout_seconds
        self.broken = False
        self.closed = False

    def available(self):
        if self.closed or self.broken:
            raise ServiceError(503, "COMPUTE_UNAVAILABLE", "Proceso de cálculo no disponible; requiere reinicio del servicio")

    async def warmup(self):
        from .training import ml_worker_probe
        pids, deadline = set(), time.monotonic() + 20
        while len(pids) < self.workers:
            pids.update(await self.execute_many(ml_worker_probe, [()] * self.workers, timeout=20))
            if time.monotonic() > deadline:
                raise ServiceError(503, "COMPUTE_UNAVAILABLE", "No se iniciaron todos los procesos CPU")
        return sorted(pids)

    async def execute_many(self, function, arguments, timeout=None):
        """Un grupo acotado; mantiene el cupo hasta finalizar TODOS sus hijos, incluso si uno falla."""
        if not 1 <= len(arguments) <= self.workers:
            raise ValueError("Grupo CPU fuera del límite de trabajadores")
        self.available()
        try:
            await asyncio.wait_for(self.slots.acquire(), timeout=0.05)
        except TimeoutError:
            raise ServiceError(429, "COMPUTE_BUSY", "Capacidad de cálculo ocupada; reintente más tarde") from None

        async def group():
            futures = []
            try:
                for args in arguments:
                    futures.append(asyncio.get_running_loop().run_in_executor(self.pool, function, *args))
            except BaseException:
                if futures:
                    await asyncio.gather(*futures, return_exceptions=True)
                raise
            results = await asyncio.gather(*futures, return_exceptions=True)
            for result in results:
                if isinstance(result, BaseException):
                    raise result
            return results

        task = asyncio.create_task(group())

        def finished(done):
            self.slots.release()
            if not done.cancelled():
                done.exception()

        task.add_done_callback(finished)
        try:
            return await asyncio.wait_for(asyncio.shield(task), timeout=self.timeout if timeout is None else timeout)
        except TimeoutError:
            raise ServiceError(504, "COMPUTE_TIMEOUT", "Cálculo excedió el tiempo permitido; no se guardó resultado") from None
        except BrokenProcessPool:
            self.broken = True
            raise ServiceError(503, "COMPUTE_UNAVAILABLE", "Proceso de cálculo no disponible; requiere reinicio del servicio") from None
        except ValueError as exc:
            raise ServiceError(422, "INVALID_ANALYSIS", str(exc)) from None

    async def execute(self, function, *args):
        self.available()
        try:
            await asyncio.wait_for(self.slots.acquire(), timeout=0.05)
        except TimeoutError:
            raise ServiceError(429, "COMPUTE_BUSY", "Capacidad de cálculo ocupada; reintente más tarde")
        try:
            future = asyncio.get_running_loop().run_in_executor(self.pool, function, *args)
        except BrokenProcessPool:
            self.slots.release()
            self.broken = True
            raise ServiceError(503, "COMPUTE_UNAVAILABLE", "Proceso de cálculo no disponible; requiere reinicio del servicio") from None
        except BaseException:
            self.slots.release()
            raise

        def finished(task):
            self.slots.release()
            # Consumir excepciones aun cuando el cliente ya haya cancelado.
            if not task.cancelled():
                task.exception()

        future.add_done_callback(finished)
        try:
            return await asyncio.wait_for(asyncio.shield(future), timeout=self.timeout)
        except TimeoutError:
            raise ServiceError(504, "COMPUTE_TIMEOUT", "Cálculo excedió el tiempo permitido; no se guardó resultado")
        except ValueError as exc:
            raise ServiceError(422, "INVALID_ANALYSIS", str(exc)) from None
        except BrokenProcessPool:
            self.broken = True
            raise ServiceError(503, "COMPUTE_UNAVAILABLE", "Proceso de cálculo no disponible; requiere reinicio del servicio") from None

    def close(self):
        self.closed = True
        self.pool.shutdown(wait=True, cancel_futures=True)
