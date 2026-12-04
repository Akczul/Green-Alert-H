const FCM_TOKEN_MIN_LENGTH = 20;
const FCM_TOKEN_MAX_LENGTH = 4096;

const validarFcmToken = (token) => {
  if (typeof token !== 'string' || !token.trim()) {
    return 'Token FCM requerido.';
  }

  const normalized = token.trim();
  if (
    normalized.length < FCM_TOKEN_MIN_LENGTH ||
    normalized.length > FCM_TOKEN_MAX_LENGTH ||
    /\s/.test(normalized)
  ) {
    return 'Token FCM invalido.';
  }

  return null;
};

const TIPOS_ACTUALIZACION_REPORTE = new Set([
  'reporte_estado',
  'reporte_comentario',
  'reporte_creado',
]);


export { validarFcmToken };
export function preferencias(usuario, tipo) {
 if (!usuario) return { allowed:false,pushEnabled:false };
 const prefs=usuario.notification_preferences ?? {};
 return { allowed: !TIPOS_ACTUALIZACION_REPORTE.has(tipo) || prefs.report_updates !== false, pushEnabled:prefs.push_notifications === true };
}
