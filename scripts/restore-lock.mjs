import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// Exclusión entre runners, incluida la etapa en frío sin contenedores en ejecución.
// Un cierre forzado deja el lock: no se toma automáticamente un destino parcialmente recuperado.
export function acquireRestoreLock(root) {
  const dir = path.join(root, '.local', 'restore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, '.active.lock'), id = randomUUID();
  let handle;
  try { handle = fs.openSync(file, 'wx'); }
  catch { throw Error('Otra recuperación posee el bloqueo local. Comprueba PID y contenedores aislados antes de retirar un lock obsoleto.'); }
  fs.writeFileSync(handle, JSON.stringify({ id, pid: process.pid }));
  fs.closeSync(handle);
  process.once('exit', () => {
    try { if (JSON.parse(fs.readFileSync(file)).id === id) fs.unlinkSync(file); }
    catch { /* Ante duda se conserva el bloqueo, nunca se fuerza otra recuperación. */ }
  });
}
