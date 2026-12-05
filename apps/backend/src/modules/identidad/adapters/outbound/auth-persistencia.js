// Puentes al almacenamiento vigente: las consultas SQL y sus transacciones no se duplican.
export function createAuthPersistencia({usuarios,refresh,seguridad,sessionLimits}) {
 return {
  usuarios:{
   porId:(...a)=>usuarios.findById(...a),porCorreo:(...a)=>usuarios.findByEmail(...a),
   guardarOtp:(...a)=>usuarios.setOtp(...a),marcarSolicitudOtp:(...a)=>usuarios.updateOtpLastRequest(...a),
   ultimaSolicitudOtp:(...a)=>usuarios.getOtpLastRequest(...a),guardarReset:(...a)=>usuarios.setResetToken(...a),
   actualizarAvatar:(...a)=>usuarios.updateAvatar(...a),
  },
  sesiones:{
   iniciar:(...a)=>seguridad.iniciarSesion(...a),revocar:(...a)=>seguridad.revocarSesion(...a),revocarTodas:(...a)=>seguridad.revocarTodas(...a),
   leerRefresh:(...a)=>refresh.findActiveByHash(...a),rotar:(...a)=>refresh.rotate(...a),
   comprobarLimites:(sid,userId)=>sessionLimits?sessionLimits.check(sid,userId,false):true,
  },
 };
}
