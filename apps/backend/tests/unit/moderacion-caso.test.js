import test from 'node:test';
import assert from 'node:assert/strict';
import { decidirActualizacion } from '../../src/modules/moderacion/domain/actualizacion.js';
import { createActualizarReporte } from '../../src/modules/moderacion/application/actualizar-reporte.js';
import { createMysqlEstadisticas } from '../../src/modules/administracion/adapters/outbound/mysql-estadisticas.js';
import { ReporteModel } from '../../src/models/reporte.model.js';
import pool from '../../src/config/database.js';

const reporte = { id_reporte: 1, id_usuario: 7, estado: 'pendiente', titulo: 'Agua', uuid: 'r1' };
const ciudadano = { sub: 7, rol: 'ciudadano' }, moderador = { sub: 8, rol: 'moderador' };
const decidir = (input, user = moderador, extra = {}) => decidirActualizacion({ reporte, user, input, ...extra });
test('propietario solo edita contenido pendiente y no escala estado/severidad', () => {
  assert.deepEqual(decidir({ titulo: 'Río', estado: 'resuelto', nivel_severidad: 'critico' }, ciudadano), { titulo: 'Río' });
  assert.throws(() => decidir({ titulo: 'Río' }, ciudadano, { reporte: { ...reporte, estado: 'en_proceso' } }), { statusCode: 403 });
});
test('un tercero no edita y una entidad asignada solo cambia estado/comentario', () => {
  assert.throws(() => decidir({ titulo: 'Ajeno' }, { rol: 'ciudadano', sub: 9 }), { statusCode: 403 });
  assert.deepEqual(decidir({ estado: 'en proceso', titulo: 'No permitido' }, { rol: 'entidad' }, { isEntidadAsignada: true }), { estado: 'en_proceso' });
});
test('estados terminales no se reabren ni se salta de pendiente a resuelto', () => {
  for (const estado of ['resuelto', 'rechazado']) assert.throws(() => decidir({ estado: 'en_proceso' }, moderador, { reporte: { ...reporte, estado } }), { statusCode: 400 });
  assert.throws(() => decidir({ estado: 'resuelto', observacion: 'Correcto' }), { statusCode: 400 });
});
test('resolver/rechazar exige motivo y mantiene alias y normalización', () => {
  assert.throws(() => decidir({ estado: 'rechazado' }), { statusCode: 400 });
  assert.deepEqual(decidir({ estado: ' RECHAZADO ', motivo: '  Fuera del área  ' }), { estado: 'rechazado', comentario_moderacion: 'Fuera del área' });
});
test('entradas estructuradas o numéricas no alcanzan el writer', () => {
  for (const input of [{ comentario_moderacion: {} }, { titulo: 8 }, { estado: [] }, { nivel_severidad: 'imposible' }, {}]) assert.throws(() => decidir(input), { statusCode: 400 });
});
test('conflicto concurrente no invalida caché ni emite notificaciones', async () => {
  const actualizar = createActualizarReporte({ reportes: { findById: async () => reporte, update: async (id, campos, estado) => {
    assert.equal(estado, 'pendiente'); return false;
  } }, cache: { invalidar: () => assert.fail() }, notificaciones: { crear: () => assert.fail() } });
  await assert.rejects(actualizar({ id: 1, user: moderador, input: { estado: 'en_proceso' } }), { statusCode: 409 });
});
test('escritura precede invalidación y notificación; error SQL se propaga sin éxito ficticio', async () => {
  const order = [], changed = { ...reporte, estado: 'en_proceso' }; let read = 0;
  const ports = { reportes: { findById: async () => ++read === 1 ? reporte : changed, update: async () => { order.push('SQL'); return true; } },
    cache: { invalidar: () => order.push('cache') }, notificaciones: { crear: async () => order.push('notificacion') } };
  assert.deepEqual(await createActualizarReporte(ports)({ id: 1, user: moderador, input: { estado: 'en proceso' } }), { reporte: changed });
  assert.deepEqual(order, ['SQL', 'cache', 'notificacion']);
  const failure = new Error('writer indisponible'); ports.reportes.update = async () => { throw failure; };
  await assert.rejects(createActualizarReporte(ports)({ id: 1, user: moderador, input: { titulo: 'Río' } }), error => error === failure);
});
test('writer compara el estado anterior mediante parámetro SQL', async t => {
  t.mock.method(pool, 'execute', async (sql, params) => {
    assert.match(sql, /deleted_at IS NULL AND estado = \?/); assert.deepEqual(params, ['en_proceso', 1, 'pendiente']); return [{ affectedRows: 0 }];
  });
  assert.equal(await ReporteModel.update(1, { estado: 'en_proceso' }, 'pendiente'), false);
});
for (const [name, scope, params] of [['global', null, []], ['comunidad', { roles: ['ciudadano','moderador'] }, []], ['organización', { roles: ['entidad'], id_entidad: 2 }, [2]]]) {
  test(`estadísticas privadas respetan alcance ${name}`, async () => {
    const statements = [];
    const result = await createMysqlEstadisticas({ pool: { execute: async (sql, values) => {
      statements.push(sql); assert.deepEqual(values, params); return [[{ total: '2', activos: null }]];
    } } }).leer(scope);
    assert.equal(result.usuarios.total, 2); assert.equal(result.usuarios.activos, 0);
    if (name === 'organización') { assert.match(statements[0], /id_entidad=\?/); assert.match(statements[1], /reporte_entidades/); }
    if (name === 'comunidad') for (const sql of statements) assert.match(sql, /'ciudadano','moderador'/);
  });
}
test('el conteo de procesados no se presenta como exactitud o aceptación evaluada', async t => {
  t.mock.method(pool, 'execute', async () => [[{ total_procesados: 5 }]]);
  const result = await ReporteModel.getStatsIA();
  assert.equal(result.total_procesados, 5); assert.equal(result.accuracy.porcentaje, null);
});
