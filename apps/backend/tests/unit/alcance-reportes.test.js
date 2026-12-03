import test from 'node:test';
import assert from 'node:assert/strict';
import { createAlcanceReportes } from '../../src/modules/administracion/application/controlar-alcance-reportes.js';
import { createAlcanceReportesHttp } from '../../src/modules/administracion/adapters/inbound/http-alcance-reportes.js';
import { createMysqlAlcanceReportes } from '../../src/modules/administracion/adapters/outbound/mysql-alcance-reportes.js';

const admin = { sub: 7, rol: 'admin' };
const compose = (actor, context = { rol_propietario: 'ciudadano', asignado: false }) => createAlcanceReportes({
  actores: { findState: async () => ({ rol: 'admin', activo: 1, nivel_admin: 'ambito', ...actor }) },
  reportes: { contexto: async () => context, entidadDestino: async input => ({ id_entidad: input.id_entidad ?? 2 }) },
});
test('admin de organización no modifica reportes sin asignación ni usa claims de ámbito del cliente', async () => {
  await assert.rejects(compose({ ambito_entidad: 2 }).reporte({ ...admin, nivel_admin: 'global' }, 1), { statusCode: 403 });
});
test('admin de organización gestiona el reporte asignado; no puede reasignarlo a otra organización', async () => {
  const usecase = compose({ ambito_entidad: 2 }, { asignado: true });
  await usecase.reporte(admin, 1, { codigo_entidad: 'ENTIDAD-PROPIA' });
  await assert.rejects(usecase.reporte(admin, 1, { id_entidad: 3 }), { statusCode: 403 });
});
test('comunidad administra reportes ciudadanos pero no los creados por cuentas institucionales', async () => {
  await compose({}).reporte(admin, 1);
  await assert.rejects(compose({}, { rol_propietario: 'entidad' }).reporte(admin, 1), { statusCode: 403 });
});
test('ámbito no puede consultar otra entidad ni exportar el conjunto global', async () => {
  const usecase = compose({ ambito_entidad: 2 });
  await usecase.entidad(admin, 2);
  await assert.rejects(usecase.entidad(admin, 3), { statusCode: 403 });
  await assert.rejects(usecase.global(admin), { statusCode: 403 });
});
test('superadmin conserva operaciones globales y por objeto', async () => {
  const usecase = compose({ nivel_admin: 'global' });
  await usecase.global(admin); await usecase.entidad(admin, 9); await usecase.reporte(admin, 1);
});
test('cuenta desactivada, ausente o degradada no se beneficia de claims antiguos', async () => {
  for (const actor of [{ activo: 0 }, { rol: 'ciudadano' }]) await assert.rejects(compose(actor).global(admin), { statusCode: 403 });
  await assert.rejects(createAlcanceReportes({ actores: { findState: async () => null } }).global(admin), { statusCode: 403 });
});
test('reporte inexistente devuelve 404 y otros roles conservan sus comprobaciones originales', async () => {
  await assert.rejects(compose({}, null).reporte(admin, 99), { statusCode: 404 });
  const usecase = createAlcanceReportes({ actores: { findState: () => assert.fail('No consultar para otro rol') } });
  for (const rol of ['moderador', 'ciudadano', 'entidad']) { await usecase.reporte({ rol }, 1); await usecase.global({ rol }); }
});
test('SQL parametriza reporte/ámbito y no interpreta el cero de MySQL como asignación', async () => {
  const adapter = createMysqlAlcanceReportes({ pool: { execute: async (sql, params) => {
    assert.deepEqual(params, [2, 8]); assert.match(sql, /deleted_at IS NULL/); return [[{ asignado: '0' }]];
  } } });
  assert.equal((await adapter.contexto(8, 2)).asignado, false);
});
test('adaptador HTTP rechaza ID inválido antes de consultar SQL y propaga la caída del puerto', async () => {
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  const http = createAlcanceReportesHttp({ alcance: { reporte: () => assert.fail() } });
  await http.reporte({ params: { id: 'abc' } }, res, () => assert.fail()); assert.equal(res.code, 400);
  const failure = new Error('almacén caído'); let caught;
  await createAlcanceReportesHttp({ alcance: { global: async () => { throw failure; } } }).global({ user: admin }, res, e => { caught = e; });
  assert.equal(caught, failure);
});
