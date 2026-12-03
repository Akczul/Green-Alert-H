// Coordina el hook con logout. Esta referencia FCM no es una credencial de sesión.
// Conservarla permite retirar el dispositivo incluso tras recargar y salir antes del delay.
let release = async () => {};
export const setFcmSessionRelease = (callback) => { release = callback; };
export const releaseFcmSession = () => release();
export const cachedFcmToken = () => {
  try { return localStorage.getItem('ga_fcm_token'); } catch { return null; }
};
export const rememberFcmToken = (token) => {
  try {
    if (token) localStorage.setItem('ga_fcm_token', token);
    else localStorage.removeItem('ga_fcm_token');
  } catch { /* El token en memoria sigue disponible para esta pestaña. */ }
};
