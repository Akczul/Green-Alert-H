// register() puede resolver mientras el worker todavía está instalándose.
export function esperarFirebaseWorker(registration, timeoutMs = 30000) {
  if (registration.active?.state === 'activated') return Promise.resolve();
  const worker = registration.installing || registration.waiting || registration.active;
  if (!worker) return Promise.reject(new Error('Firebase no tiene un service worker disponible.'));
  return new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timer);
      worker.removeEventListener('statechange', check);
      if (error) reject(error); else resolve();
    };
    const check = () => {
      if (worker.state === 'activated') finish();
      else if (worker.state === 'redundant') finish(new Error('No se pudo activar el service worker de Firebase.'));
    };
    const timer = setTimeout(() => finish(new Error('Se agotó la espera del service worker de Firebase.')), timeoutMs);
    worker.addEventListener('statechange', check);
    check();
  });
}
