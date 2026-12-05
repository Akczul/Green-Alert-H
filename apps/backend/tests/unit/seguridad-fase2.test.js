import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBreachedPasswords } from '../../src/modules/identidad/adapters/outbound/breached-passwords.js';
import { loadCompromisedHashes } from '../../src/modules/identidad/adapters/outbound/passwords.js';
import { createParametros } from '../../src/modules/administracion/application/administrar-parametros.js';
import { createMysqlAdministracion } from '../../src/modules/administracion/adapters/outbound/mysql-administracion.js';
import { createRedisCache } from '../../src/modules/zonas-riesgo/adapters/outbound/redis-cache.js';
import { exigirGestionEvidencia, exigirEliminacion } from '../../src/modules/reportes-gestion/domain/permisos.js';
import { autorizarReporte, autorizarEntidad } from '../../src/modules/administracion/domain/alcance-reportes.js';

const sample = 'Frase pública sintética para verificar filtraciones';
const hash = createHash('sha1').update(sample).digest('hex').toUpperCase();
const answer = () => new Response(`${hash.slice(5)}:9\r\n${'0'.repeat(35)}:0\r\n`);
test('S07 solo envía prefijo de cinco caracteres, pide relleno y compara localmente; caché acotada', async () => {
  let calls = 0;
  const checker = createBreachedPasswords({ fetchImpl: async (url, options) => {
    calls++; assert.equal(url, `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
    assert.equal(options.headers['Add-Padding'], 'true');
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(!JSON.stringify(options).includes(sample)); return answer();
  } });
  assert.equal(await checker.isBlocked(sample), true);
  assert.equal(await checker.isBlocked(sample), true); assert.equal(calls, 1);
});
test('S07 fallo, respuesta inválida y timeout no aceptan una contraseña sin verificar; luego recupera', async () => {
  for (const result of [() => new Response('no válido'), () => new Response('', { status: 503 }), () => { throw Error('privado'); }]) {
    const checker = createBreachedPasswords({ fetchImpl: result });
    await assert.rejects(checker.isBlocked(sample), e => e.kind === 'unavailable' && !e.message.includes('privado'));
  }
  let calls = 0;
  const checker = createBreachedPasswords({ timeoutMs: 20, fetchImpl: async (_, { signal }) => {
    if (++calls > 1) return answer();
    await new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('abortado')), { once: true }));
  } });
  await assert.rejects(checker.isBlocked(sample), { kind: 'unavailable' });
  assert.equal(await checker.isBlocked(sample), true);
});
test('S07 solicitudes del mismo rango comparten llamada; saturación sin cola', async () => {
  let release, calls = 0;
  const checker = createBreachedPasswords({ limit: 1, fetchImpl: async () => { calls++; await new Promise(r => { release = r; }); return answer(); } });
  const a = checker.isBlocked(sample), b = checker.isBlocked(sample);
  await assert.rejects(checker.isBlocked('otra frase pública diferente'), { kind: 'unavailable' });
  release(); assert.deepEqual(await Promise.all([a, b]), [true, true]); assert.equal(calls, 1);
});
test('S07 relleno de frecuencia cero no bloquea; caché caduca y no crece sin límite', async () => {
  let now = 0, calls = 0;
  const checker = createBreachedPasswords({ maxRanges: 1, ttlMs: 10, clock: () => now,
    fetchImpl: async () => { calls++; return new Response(`${hash.slice(5)}:0`); } });
  assert.equal(await checker.isBlocked(sample), false);
  await checker.isBlocked(sample); assert.equal(calls, 1);
  now = 11; await checker.isBlocked(sample); assert.equal(calls, 2);
  await checker.isBlocked('otra entrada sintética de otro rango');
  await checker.isBlocked(sample); assert.equal(calls, 4);
});
test('S07 corpus offline reproducible: BOM/CRLF, duplicados, integridad y rechazo de vacío', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'greenalert-corpus-')), file = join(dir, 'corpus.txt');
  try {
    const data = `\uFEFF${'A'.repeat(64)}\r\n${'a'.repeat(64)}\r\n`;
    await writeFile(file, data);
    assert.deepEqual(loadCompromisedHashes(file, createHash('sha256').update(data).digest('hex')), ['a'.repeat(64)]);
    assert.throws(() => loadCompromisedHashes(file, '0'.repeat(64)), /Integridad/);
    await writeFile(file, ''); assert.throws(() => loadCompromisedHashes(file), /vacío/);
  } finally { await rm(dir, { recursive: true }); }
});
test('S24 parámetros: lista cerrada, privilegio global y revisión requerida antes del puerto', async () => {
  let writes = 0;
  const service = createParametros({ repositorio: { listar: async () => [], cambiar: async data => { writes++; return data; } } });
  const root = { sub: 1, rol: 'admin', nivel_admin: 'global' }, scoped = { sub: 2, rol: 'admin', nivel_admin: 'ambito' };
  assert.equal(await service.pagina(scoped, 'usuarios'), 20);
  await assert.rejects(service.listar(scoped), { statusCode: 403 });
  for (const [key, value, rev] of [['MFA_ENABLED', 10, 0], ['constructor', 20, 0], ['__proto__', 20, 0], ['usuarios.pagina_por_defecto', 101, 0], ['usuarios.pagina_por_defecto', 20, -1]]) {
    await assert.rejects(service.cambiar(root, key, value, rev), { statusCode: 400 });
  }
  await assert.rejects(service.cambiar(scoped, 'usuarios.pagina_por_defecto', 20, 0), { statusCode: 403 });
  assert.equal(writes, 0); await service.cambiar(root, 'usuarios.pagina_por_defecto', 30, 0); assert.equal(writes, 1);
});
test('S30 revalida revocación, ámbito y versión dentro de la transacción; siempre libera', async () => {
  const target = { id_usuario: 10, rol: 'entidad', id_entidad: 8, activo: 1 };
  for (const actor of [null, { id_usuario: 1, activo: 0 }, { id_usuario: 1, activo: 1, auth_version: 2 },
    { id_usuario: 1, rol: 'admin', nivel_admin: 'ambito', ambito_entidad: 7, activo: 1, auth_version: 1 }]) {
    let released = 0, rolledBack = 0, updates = 0;
    const conn = { beginTransaction: async () => {}, rollback: async () => { rolledBack++; }, release: () => { released++; },
      execute: async sql => { if (sql.startsWith('UPDATE')) updates++; return [sql.includes("WHERE rol = 'admin'") ? actor ? [actor] : [] : [target]]; } };
    const port = createMysqlAdministracion({ pool: { getConnection: async () => conn }, jerarquiaDisponible: async () => true });
    await assert.rejects(port.cambios.aplicar({ actorId: 1, actorVersion: 1, targetId: 10, accion: 'desactivar', anterior: { activo: 1 }, cambio: { activo: 0 } }), { statusCode: 403 });
    assert.equal(updates, 0); assert.equal(released, 1); assert.equal(rolledBack, 1);
  }
});
test('D38 Redis acota órdenes pendientes incluso tras timeout y recupera al terminar', async () => {
  const resolvers = []; let calls = 0;
  const client = { on() {}, isReady: true, get: () => { calls++; return new Promise(r => resolvers.push(r)); } };
  const cache = createRedisCache({ client });
  const requests = Array.from({ length: 40 }, () => cache.get('demo', '1'));
  await new Promise(r => setTimeout(r, 650)); await Promise.all(requests);
  assert.equal(calls, 16); await cache.get('otro', '1'); assert.equal(calls, 16);
  resolvers.forEach(r => r(null)); await new Promise(r => setImmediate(r));
  const recovery = cache.get('recuperado', '1'); await new Promise(r => setImmediate(r));
  assert.equal(calls, 17); resolvers.at(-1)(null); assert.equal(await recovery, null);
});

// Matriz de objetos: complementa las puertas HTTP; estas reglas nunca sustituyen la sesión vigente.
for (const rol of ['ciudadano', 'entidad', 'moderador', 'admin']) for (const own of [true, false]) {
  for (const estado of ['pendiente', 'en_proceso', 'resuelto', 'rechazado']) test(`S30 propiedad ${rol} propio=${own} estado=${estado}`, () => {
    const actor = { sub: 1, rol }, report = { id_usuario: own ? 1 : 2, estado };
    const privileged = ['admin', 'moderador'].includes(rol);
    if (own || privileged) assert.doesNotThrow(() => exigirGestionEvidencia(report, actor));
    else assert.throws(() => exigirGestionEvidencia(report, actor), { kind: 'forbidden' });
    if (privileged || (own && estado === 'pendiente')) assert.doesNotThrow(() => exigirEliminacion(report, actor));
    else assert.throws(() => exigirEliminacion(report, actor), { kind: 'forbidden' });
  });
}
for (const nivel of ['global', 'comunidad', 'organizacion']) for (const assigned of [true, false]) for (const ownerRole of ['ciudadano', 'entidad']) {
  test(`S30 ámbito ${nivel} asignado=${assigned} autor=${ownerRole}`, () => {
    const actor = { rol: 'admin', nivel_admin: nivel === 'global' ? 'global' : 'ambito', ambito_entidad: nivel === 'organizacion' ? 7 : null };
    const report = { asignado: assigned, rol_propietario: ownerRole };
    const allowed = nivel === 'global' || (nivel === 'organizacion' ? assigned : ownerRole === 'ciudadano');
    if (allowed) assert.doesNotThrow(() => autorizarReporte(actor, report));
    else assert.throws(() => autorizarReporte(actor, report), { statusCode: 403 });
    for (const entity of [7, 8]) {
      if (nivel === 'global' || (nivel === 'organizacion' && entity === 7)) assert.doesNotThrow(() => autorizarEntidad(actor, entity));
      else assert.throws(() => autorizarEntidad(actor, entity), { statusCode: 403 });
    }
  });
}
