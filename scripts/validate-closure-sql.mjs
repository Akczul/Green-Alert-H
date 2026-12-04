// Solo MySQL temporal propio; no carga .env ni toca la base operativa.
import assert from 'node:assert/strict';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import mysql from '../apps/backend/node_modules/mysql2/promise.js';
import { startDockerMysql, executeSqlFile } from './mysql-sandbox.mjs';
import { createPasswordResetStore } from '../apps/backend/src/modules/identidad/adapters/outbound/password-reset-store.js';
import { createSnapshots } from '../apps/backend/src/modules/integracion/adapters/outbound/mysql-snapshots.js';
import { createOutbox } from '../apps/backend/src/modules/integracion/adapters/outbound/outbox.js';

const sandbox = await startDockerMysql();
let pool;
const checks = [];
const realEvents = process.argv.includes('--events-real');
// Proceso CLI en el backend ya operativo; no abre puertos ni crea otro servicio.
async function eventBridge(message) {
  const program = `import fs from 'node:fs';
    const input=JSON.parse(fs.readFileSync(0,'utf8'));
    let stage=input.mode;
    try {
    async function request(path,body,reconcile=false){const r=await fetch(new URL(path,process.env.EVENTS_URL),{
      method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+process.env[reconcile?'EVENTS_RECONCILE_TOKEN':'EVENTS_SERVICE_TOKEN'],'Content-Type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(reconcile?240000:35000)});
      if(!r.ok)throw Object.assign(new Error('Dependencia rechazada'),{safeCode:'HTTP_'+r.status});return(await r.json()).data;}
    if(input.mode==='publish')console.log(JSON.stringify(await request('/api/v1/events',input.event)));
    else{const range='from=2000-01-09T00:00:00Z&to=2000-01-10T00:00:00Z';
      const history=await request('/api/v1/reports/'+input.report+'/events?'+range+'&limit=100');
      stage='primera_reconciliacion';
      const a=await request('/api/v1/reconciliation/2000-01-09',{},true);
      stage='primeros_indicadores';
      const first=await request('/api/v1/indicators?'+range+'&category=demo_cierre');
      stage='segunda_reconciliacion';
      const b=await request('/api/v1/reconciliation/2000-01-09',{},true);
      stage='segundos_indicadores';
      const second=await request('/api/v1/indicators?'+range+'&category=demo_cierre');
      console.log(JSON.stringify({history,first,second,states:[a.state,b.state],tasks:[a.taskId,b.taskId]}));}
    } catch(error) { console.log(JSON.stringify({bridge_error:{stage,code:error.safeCode||error.name}})); process.exitCode=1; }`;
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['compose', '-p', 'ga-android-20261125223033', '--env-file', '.env.integracion', '-f', 'compose.datos.yml', '-f', 'compose.apps.yml',
      'exec', '-T', 'backend-prod', 'node', '--input-type=module', '-e', program], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', data => { output += data; });
    child.stderr.resume();
    child.on('error', reject);
    child.on('close', code => {
      try {
        const data = JSON.parse(output);
        if (code || data.bridge_error) reject(new Error(`Puente de eventos: ${data.bridge_error?.stage ?? 'proceso'} / ${data.bridge_error?.code ?? 'CLI_FAILED'}`));
        else resolve(data);
      } catch { reject(new Error('Respuesta de eventos inválida o proceso interrumpido')); }
    });
    child.stdin.end(JSON.stringify(message));
  });
}
try {
  const db = sandbox.admin;
  await db.query('CREATE DATABASE greenalert_cierre_sintetico');
  await db.changeUser({ database: 'greenalert_cierre_sintetico' });
  pool = mysql.createPool({ ...sandbox.config, database: 'greenalert_cierre_sintetico', connectionLimit: 5, timezone: 'Z' });
  await db.query(`CREATE TABLE usuarios (id_usuario INT PRIMARY KEY, password_hash VARCHAR(200), token_reset CHAR(64),
    token_reset_exp DATETIME, auth_version INT DEFAULT 0, activo INT DEFAULT 1, rol VARCHAR(20) DEFAULT 'ciudadano', deleted_at DATETIME, updated_at DATETIME)`);
  await db.query('CREATE TABLE admin_mfa (id_usuario INT PRIMARY KEY)');
  await db.query('CREATE TABLE refresh_tokens (id INT PRIMARY KEY, id_usuario INT, revoked_at DATETIME)');
  const raw = randomBytes(32).toString('hex');
  const token = createHash('sha256').update(raw).digest('hex');
  await db.execute('INSERT INTO usuarios(id_usuario,password_hash,token_reset,token_reset_exp) VALUES (1,?,?,TIMESTAMPADD(MINUTE,30,NOW()))', ['original', token]);
  await db.query('INSERT INTO refresh_tokens VALUES(1,1,NULL),(2,1,NULL)');
  const store = createPasswordResetStore({ pool });
  const outcomes = await Promise.all([store.consume(1, token, 'winner-a'), store.consume(1, token, 'winner-b')]);
  assert.equal(outcomes.filter(Boolean).length, 1);
  const [[user]] = await db.query('SELECT * FROM usuarios WHERE id_usuario=1');
  assert.equal(user.token_reset, null); assert.equal(user.auth_version, 1);
  assert.equal(user.password_hash, outcomes[0] ? 'winner-a' : 'winner-b');
  const [[sessions]] = await db.query('SELECT COUNT(*) AS n FROM refresh_tokens WHERE revoked_at IS NULL');
  assert.equal(sessions.n, 0); assert.equal(await store.consume(1, token, 'reused'), false);
  checks.push('Dos solicitudes simultáneas: un único ganador, token consumido, auth_version incrementada y todas las sesiones revocadas');
  await db.execute('UPDATE usuarios SET token_reset=?, token_reset_exp=TIMESTAMPADD(SECOND,-1,NOW()) WHERE id_usuario=1', [token]);
  assert.equal(await store.consume(1, token, 'expired'), false);
  checks.push('Token vencido rechazado por MySQL, sin depender del reloj del controlador');
  await db.query("UPDATE usuarios SET rol='admin',token_reset_exp=TIMESTAMPADD(MINUTE,30,NOW()) WHERE id_usuario=1");
  const mfaGuard={authVersion:1,role:'admin',mfaGuaranteed:true};
  assert.equal(await store.consume(1,token,'sin-factor',mfaGuard),false);
  await db.query('INSERT INTO admin_mfa VALUES(1)');
  await db.query("UPDATE usuarios SET rol='ciudadano',auth_version=2 WHERE id_usuario=1");
  assert.equal(await store.consume(1,token,'rol-cambio',mfaGuard),false);
  assert.equal(await store.change(1,'cambio-obsoleto',mfaGuard),false);
  await db.query("UPDATE usuarios SET rol='admin' WHERE id_usuario=1");
  await db.query('UPDATE refresh_tokens SET revoked_at=NULL');
  assert.equal(await store.change(1,'admin-con-mfa',{...mfaGuard,authVersion:2}),true);
  const [[changedUser]]=await db.query('SELECT auth_version,token_reset,token_reset_exp FROM usuarios WHERE id_usuario=1');
  assert.equal(changedUser.auth_version,3);assert.equal(changedUser.token_reset,null);assert.equal(changedUser.token_reset_exp,null);
  const [[changedSessions]]=await db.query('SELECT COUNT(*) AS n FROM refresh_tokens WHERE revoked_at IS NULL');assert.equal(changedSessions.n,0);
  assert.equal(await store.consume(1,token,'enlace-anterior'),false);
  checks.push('Política ocho exige factor persistido, rol y versión sin carrera; cambio revoca sesiones en transacción');
  await db.query(`CREATE TABLE reportes (id_reporte INT AUTO_INCREMENT PRIMARY KEY, uuid CHAR(36),
    tipo_contaminacion VARCHAR(64), nivel_severidad VARCHAR(20), latitud DECIMAL(10,6), longitud DECIMAL(10,6),
    estado VARCHAR(20), created_at DATETIME, deleted_at DATETIME)`);
  // 30 semanas causales. Zona nueva solo en holdout: NO debe elegirse como característica.
  for (let i = 0; i < 30; i++) await db.execute(`INSERT INTO reportes
    (uuid,tipo_contaminacion,nivel_severidad,latitud,longitud,estado,created_at) VALUES (?,'demo_cierre','bajo',1.123,-76.627,'resuelto',?)`,
    [randomUUID(), new Date(Date.UTC(2026, 0, 5) + i * 7 * 86400000).toISOString().slice(0, 19).replace('T', ' ')]);
  await db.execute(`INSERT INTO reportes (uuid,tipo_contaminacion,nivel_severidad,latitud,longitud,estado,created_at)
    VALUES (?,'demo_cierre','bajo',2.123,-77.627,'resuelto','2026-07-27')`, [randomUUID()]);
  const histories = await createSnapshots({ pool }).weekly(new Date('2026-08-03T12:00:00Z'));
  assert.equal(histories.length, 1); assert.equal(histories[0].points.length, 30);
  assert.equal(histories[0].zone_id, '1.1000:-76.6500');
  assert.equal(histories[0].points.every(p => p.count === 1), true);
  checks.push('Extracción SQL semanal, cuadrícula, ceros y selección de zonas sin información del holdout');
  await executeSqlFile(db, await readFile(new URL('../apps/backend/migrations/021_integration_outbox_cache.sql', import.meta.url), 'utf8'));
  await db.beginTransaction();
  await db.execute(`INSERT INTO reportes (uuid,tipo_contaminacion,nivel_severidad,estado,created_at) VALUES (?,'demo_cierre','bajo','pendiente',NOW())`, [randomUUID()]);
  await db.rollback();
  let [[count]] = await db.query('SELECT COUNT(*) n FROM integration_outbox'); assert.equal(count.n, 0);
  checks.push('Rollback de reporte también revierte outbox y generación de caché');
  await db.execute(`INSERT INTO reportes (uuid,tipo_contaminacion,nivel_severidad,estado,created_at) VALUES (?,'demo_cierre','bajo','pendiente',NOW())`, [randomUUID()]);
  if (realEvents) await db.query(`UPDATE integration_outbox SET payload=JSON_SET(payload,'$.occurredAt','2000-01-09T12:00:00.000Z')`);
  const received = new Map(); let attempts = 0;
  const receipts = [];
  const outbox = createOutbox({ pool, publish: async event => {
    attempts++; received.set(event.eventId, event);
    if (realEvents) receipts.push(await eventBridge({ mode: 'publish', event }));
    if (attempts === 1) throw new Error('ACK perdido después de persistir');
  } });
  assert.equal((await outbox.drain()).delivered, 0);
  const [[pending]] = await db.query('SELECT * FROM integration_outbox');
  assert.equal(pending.attempts, 1); assert.equal(pending.delivered_at, null);
  assert.equal(pending.last_error, 'DEPENDENCY_UNAVAILABLE');
  await db.query('UPDATE integration_outbox SET available_at=NOW()');
  assert.equal((await outbox.drain()).delivered, 1);
  assert.equal(received.size, 1); assert.equal(attempts, 2);
  assert.equal((await outbox.drain()).selected, 0);
  checks.push('Reintento con el mismo eventId tras ACK perdido; backoff y entrega recuperable (publicador doble de prueba)');
  let projection;
  if (realEvents) {
    assert.deepEqual(receipts.map(r => r.created), [true, false]);
    const event = [...received.values()][0];
    projection = await eventBridge({ mode: 'finalize', report: event.reportId });
    assert.equal(projection.history.length, 1); assert.equal(projection.history[0].eventId, event.eventId);
    assert.deepEqual(projection.states, ['SUCCESS', 'SUCCESS']); assert.deepEqual(projection.first, projection.second);
    assert.equal(projection.first.reduce((sum, r) => sum + r.reportsCreated, 0) >= 1, true);
    checks[checks.length - 1] = 'Outbox MySQL → Spring → Cassandra reales: ACK perdido, replay created=false, una fila de historial';
    checks.push('Dos reconciliaciones Druid SUCCESS y agregados idénticos, sin duplicar el mismo evento');
  }
  console.log(JSON.stringify({ status: 'passed', engine: 'MySQL temporal real', synthetic: true, checks, projection,
    scope: realEvents ? 'Recorrido completo real con un hecho sintético del MySQL aislado; Cassandra/Druid existentes conservados, día 2000-01-09' : 'CAS y extracción SQL reales; publicador outbox simulado, no acredita Cassandra/Druid' }, null, 2));
} finally {
  if (pool) await pool.end();
  await sandbox.stop();
}
