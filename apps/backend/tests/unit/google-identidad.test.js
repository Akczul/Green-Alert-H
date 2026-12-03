import test from 'node:test';
import assert from 'node:assert/strict';
import { validarIdentidadGoogle } from '../../src/modules/identidad-federada/domain/google-identidad.js';
import { createOAuthState, consumeOAuthState, clearOAuthStates } from '../../src/services/oauth-state.service.js';
import { googleCallback, getGoogleAuthUrl } from '../../src/controllers/auth.controller.js';
import { getOAuthClient, getGoogleUserInfo, exchangeCodeForTokens } from '../../src/services/google-oauth.service.js';

const identity = { sub: 'google-sub', email: 'sintetico@example.test', email_verified: true, nonce: 'intento' };
test('Google exige correo verificado y nonce del intento de autenticación', () => {
  assert.deepEqual(validarIdentidadGoogle(identity, 'intento'), identity);
  for (const payload of [null, { ...identity, sub: '' }, { ...identity, email: '' }, { ...identity, email_verified: false }, { ...identity, email_verified: 'true' }, { ...identity, nonce: 'otro' }]) assert.throws(() => validarIdentidadGoogle(payload, 'intento'));
});
test('un token directo válido sigue requiriendo identidad verificada aunque no use intento de navegador', () => {
  assert.deepEqual(validarIdentidadGoogle(identity), identity);
  assert.throws(() => validarIdentidadGoogle({ ...identity, email_verified: false }));
});
test('nonce se conserva solo en el intento de un uso y no cruza proveedor', () => {
  clearOAuthStates(); const state = createOAuthState('google', { nonce: 'n' });
  assert.deepEqual(consumeOAuthState(state, 'google'), { valid: true, context: { nonce: 'n' } });
  assert.equal(consumeOAuthState(state, 'google').valid, false);
  const other = createOAuthState('google', { nonce: 'n2' });
  assert.equal(consumeOAuthState(other, 'microsoft').valid, false);
});
test('callback con state robado o sin cookie del navegador se rechaza antes del proveedor', async () => {
  for (const cookie of ['', 'ga_google_state=otro']) {
    const state = createOAuthState('google', { nonce: 'nonce-local' });
    const res = { status(c) { this.code = c; return this; }, json(body) { this.body = body; return this; } };
    await googleCallback({ query: { code: 'codigo', state }, headers: { cookie } }, res, () => assert.fail());
    assert.equal(res.code, 400); assert.equal(res.body.message, 'State OAuth invalido.');
  }
});
test('URL OIDC entrega state/nonce y cookie Secure HttpOnly SameSite=Lax acotada al callback', async () => {
  process.env.GOOGLE_CLIENT_ID = 'cliente-sintetico'; process.env.GOOGLE_CALLBACK_URL = 'https://localhost:8443/api/auth/google/callback';
  let bound;
  const res = { cookie(name, value, options) { bound = { name, value, options }; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await getGoogleAuthUrl({}, res, () => assert.fail());
  assert.equal(res.code, 200);
  const url = new URL(res.body.data.authUrl); assert.equal(bound.value, url.searchParams.get('state'));
  assert.equal(bound.name, 'ga_google_state'); assert.equal(bound.options.secure, true); assert.equal(bound.options.httpOnly, true); assert.equal(bound.options.sameSite, 'lax');
  assert.ok(url.searchParams.get('nonce')); assert.match(bound.options.path, /\/auth\/google\/callback$/);
});
test('access token heredado rechaza otra audiencia y correo no verificado antes de asociar cuentas', async t => {
  process.env.GOOGLE_CLIENT_ID = 'cliente-sintetico'; process.env.GOOGLE_CLIENT_SECRET = 'secreto-sintetico';
  const client = getOAuthClient();
  t.mock.method(client, 'getTokenInfo', async () => ({ aud: 'otra-aplicacion' }));
  t.mock.method(globalThis, 'fetch', async () => assert.fail('No consultar perfil con otra audiencia'));
  assert.equal((await getGoogleUserInfo('token-sintetico')).success, false);
  t.mock.restoreAll();
  t.mock.method(client, 'getTokenInfo', async () => ({ aud: 'cliente-sintetico' }));
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ id: 'google', email: 'prueba@example.test', verified_email: false }) }));
  assert.equal((await getGoogleUserInfo('token-sintetico')).success, false);
});

test('intercambio Google entrega PKCE únicamente al endpoint de tokens y exige verificador', async t => {
  process.env.GOOGLE_CLIENT_ID = 'cliente-sintetico'; process.env.GOOGLE_CLIENT_SECRET = 'secreto-sintetico';
  const call = t.mock.method(getOAuthClient(), 'getToken', async options => {
    assert.deepEqual(options, { code: 'codigo-sintetico', codeVerifier: 'verificador-sintetico' });
    return { tokens: { id_token: 'id-sintetico' } };
  });
  assert.equal((await exchangeCodeForTokens('codigo-sintetico')).success, false);
  assert.equal(call.mock.callCount(), 0);
  assert.equal((await exchangeCodeForTokens('codigo-sintetico', 'verificador-sintetico')).success, true);
});

test('cancelación Google consume el intento y no intercambia código ni expone el error remoto', async t => {
  const state = createOAuthState('google', { nonce: 'n', codeVerifier: 'v' });
  const call = t.mock.method(getOAuthClient(), 'getToken', async () => assert.fail());
  const res = { clearCookie() {}, status(c) { this.code = c; return this; }, json(body) { this.body = body; return this; } };
  await googleCallback({ query: { error: 'access_denied', error_description: 'detalle privado', state }, headers: { cookie: 'ga_google_state='+state } }, res, () => assert.fail());
  assert.equal(res.code, 400);
  assert.equal(res.body.message, 'Google canceló o rechazó la autorización.');
  assert.equal(call.mock.callCount(), 0);
  assert.equal(consumeOAuthState(state, 'google').valid, false);
});
