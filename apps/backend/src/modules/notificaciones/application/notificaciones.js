import { FalloCaso } from '../../comun/domain/fallo.js';
import { validarFcmToken, preferencias } from '../domain/preferencias.js';

// Las escrituras y consultas reciben siempre el propietario autenticado, nunca uno del payload.
export function createNotificaciones({ notifications, tokens, users, push, failure }) {
return {
 async crearNotificacion(payload) {
  try {
   const {allowed,pushEnabled} = preferencias(await users.findByIdWithDetails(payload.id_usuario),payload.tipo);
   if (!allowed) return null;
   const saved = await notifications.create(payload);
   if (pushEnabled) await push({id_usuario:payload.id_usuario,titulo:payload.titulo,mensaje:payload.mensaje,data:{tipo:payload.tipo,referencia_tipo:payload.referencia_tipo,referencia_uuid:payload.referencia_uuid,link:payload.link,uuid:saved?.uuid}});
   return saved;
  } catch(error) { failure(error); return null; }
 },
async listarNotificaciones(input) {
    const idUsuario = input.owner;
    if (!idUsuario) throw new FalloCaso('unauthenticated','No autorizado.');

    const filtroLeida = input.filters?.leida === 'true'
      ? true
      : input.filters?.leida === 'false'
        ? false
        : undefined;

    const data = await notifications.findByUsuario(idUsuario, {
      leida: filtroLeida,
      limit: input.filters?.limit,
      offset: input.filters?.offset,
    });

    
    return { data:data, message:'Notificaciones obtenidas.' };
  
},
async contadorNotificaciones(input) {
    const idUsuario = input.owner;
    if (!idUsuario) throw new FalloCaso('unauthenticated','No autorizado.');

    const no_leidas = await notifications.contarNoLeidas(idUsuario);

    
    return { data:{ no_leidas }, message:'ok' };
  
},
async marcarLeida(input) {
    const idUsuario = input.owner;
    if (!idUsuario) throw new FalloCaso('unauthenticated','No autorizado.');

    const { uuid } = input;
    if (!uuid) throw new FalloCaso('validation','UUID requerido.');

    const ok = await notifications.marcarLeida(uuid, idUsuario);
    if (!ok) throw new FalloCaso('missing','Notificacion no encontrada.');

    return { data:{ uuid }, message:'Notificacion marcada como leida.' };
  
},
async marcarTodasLeidas(input) {
    const idUsuario = input.owner;
    if (!idUsuario) throw new FalloCaso('unauthenticated','No autorizado.');

    const actualizadas = await notifications.marcarTodasLeidas(idUsuario);

    return { data:{ actualizadas }, message:'Notificaciones marcadas como leidas.' };
  
},
async eliminarNotificacion(input) {
    const idUsuario = input.owner;
    if (!idUsuario) throw new FalloCaso('unauthenticated','No autorizado.');

    const { uuid } = input;
    if (!uuid) throw new FalloCaso('validation','UUID requerido.');

    const ok = await notifications.eliminar(uuid, idUsuario);
    if (!ok) throw new FalloCaso('missing','Notificacion no encontrada.');

    return { data:{ uuid }, message:'Notificacion eliminada.' };
  
},
async registrarFcmToken(input) {
    const idUsuario = input.owner;
    if (!idUsuario) throw new FalloCaso('unauthenticated','No autorizado.');

    const token = typeof input.fields?.token === 'string' ? input.fields.token.trim() : input.fields?.token;
    const validationError = validarFcmToken(token);
    if (validationError) throw new FalloCaso('validation',validationError);

    const data = await tokens.registrar({
      id_usuario: idUsuario,
      token,
      user_agent: input.userAgent ?? null,
    });

    return { data:data, message:'Token FCM registrado.' };
  
},
async retirarFcmToken(input) {
    const idUsuario = input.owner;
    if (!idUsuario) throw new FalloCaso('unauthenticated','No autorizado.');
    const token = typeof input.fields?.token === 'string' ? input.fields.token.trim() : input.fields?.token;
    const validationError = validarFcmToken(token);
    if (validationError) throw new FalloCaso('validation',validationError);
    await tokens.desactivarPropio({ id_usuario: idUsuario, token });
    // Idempotente: no revela si existe un token perteneciente a otra cuenta.
    return { data:null, message:'Token FCM retirado.' };
  
},
};
}
