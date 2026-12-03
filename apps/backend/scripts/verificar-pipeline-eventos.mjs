// Ejecutar en el contenedor backend-prod. Solo consultas MySQL; hechos sintéticos nuevos en día histórico.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';

const base = process.env.EVENTS_URL;
if (!base || !process.env.EVENTS_SERVICE_TOKEN || !process.env.EVENTS_RECONCILE_TOKEN) throw new Error('Falta configuración de eventos');
async function request(path, body, reconcile = false, status = 200) {
  const response = await fetch(new URL(path, base), { method: body === undefined ? 'GET' : 'POST', redirect: 'error',
    headers: { Authorization: `Bearer ${reconcile ? process.env.EVENTS_RECONCILE_TOKEN : process.env.EVENTS_SERVICE_TOKEN}`,
      'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(reconcile ? 240000 : 35000) });
  assert.equal(response.status, status, `HTTP inesperado en ${path.split('?')[0]}`);
  return (await response.json()).data;
}
const day = '2000-01-08';
const range = 'from=2000-01-08T00:00:00Z&to=2000-01-09T00:00:00Z';
const category = 'cierre_sintetico';
const rows = () => request(`/api/v1/indicators?${range}&category=${category}`);
const totals = values => values.reduce((sum, row) => ({ events: sum.events + row.events, created: sum.created + row.reportsCreated }), { events: 0, created: 0 });
const before = totals(await rows());
const report = randomUUID();
const events = Array.from({ length: 4 }, (_, i) => ({ eventId: randomUUID(), reportId: report, schemaVersion: 1,
  type: i ? 'REPORT_STATUS_CHANGED' : 'REPORT_CREATED', occurredAt: `${day}T12:00:0${i}.000Z`,
  sourceRevision: i + 1, category, severity: 1, zone: 'demo_cierre' }));
const first = await request('/api/v1/events/batches?mode=concurrent', { events });
assert.equal(first.filter(receipt => receipt.created).length, 4);
// Emula ACK perdido: el emisor no usa recibos anteriores y vuelve a entregar los mismos IDs.
const replay = await request('/api/v1/events/batches?mode=concurrent', { events });
assert.equal(replay.every(receipt => !receipt.created), true);
const history = await request(`/api/v1/reports/${report}/events?${range}&limit=100`);
assert.equal(history.length, 4); assert.equal(new Set(history.map(e => e.eventId)).size, 4);
await request('/api/v1/events', { ...events[0], severity: 2 }, false, 409);
const firstProjection = await request(`/api/v1/reconciliation/${day}`, {}, true);
assert.equal(firstProjection.state, 'SUCCESS');
let after;
for (let attempt = 0; attempt < 60; attempt++) {
  after = totals(await rows());
  if (after.events === before.events + 4 && after.created === before.created + 1) break;
  await new Promise(resolve => setTimeout(resolve, 1000));
}
assert.deepEqual(after, { events: before.events + 4, created: before.created + 1 });
const secondProjection = await request(`/api/v1/reconciliation/${day}`, {}, true);
assert.equal(secondProjection.state, 'SUCCESS');
assert.deepEqual(totals(await rows()), after);
const connection = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
let outbox;
try {
  const [[row]] = await connection.query(`SELECT COUNT(*) AS total, SUM(delivered_at IS NULL) AS pending,
    SUM(delivered_at IS NOT NULL) AS delivered FROM integration_outbox`);
  outbox = row;
} finally { await connection.end(); }
console.log(JSON.stringify({ status: 'passed', synthetic: true, day, report_id: report,
  checks: ['Spring lote concurrente → Cassandra', 'replay sin duplicados tras ACK perdido', 'conflicto inmutable HTTP 409',
    'historial Cassandra 4/4', 'reconciliación Druid explícita SUCCESS', 'rollup events=4 y reportsCreated=1', 'segunda reconciliación sin duplicar indicadores'],
  projection_tasks: [firstProjection.taskId, secondProjection.taskId], before, after, outbox,
  limits: 'MySQL consultado sin escrituras. Outbox transaccional se prueba en MySQL aislado con publicador doble; no se afirma transacción distribuida ni actualización en tiempo real.' }, null, 2));
