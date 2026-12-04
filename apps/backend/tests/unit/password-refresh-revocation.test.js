import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { changePassword, resetPassword } from '../../src/controllers/auth.controller.js';
import { RefreshTokenModel } from '../../src/models/refresh-token.model.js';
import { UsuarioModel } from '../../src/models/usuario.model.js';

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
};

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

test('changePassword entrega al writer transaccional rol/versión comprobados para revocar sesiones', async (t) => {
  const user = {
    id_usuario: 7,
    email: 'user@example.com',
    rol:'ciudadano',auth_version:3,
    password_hash: hashPassword('Current123'),
  };

  t.mock.method(UsuarioModel, 'findByEmail', async () => user);
  t.mock.method(UsuarioModel, 'updatePassword', async (idUsuario, hash, guard) => {
    assert.deepEqual(guard,{authVersion:3,role:'ciudadano',mfaGuaranteed:false});
    assert.match(hash,/^[a-f0-9]{32}:[a-f0-9]{128}$/);
    return ({
    id_usuario: idUsuario,
  });});

  const req = {
    user: { sub: 7, email: 'user@example.com' },
    body: {
      currentPassword: 'Current123',
      newPassword: 'NewPassword123 nueva frase',
      confirmPassword: 'NewPassword123 nueva frase',
    },
  };
  const res = createResponse();
  const next = t.mock.fn();

  await changePassword(req, res, next);

  assert.equal(res.statusCode, 200);
  assert.equal(UsuarioModel.updatePassword.mock.callCount(), 1);
  assert.equal(UsuarioModel.updatePassword.mock.calls[0].arguments[0], 7);
  assert.equal(next.mock.callCount(), 0);
});

test('resetPassword consume mediante CAS transaccional con revocación de sesiones', async (t) => {
  const resetToken = 'a'.repeat(64);
  const user = {
    id_usuario: 11,
    email: 'reset@example.com',
    rol:'ciudadano',auth_version:0,activo:1,
    token_reset_exp: new Date(Date.now() + 60_000).toISOString(),
  };

  t.mock.method(UsuarioModel, 'findByResetToken', async (tokenHash) => {
    assert.equal(tokenHash, hashToken(resetToken));
    return user;
  });
  t.mock.method(UsuarioModel, 'consumeResetToken', async (id, expected, password) => {
    assert.equal(id, 11); assert.equal(expected, hashToken(resetToken)); assert.match(password, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
    return true;
  });

  const req = {
    body: {
      token: resetToken,
      newPassword: 'rUv9@kP2 mTq5wV',
      confirmPassword: 'rUv9@kP2 mTq5wV',
    },
  };
  const res = createResponse();
  const next = t.mock.fn();

  await resetPassword(req, res, next);

  assert.equal(res.statusCode, 200);
  assert.equal(UsuarioModel.consumeResetToken.mock.callCount(), 1);
  assert.equal(res.body.data.email, user.email);
  assert.equal(next.mock.callCount(), 0);
});
