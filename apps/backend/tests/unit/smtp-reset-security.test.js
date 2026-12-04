import test from 'node:test';
import assert from 'node:assert/strict';
import { smtpOptions } from '../../src/services/email.service.js';
import { createBoundedMailQueue } from '../../src/services/bounded-mail-queue.js';
import { createPasswordResetStore } from '../../src/modules/identidad/adapters/outbound/password-reset-store.js';
import { forgotPassword, passwordResetMailQueue, resetPassword } from '../../src/controllers/auth.controller.js';
import { UsuarioModel } from '../../src/models/usuario.model.js';
import net from 'node:net';
import { enviarCorreo } from '../../src/services/email.service.js';

const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
test('SMTP 587 exige STARTTLS y certificado válido, sin depuración ni cargas remotas', () => {
  const options = smtpOptions({ host: 'smtp.gmail.com', port: 587, user: 'test', pass: 'private' });
  assert.equal(options.requireTLS, true); assert.equal(options.secure, false);
  assert.equal(options.tls.rejectUnauthorized, true); assert.equal(options.tls.minVersion, 'TLSv1.2');
  assert.equal(options.logger, false); assert.equal(options.debug, false);
  assert.equal(options.disableFileAccess, true); assert.equal(options.disableUrlAccess, true);
});

test('SMTP sin STARTTLS no recibe AUTH y el rechazo se sanea antes de llegar al controlador', async t => {
  const old = { ...process.env }; const commands = []; const sockets = new Set();
  const server = net.createServer(socket => {
    sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.write('220 laboratorio SMTP\r\n');
    let buffer = '';
    socket.on('data', data => {
      buffer += data.toString();
      while (buffer.includes('\n')) {
        const end = buffer.indexOf('\n'), line = buffer.slice(0, end).trim(); buffer = buffer.slice(end + 1);
        commands.push(line.split(' ')[0]);
        if (line.startsWith('EHLO')) socket.write('250-laboratorio\r\n250 AUTH PLAIN\r\n');
        else if (line === 'STARTTLS') socket.write('454 TLS no disponible\r\n');
        else socket.write('500 Comando rechazado\r\n');
      }
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.mock.method(console, 'error', () => {});
  Object.assign(process.env, { EMAIL_HOST: '127.0.0.1', EMAIL_PORT: String(server.address().port), EMAIL_USER: 'synthetic',
    EMAIL_PASS: 'synthetic-private', EMAIL_FROM: 'test@example.test', EMAIL_TRANSPORT: 'smtp' });
  try {
    await assert.rejects(enviarCorreo('test@example.test', 'Prueba', '<p>Prueba</p>'), e => e.statusCode === 503 && e.message === 'Servicio de correo temporalmente no disponible.');
    assert.equal(commands.includes('AUTH'), false); assert.equal(commands.includes('STARTTLS'), true);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => server.close(resolve));
    for (const key of Object.keys(process.env)) if (!(key in old)) delete process.env[key];
    Object.assign(process.env, old);
  }
});

test('cola de correo limita capacidad, serializa, recupera tras fallos y libera recursos', async () => {
  let release, failures = 0, peak = 0, active = 0;
  const queue = createBoundedMailQueue({ capacity: 2, reportFailure: () => failures++ });
  assert.equal(queue.enqueue(async () => { peak = Math.max(peak, ++active); await new Promise(r => { release = r; }); active--; throw Error('privado'); }), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(queue.enqueue(async () => { peak = Math.max(peak, ++active); active--; }), true);
  assert.equal(queue.enqueue(async () => assert.fail()), false);
  release(); await queue.settled();
  assert.equal(failures, 1); assert.equal(peak, 1);
  assert.equal(queue.enqueue(async () => {}), true); await queue.settled();
});

test('forgot responde igual si no existe, es federado o falla la consulta; no espera SMTP', async t => {
  let mode = 'missing';
  t.mock.method(UsuarioModel, 'findByEmail', async () => {
    if (mode === 'failed') throw new Error('privado');
    return mode === 'missing' ? null : { activo: 1, password_hash: 'oauth:microsoft' };
  });
  t.mock.method(console, 'error', () => {});
  const bodies = [];
  for (mode of ['missing', 'federated', 'failed']) {
    const res = response(); await forgotPassword({ body: { email: 'authorized@example.test' } }, res, () => assert.fail());
    bodies.push(res.body); assert.equal(res.statusCode, 200); await passwordResetMailQueue.settled();
  }
  assert.deepEqual(bodies[0], bodies[1]); assert.deepEqual(bodies[1], bodies[2]);
});

test('CAS transaccional revoca sesiones antes de commit y revierte si falla la revocación', async () => {
  const calls = []; let fail = false, affected = 1;
  const connection = { async beginTransaction() { calls.push('begin'); },
    async execute(sql, args) {
      if (sql.includes('UPDATE usuarios')) { assert.match(sql, /token_reset = \?/); assert.match(sql, /token_reset_exp > NOW\(\)/);
        assert.match(sql,/auth_version = \?/);assert.match(sql,/EXISTS \(SELECT 1 FROM admin_mfa/);
        assert.deepEqual(args, ['password',7,'hash',0,0,'',0,7]); calls.push('CAS'); return [{ affectedRows: affected }]; }
      calls.push('revoke'); if (fail) throw Error('fallo'); return [{ affectedRows: 2 }];
    }, async commit() { calls.push('commit'); }, async rollback() { calls.push('rollback'); }, release() { calls.push('release'); } };
  const store = createPasswordResetStore({ pool: { getConnection: async () => connection } });
  assert.equal(await store.consume(7, 'hash', 'password'), true);
  assert.deepEqual(calls.splice(0), ['begin', 'CAS', 'revoke', 'commit', 'release']);
  fail = true; await assert.rejects(store.consume(7, 'hash', 'password'));
  assert.deepEqual(calls.splice(0), ['begin', 'CAS', 'revoke', 'rollback', 'release']);
  affected = 0; assert.equal(await store.consume(7, 'hash', 'password'), false);
  assert.deepEqual(calls, ['begin', 'CAS', 'rollback', 'release']);
});

test('reset rechaza expirado y pierde carrera sin cambiar contraseña ni limpiar otro token', async t => {
  let expired = true;
  t.mock.method(UsuarioModel, 'findByResetToken', async () => ({ id_usuario: 7, token_reset_exp: new Date(Date.now() + (expired ? -1000 : 60000)) }));
  t.mock.method(UsuarioModel, 'clearResetToken', async (id, hash) => { assert.equal(id, 7); assert.equal(hash.length, 64); });
  t.mock.method(UsuarioModel, 'consumeResetToken', async () => false);
  for (expired of [true, false]) {
    const res = response(); await resetPassword({ body: { token: 'a'.repeat(64), newPassword: 'Frase nueva bastante segura 901!', confirmPassword: 'Frase nueva bastante segura 901!' } }, res, () => assert.fail());
    assert.equal(res.statusCode, 400); assert.match(res.body.message, /expirado/);
  }
});
