import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';

process.env.RATE_LIMIT_AUTH_MAX = '2';
process.env.GOOGLE_CLIENT_ID = 'cliente-sintetico.apps.googleusercontent.com';
process.env.GOOGLE_CALLBACK_URL = 'https://localhost:8443/api/auth/google/callback';
const { default: authRouter } = await import('../../routes/auth.routes.js');

test('OAuth limita generación de state y callbacks por IP antes de consultar proveedores', async () => {
  const app = express();
  app.use('/auth', authRouter);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}/auth`;
    for (let i = 0; i < 2; i++) {
      const response = await fetch(base + '/google/url');
      assert.equal(response.status, 200);
      const url = new URL((await response.json()).data.authUrl);
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    }
    for (const path of ['/google/url', '/google/callback', '/facebook/url', '/facebook/callback', '/microsoft/url']) {
      const response = await fetch(base + path);
      assert.equal(response.status, 429, path);
      assert.ok(response.headers.get('retry-after'));
      assert.equal((await response.json()).status, 'error');
    }
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
