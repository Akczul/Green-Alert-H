import test from 'node:test';
import assert from 'node:assert/strict';
import { createMachineLearning } from '../../src/modules/integracion/application/machine-learning.js';
import { createSnapshots } from '../../src/modules/integracion/adapters/outbound/mysql-snapshots.js';

const id = 'd66650b0-a314-4ec6-8742-e80b8bc36732';
test('ML autoriza antes de extraer, limita MySQL global y no confía en atributos del navegador', async () => {
  const calls = [];
  const ml = createMachineLearning({ snapshots: { weekly: async () => { calls.push('sql'); return []; } },
    analytics: { request: async (path, options) => { calls.push({ path, ...options }); return {}; } },
    uuid: () => id, clock: { now: () => 1780000000000 } });
  await assert.rejects(ml.train({ rol: 'ciudadano' }, { source: 'synthetic' }), { statusCode: 403 });
  await assert.rejects(ml.train({ rol: 'admin', nivel_admin: 'ambito' }, { source: 'mysql' }), { statusCode: 403 });
  await assert.rejects(ml.train({ rol: 'admin' }, { source: 'synthetic', rol: 'admin' }), { statusCode: 400 });
  assert.equal(calls.length, 0);
  await assert.rejects(ml.train({ rol: 'admin' }, null), { statusCode: 400 });
  await ml.train({ rol: 'admin', sub: 7 }, { source: 'synthetic' });
  assert.equal(calls[0].scope, 'user:7'); assert.match(calls[0].path, /demo-training-jobs/);
  await ml.train({ rol: 'admin', nivel_admin: 'global', sub: 9 }, { source: 'mysql' });
  assert.equal(calls[1], 'sql'); assert.equal(calls[2].body.source_kind, 'mysql');
});
test('inferencia reutiliza snapshot del ámbito; rechaza ID/horizonte y evita datos del cliente', async () => {
  const calls = [];
  const ml = createMachineLearning({ uuid: () => id, analytics: { request: async (path, options) => { calls.push({ path, options }); return { source_kind: 'synthetic', histories: [] }; } } });
  const actor = { rol: 'moderador', sub: 8 };
  await assert.rejects(ml.forecast(actor, id, null), { statusCode: 400 });
  await assert.rejects(ml.forecast(actor, id, { horizon_weeks: 9 }), { statusCode: 400 });
  await assert.rejects(ml.forecast(actor, '../../secret'), { statusCode: 400 });
  await assert.rejects(ml.forecast(actor, id, { histories: [] }), { statusCode: 400 });
  await ml.forecast(actor, id, { horizon_weeks: 4 });
  assert.equal(calls.length, 2); assert.equal(calls[0].options.scope, 'user:8');
  assert.equal(calls[1].options.body.source_kind, 'synthetic'); assert.equal(calls[1].options.body.horizon_weeks, 4);
});
test('extracción semanal rechaza historial corto en vez de fabricar semanas de entrenamiento', async () => {
  const snapshots = createSnapshots({ pool: { execute: async () => [[{ week: '2026-11-23', zone_id: '1.0000:-76.6500', count: 2 }]] } });
  await assert.rejects(snapshots.weekly(new Date('2026-12-01T00:00:00Z')), { statusCode: 422 });
});
