import { createHash } from 'node:crypto';
import { FalloCaso } from '../../../comun/domain/fallo.js';

// Pwned Passwords: solo cinco caracteres SHA-1; la comparación del sufijo es local.
// SHA-1 identifica una entrada del corpus; las contraseñas de usuarios siguen usando scrypt.
export function createBreachedPasswords({ fetchImpl = fetch, timeoutMs = 4000, limit = 4, maxRanges = 32, ttlMs = 600000, clock = Date.now } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 4) throw Error('Concurrencia inválida');
  const cache = new Map(), pending = new Map();
  const unavailable = () => new FalloCaso('unavailable', 'No se pudo comprobar la seguridad de la contraseña. Reintenta más tarde.');
  async function range(prefix) {
    const cached = cache.get(prefix);
    if (cached && cached.expires > clock()) return cached.hashes;
    cache.delete(prefix);
    if (pending.has(prefix)) return pending.get(prefix);
    if (pending.size >= limit) throw unavailable();
    const task = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let reader;
      try {
        const result = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
          signal: controller.signal, redirect: 'error',
          headers: { 'Add-Padding': 'true', 'User-Agent': 'GreenAlert-password-security' },
        });
        if (result.status !== 200 || !result.body) throw unavailable();
        reader = result.body.getReader();
        const chunks = []; let size = 0;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 2 * 1024 * 1024) throw unavailable();
          chunks.push(Buffer.from(value));
        }
        const hashes = new Set();
        const lines = Buffer.concat(chunks).toString('utf8').trim().split(/\r?\n/);
        for (const line of lines) {
          const match = /^([0-9A-F]{35}):(\d+)$/i.exec(line);
          if (!match) throw unavailable();
          // El relleno del proveedor tiene frecuencia cero: nunca bloquearlo.
          if (Number(match[2]) > 0) hashes.add(match[1].toUpperCase());
        }
        if (cache.size >= maxRanges) cache.delete(cache.keys().next().value);
        cache.set(prefix, { hashes, expires: clock() + ttlMs });
        return hashes;
      } catch { throw unavailable(); }
      finally {
        clearTimeout(timer);
        await reader?.cancel().catch(() => {});
        reader?.releaseLock();
      }
    })();
    pending.set(prefix, task);
    try { return await task; }
    finally { pending.delete(prefix); }
  }
  return {
    async isBlocked(original) {
      const hash = createHash('sha1').update(original, 'utf8').digest('hex').toUpperCase();
      return (await range(hash.slice(0, 5))).has(hash.slice(5));
    },
  };
}
