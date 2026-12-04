// Adapta almacenamiento SQL existente y entrega push; no duplica consultas ni tokens.
export const createNotificacionPorts = ({notifications,tokens,users,push,failure}) => ({notifications: { create:(...args)=>notifications.create(...args), findByUsuario:(...args)=>notifications.findByUsuario(...args), contarNoLeidas:(...args)=>notifications.contarNoLeidas(...args), marcarLeida:(...args)=>notifications.marcarLeida(...args), marcarTodasLeidas:(...args)=>notifications.marcarTodasLeidas(...args), eliminar:(...args)=>notifications.eliminar(...args) },
tokens: { registrar:(...args)=>tokens.registrar(...args), desactivarPropio:(...args)=>tokens.desactivarPropio(...args) },
users: { findByIdWithDetails:(...args)=>users.findByIdWithDetails(...args) },push,failure});
