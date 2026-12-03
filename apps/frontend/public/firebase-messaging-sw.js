/* global importScripts, firebase, clients */
// Configuración pública generada desde las mismas VITE_FIREBASE_* de la aplicación.
// Nunca incluir aquí la cuenta de servicio ni una clave privada.
importScripts('/firebase-config.js');

// Registrar antes de Firebase para controlar la navegación sin abrir destinos ajenos.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.stopImmediatePropagation();
  const requested = event.notification.data?.link || event.notification.data?.FCM_MSG?.data?.link || '/';
  let destination = new URL('/', self.location.origin);
  try {
    const candidate = new URL(requested, self.location.origin);
    if (candidate.origin === self.location.origin) destination = candidate;
  } catch { /* Un enlace inválido vuelve al inicio. */ }
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const current = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (current) {
      await current.navigate(destination.href);
      return current.focus();
    }
    return clients.openWindow(destination.href);
  })());
});

const settings = self.GREENALERT_FIREBASE;
if (settings?.config) {
  importScripts(`https://www.gstatic.com/firebasejs/${settings.sdkVersion}/firebase-app-compat.js`);
  importScripts(`https://www.gstatic.com/firebasejs/${settings.sdkVersion}/firebase-messaging-compat.js`);
  firebase.initializeApp(settings.config);
  firebase.messaging().onBackgroundMessage((payload) => {
    // Firebase ya muestra los mensajes con notification; evitar duplicados.
    if (payload.notification) return;
    return self.registration.showNotification(payload.data?.title || 'GreenAlert', {
      body: payload.data?.body || '',
      icon: '/aurel.png',
      badge: '/favicon.ico',
      data: { link: payload.data?.link || '/' },
    });
  });
}