// Aceptación HTTP/MySQL. Solo permite el sandbox sintético marcado de esta copia.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import dotenv from '../apps/backend/node_modules/dotenv/lib/main.js';
const root = new URL('../', import.meta.url);
const vars = dotenv.parse(await readFile(new URL('.env.integracion', root)));
const marker = JSON.parse(await readFile(new URL('.local/integracion/sandbox.json', root), 'utf8'));
assert.equal(marker.synthetic, true); assert.equal(marker.project, vars.COMPOSE_PROJECT_NAME);
const output = process.env.GREENALERT_SCOPE_OUTPUT;
assert.ok(output, 'Indicar directorio local de evidencia'); await mkdir(output, { recursive: true });
const base = `http://127.0.0.1:${vars.FRONTEND_PORT || 8080}/api`;
const checks = [], tag = randomBytes(5).toString('hex');
// Aislar el contador de intentos de suites previas. No se cambia ningún límite del servidor.
if (process.argv.includes('--reset-synthetic-api')) {
  const restart = spawnSync('docker', ['restart', `${marker.project}-backend-prod-1`], { encoding: 'utf8', windowsHide: true });
  assert.equal(restart.status, 0);
  let ready = false;
  for (let i = 0; i < 30; i++) {
    try { if ((await fetch(base + '/health', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.equal(ready, true, 'El API debe recuperar disponibilidad');
}
const docker = source => {
  const r = spawnSync('docker', ['exec', '-i', `${marker.project}-backend-prod-1`, 'node', '--input-type=module'], {
    cwd: root, input: source, encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024,
  });
  assert.equal(r.status, 0, 'La sonda interna debe terminar sin error (consultar estado local)');
  return JSON.parse(r.stdout.trim().split(/\r?\n/).at(-1));
};
const sql = (query, values = []) => docker(`import pool from './src/config/database.js';const [r]=await pool.execute(${JSON.stringify(query)},${JSON.stringify(values)}); console.log(JSON.stringify(r));await pool.end();`);
async function api(method, route, token, body, expected = 200) {
  const r = await fetch(base + route, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  assert.equal(r.status, expected, `${method} ${route}: se esperaba ${expected}, recibido ${r.status}`);
  return (await r.json()).data;
}
async function check(name, fn) { await fn(); checks.push({ name, status: 'passed' }); console.log('OK: ' + name); }
const profile = n => ({ nombre: 'Auditoria', apellido: 'Sintetica', email: `scope-${n}-${tag}@example.test`, password: 'Las cuencas conservan agua limpia ' + tag });
async function administrator(n, level, entity) {
  const p = profile(n), registered = await api('POST', '/auth/register', null, p, 201);
  sql('UPDATE usuarios SET rol=?, nivel_admin=?, ambito_entidad=?, auth_version=auth_version+1 WHERE id_usuario=? AND email=?', ['admin', level, entity, registered.user.id_usuario, p.email]);
  const code = docker(`import {adminMfa} from './src/bootstrap/admin-mfa.js';const f=await adminMfa.provision(${Number(registered.user.id_usuario)});console.log(JSON.stringify(f.initialCode));process.exit();`);
  return api('POST', '/auth/login', null, { ...p, totp: code });
}
try {
  const entities = sql('SELECT id_entidad, codigo FROM entidades WHERE activo=1 ORDER BY id_entidad LIMIT 2'); assert.equal(entities.length, 2);
  const global = await administrator('global', 'global', null), scoped = await administrator('org', 'ambito', entities[0].id_entidad);
  const owner = await api('POST', '/auth/register', null, profile('ciudadano'), 201);
  const create = title => api('POST', '/reportes', owner.token, { titulo: `DEMOSTRACIÓN ${title} ${tag}`, tipo_contaminacion: 'agua', nivel_severidad: 'alto', direccion: 'Laboratorio sintético', latitud: 1.15, longitud: -76.65 }, 201);
  const assigned = (await create('asignado')).reporte, outside = (await create('sin asignación')).reporte;
  await api('POST', `/reportes/${assigned.id_reporte}/asignaciones`, global.token, { id_entidad: entities[0].id_entidad }, 201);
  await check('Ámbito permite moderar y consultar evidencias de su reporte asignado', async () => {
    await api('PATCH', `/reportes/${assigned.id_reporte}`, scoped.token, { estado: 'en_proceso' });
    await api('GET', `/reportes/${assigned.id_reporte}/evidencias`, scoped.token);
  });
  await check('Ámbito rechaza edición, borrado, evidencias e historial de reporte ajeno', async () => {
    for (const [method, route, body] of [['PATCH', `/reportes/${outside.id_reporte}`, { estado: 'en_proceso' }], ['DELETE', `/reportes/${outside.id_reporte}`], ['GET', `/reportes/${outside.id_reporte}/evidencias`], ['GET', `/integracion/reportes/${outside.id_reporte}/historial`]]) await api(method, route, scoped.token, body, 403);
    assert.equal(sql('SELECT estado, deleted_at FROM reportes WHERE id_reporte=?', [outside.id_reporte])[0].estado, 'pendiente');
  });
  await check('Reasignar por ID o código no permite cruzar organización', async () => {
    for (const body of [{ id_entidad: entities[1].id_entidad }, { codigo_entidad: entities[1].codigo }]) await api('POST', `/reportes/${assigned.id_reporte}/asignaciones`, scoped.token, body, 403);
    await api('GET', `/entidades/${entities[1].id_entidad}/reportes`, scoped.token, undefined, 403);
    await api('GET', '/reportes/export', scoped.token, undefined, 403);
  });
  await check('Estadísticas privadas coinciden con SQL del ámbito y no con el total global', async () => {
    const own = await api('GET', '/admin/usuarios/stats', scoped.token);
    const expected = sql("SELECT COUNT(*) AS n FROM usuarios WHERE rol='entidad' AND id_entidad=? AND deleted_at IS NULL", [entities[0].id_entidad])[0].n;
    assert.equal(Number(own.usuarios.total), Number(expected));
    const all = await api('GET', '/admin/usuarios/stats', global.token); assert.ok(Number(all.usuarios.total) > Number(expected));
  });
  await check('Dos escrituras con el mismo estado esperado solo aceptan una modificación', async () => {
    const result = docker(`import {ReporteModel} from './src/models/reporte.model.js';import pool from './src/config/database.js';console.log(JSON.stringify(await Promise.all([1,2].map(()=>ReporteModel.update(${Number(outside.id_reporte)},{estado:'en_proceso'},'pendiente')))));await pool.end();`);
    assert.deepEqual(result.sort(), [false, true]);
  });
} catch (error) { checks.push({ name: 'Aceptación de ámbito', status: 'failed', message: error.message }); process.exitCode = 1; }
finally { await writeFile(output + '/resultado.json', JSON.stringify({ checkedAt: new Date().toISOString(), project: marker.project, synthetic: true, checks }, null, 2)); }
