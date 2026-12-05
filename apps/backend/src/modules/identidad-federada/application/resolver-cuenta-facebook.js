// Extracción del comportamiento heredado. Este caso no altera la política del proveedor.
import {FederacionRechazada} from '../domain/federacion.js';
export function createResolverCuentaFacebook({cuentas}) {
 return async ({facebookId,email,nombre,apellido,avatar_url}) => {
  if(!facebookId||!email)throw new FederacionRechazada('No se recibio identificacion completa de Facebook.',400);
  let user=await cuentas.porFacebook(facebookId);
  if(!user){
   user=await cuentas.porCorreo(email);
   if(user?.facebook_id&&user.facebook_id!==facebookId)throw new FederacionRechazada('El correo ya esta vinculado a otra cuenta de Facebook.',409);
   if(user&&!user.facebook_id){await cuentas.vincular(user.id_usuario,facebookId);user.facebook_id=facebookId;}
  }
  if(user){
   if(!user.activo)throw new FederacionRechazada('Cuenta desactivada. Contacta al administrador.',403);
   await cuentas.registrarAcceso(user.id_usuario);return user;
  }
  const id=await cuentas.crear({facebook_id:facebookId,email,nombre:nombre||'',apellido:apellido||'',avatar_url});
  return id?cuentas.porId(id):null;
 };
}
