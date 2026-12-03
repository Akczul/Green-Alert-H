import { afterEach, expect, it, vi } from 'vitest';
import { esperarFirebaseWorker } from './firebase-worker-ready';

afterEach(() => vi.useRealTimers());

it('rechaza la instalación fallida sin continuar con una suscripción push', async () => {
  const worker = new window.EventTarget(); worker.state = 'installing';
  const result = esperarFirebaseWorker({ installing: worker });
  const rejected = expect(result).rejects.toThrow('No se pudo activar');
  worker.state = 'redundant'; worker.dispatchEvent(new Event('statechange'));
  await rejected;
});

it('limita la espera y retira el listener si el navegador no activa el worker', async () => {
  vi.useFakeTimers();
  const worker = new window.EventTarget(); worker.state = 'installing';
  const remove = vi.spyOn(worker, 'removeEventListener');
  const result = esperarFirebaseWorker({ installing: worker }, 100);
  const rejected = expect(result).rejects.toThrow('Se agotó la espera');
  await vi.advanceTimersByTimeAsync(100);
  await rejected;
  expect(remove).toHaveBeenCalledWith('statechange', expect.any(Function));
});
