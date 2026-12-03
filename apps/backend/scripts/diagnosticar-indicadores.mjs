// Diagnóstico acotado y de solo lectura: agregados sintéticos, sin credenciales en salida.
const start = Date.parse('2000-01-08T00:00:00Z'), end = Date.parse('2000-01-09T00:00:00Z');
const query = 'SELECT TIME_FLOOR("__time", \'PT1H\') AS "hour", "category", "severity", "zone", SUM("events") AS "events", SUM("reportsCreated") AS "reportsCreated" FROM "greenalert_events_v1" WHERE "__time" >= MILLIS_TO_TIMESTAMP(?) AND "__time" < MILLIS_TO_TIMESTAMP(?) AND "category" = ? GROUP BY 1,2,3,4 ORDER BY 1,2,3,4 LIMIT 10001';
const checks = [
  ['broker-count', 'http://broker:8082/druid/v2/sql', { query: 'SELECT COUNT(*) AS n FROM greenalert_events_v1', context: { timeout: 5000 } }],
  ['broker-indicators', 'http://broker:8082/druid/v2/sql', { query, parameters: [{ type: 'BIGINT', value: start }, { type: 'BIGINT', value: end }, { type: 'VARCHAR', value: 'cierre_sintetico' }], context: { timeout: 5000 } }],
  ['spring-indicators', new URL('/api/v1/indicators?from=2000-01-08T00:00:00Z&to=2000-01-09T00:00:00Z&category=cierre_sintetico', process.env.EVENTS_URL).href],
];
for (const [name, url, body] of checks) {
  const started = Date.now();
  try {
    const response = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.EVENTS_SERVICE_TOKEN}` }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
    const result = await response.json();
    console.log(JSON.stringify({ name, status: response.status, ms: Date.now() - started,
      result: response.ok ? result : { error: result.error, errorClass: result.errorClass, message: result.message || result.errorMessage } }));
  } catch (error) { console.log(JSON.stringify({ name, ms: Date.now() - started, error: error.name, code: error.cause?.code })); }
}
