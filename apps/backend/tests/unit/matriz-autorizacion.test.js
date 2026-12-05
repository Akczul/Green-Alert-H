import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { verifyToken, optionalAuth, verifyTokenWhenAllDevicesLogout } from '../../middlewares/auth.middleware.js';
import { seguridad } from '../../src/bootstrap/seguridad.js';
import { CredencialRechazada } from '../../src/modules/identidad/domain/seguridad.js';

const matrix = JSON.parse(await readFile(new URL('../fixtures/arquitectura/autorizacion-rutas.json', import.meta.url)));
const files = { health: 'health', auth: 'auth', reportes: 'reporte', categorias: 'categoria-riesgo', admin: 'admin', chatbot: 'chatbot', notificaciones: 'notificacion', entidades: 'entidad', integracion: 'integracion' };
const actual = new Map();
for (const [prefix, file] of Object.entries(files)) {
  const { default: router } = await import(`../../routes/${file}.routes.js`);
  const inherited = [];
  for (const layer of router.stack) {
    if (!layer.route) { inherited.push(layer.handle); continue; }
    for (const method of Object.keys(layer.route.methods)) actual.set(method.toUpperCase() + ' /' + prefix + (layer.route.path === '/' ? '' : layer.route.path), [...inherited, ...layer.route.stack.map(l => l.handle)]);
  }
}
test('S30 ninguna ruta/método queda fuera de la matriz revisada', () => {
  assert.deepEqual([...actual.keys()].sort(), matrix.routes.map(r => r.method + ' ' + r.path).sort());
  for (const row of matrix.routes) assert.ok(row.scope && row.roles.length && row.authentication);
});
for (const row of matrix.routes) test(`S30 puerta HTTP ${row.method} ${row.path}`, async t => {
  const handles = actual.get(row.method + ' ' + row.path);
  const auth = handles.includes(verifyToken) ? 'required' : handles.includes(optionalAuth) ? 'optional' : handles.includes(verifyTokenWhenAllDevicesLogout) ? 'conditional_logout' : 'public';
  assert.equal(auth, row.authentication);
  const guards = handles.filter(fn => fn.toString().includes('roles.includes(req.user.rol)'));
  if (guards.length) assert.ok(handles.indexOf(verifyToken) < handles.indexOf(guards[0]), 'Autenticar antes de comprobar rol');
  for (const rol of ['ciudadano', 'moderador', 'entidad', 'admin', 'root-inventado']) {
    let allowed = true;
    for (const guard of guards) {
      let passed = false, status;
      guard({ user: { rol } }, { status(code) { status = code; return this; }, json() {} }, () => { passed = true; });
      if (!passed) { assert.equal(status, 403); allowed = false; }
    }
    if (rol !== 'root-inventado' || guards.length) assert.equal(allowed, row.roles.includes(rol), rol);
  }
  if (auth === 'required') {
    t.mock.method(seguridad, 'verificarAcceso', async () => { throw new CredencialRechazada('revocada'); });
    // Middleware productivo real: no confiar en req.user inyectado ni en un rol anterior.
    for (const token of [undefined, 'sesion_desactivada_o_revocada']) {
      let status, passed = false;
      const input = { user: { rol: 'admin' }, headers: token ? { authorization: `Bearer ${token}` } : {} };
      await verifyToken(input, { status(code) { status = code; return this; }, json() {} }, () => { passed = true; });
      assert.equal(passed, false); assert.equal(status, token ? 403 : 401); assert.equal(input.user, undefined);
    }
  }
});
