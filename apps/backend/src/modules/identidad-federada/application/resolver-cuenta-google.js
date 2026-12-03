import { FederacionRechazada, exigirCuentaActiva } from '../domain/federacion.js';

// La identidad ya fue verificada por el adaptador Google. Persistencia y CAS son puertos.
export function createResolverCuentaGoogle({ cuentas }) {
  return async ({ googleId,email,nombre,apellido,avatar_url }) => {
    if (!googleId||!email) throw new FederacionRechazada('No se recibio identificacion completa de Google.',400);
    let user=await cuentas.porGoogle(googleId);
    if(!user){
      user=await cuentas.porCorreo(email);
      if(user?.google_id&&user.google_id!==googleId)throw new FederacionRechazada('El correo ya esta vinculado a otra cuenta de Google.',409);
      if(user){
        exigirCuentaActiva(user);
        if(!user.google_id){
          if(!await cuentas.vincularSiDisponible(user.id_usuario,googleId))throw new FederacionRechazada('La cuenta cambió durante la vinculación. Inicia sesión de nuevo.',409);
          user.google_id=googleId;
        }
      }
    }
    if(user){exigirCuentaActiva(user);await cuentas.registrarAcceso(user.id_usuario);return user;}
    const id=await cuentas.crearCiudadano({google_id:googleId,email,nombre:nombre||'',apellido:apellido||'',avatar_url});
    if(!id)return null;
    const created=await cuentas.porId(id);
    return created?exigirCuentaActiva(created):null;
  };
}
