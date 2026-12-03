// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { firebaseWorkerScript } from './firebase-worker-config';

const env = { VITE_FIREBASE_API_KEY: 'clave-publica-sintetica', VITE_FIREBASE_PROJECT_ID: 'prueba',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '123', VITE_FIREBASE_APP_ID: 'app-prueba' };
function worker(config = env) {
  const handlers = {};
  let background;
  const context = { URL, clients: { matchAll: vi.fn(async () => []), openWindow: vi.fn(async () => {}) },
    self: { location: { origin: 'https://greenalert.test' }, registration: { showNotification: vi.fn(async () => {}) },
      addEventListener: (name, handler) => { handlers[name] = handler; } },
    firebase: { initializeApp: vi.fn(), messaging: () => ({ onBackgroundMessage: (handler) => { background = handler; } }) },
  };
  context.importScripts = vi.fn((url) => {
    if (url === '/firebase-config.js') runInNewContext(firebaseWorkerScript(config, '12.13.0'), context);
  });
  runInNewContext(readFileSync(new URL('../../public/firebase-messaging-sw.js', import.meta.url), 'utf8'), context);
  return { context, handlers, background };
}
describe('Configuración y notificaciones Firebase', () => {
  it('publica únicamente la configuración web y excluye secretos de servidor', () => {
    const script = firebaseWorkerScript({ ...env, FIREBASE_PRIVATE_KEY: 'secreto-privado', GOOGLE_CLIENT_SECRET: 'secreto-oauth', CLOUDINARY_API_SECRET: 'secreto-cloud' }, '12.13.0');
    expect(script).toContain('clave-publica-sintetica');
    expect(script).not.toMatch(/secreto-|PRIVATE_KEY|CLIENT_SECRET|API_SECRET/);
  });
  it('sin proyecto no inicializa un Firebase ajeno ni descarga el SDK', () => {
    const { context } = worker({});
    expect(context.firebase.initializeApp).not.toHaveBeenCalled();
    expect(context.importScripts).toHaveBeenCalledTimes(1);
  });
  it('no duplica la notificación automática y sí muestra mensajes de datos', async () => {
    const { context, background } = worker();
    await background({ notification: { title: 'Automática' } });
    expect(context.self.registration.showNotification).not.toHaveBeenCalled();
    await background({ data: { title: 'Reporte actualizado', body: 'Estado cambiado', link: '/reportes/1' } });
    expect(context.self.registration.showNotification).toHaveBeenCalledWith('Reporte actualizado', expect.objectContaining({ body: 'Estado cambiado' }));
  });
  it.each(['https://ajeno.test/robar', 'javascript:alert(1)'])('rechaza el destino externo %s', async (link) => {
    const { context, handlers } = worker();
    let done;
    handlers.notificationclick({ notification: { close: vi.fn(), data: { link } }, stopImmediatePropagation: vi.fn(), waitUntil: value => { done = value; } });
    await done;
    expect(context.clients.openWindow).toHaveBeenCalledWith('https://greenalert.test/');
  });
  it('recupera la ruta interna de la notificación automática de Firebase', async () => {
    const { context, handlers } = worker();
    let done;
    handlers.notificationclick({ notification: { close: vi.fn(), data: { FCM_MSG: { data: { link: '/reportes/5' } } } }, stopImmediatePropagation: vi.fn(), waitUntil: value => { done = value; } });
    await done;
    expect(context.clients.openWindow).toHaveBeenCalledWith('https://greenalert.test/reportes/5');
  });
});
