import { FalloCaso } from '../../comun/domain/fallo.js';

export function createConversacion({ responder, limiter, clock, faqs }) {
  return {
    async enviar({ mensaje, sessionId, actor, ip, lat, lng }) {
      const startedAt = clock.now();
      const clean = typeof mensaje === 'string' ? mensaje.trim() : '';
      if (!clean) throw new FalloCaso('validation','El mensaje es requerido.');
      if (clean.length > 500) throw new FalloCaso('validation','El mensaje no puede superar 500 caracteres.');
      if (sessionId !== undefined && (typeof sessionId !== 'string' || sessionId.length > 128))
        throw new FalloCaso('validation','Identificador de conversación inválido.');
      // La clave procede de la conexión/identidad, no de un sessionId que el cliente puede rotar.
      if (!limiter.take(actor?.sub ? `user:${actor.sub}` : `ip:${ip || 'anonymous'}`))
        throw new FalloCaso('saturated','Demasiados mensajes. Intenta nuevamente en un minuto.');
      const result = await responder({mensaje:clean,sessionId,user:actor,lat,lng});
      return {data:{sessionId,respuesta:result.respuesta,intent:result.intent,fuente:result.fuente,sugerencias:result.sugerencias,cards:result.cards,estadoAmbiental:result.estadoAmbiental,latencia_ms:clock.now()-startedAt},message:'Respuesta generada correctamente.'};
    },
    async faqs() { return {data:{grupos:faqs},message:'FAQs obtenidas correctamente.'}; },
  };
}
