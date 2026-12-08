import { parseNotificationPreferences } from './preferencias.js';
export const toPublicUser = (user) => ({
  id_usuario: user.id_usuario,
  uuid: user.uuid,
  nombre: user.nombre,
  apellido: user.apellido,
  email: user.email,
  rol: user.rol,
  id_entidad: user.id_entidad ?? null,
  // Jerarquía administrativa (024): 'global' = superadministrador, 'ambito' = segundo nivel.
  nivel_admin: user.rol === 'admin' ? (user.nivel_admin ?? null) : null,
  ambito_entidad: user.rol === 'admin' ? (user.ambito_entidad ?? null) : null,
  activo: user.activo,
  email_verificado: user.email_verificado,
  avatar_url: user.avatar_url,
  telefono: user.telefono,
  es_oauth: Boolean(user.es_oauth || user.google_id || user.facebook_id || (
    typeof user.password_hash === 'string' && user.password_hash.startsWith('oauth:')
  )),
  has_local_password: Boolean(user.has_local_password || (
    typeof user.password_hash === 'string' && /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(user.password_hash)
  )),
  notification_preferences: parseNotificationPreferences(user.notification_preferences),
  created_at: user.created_at,
});
