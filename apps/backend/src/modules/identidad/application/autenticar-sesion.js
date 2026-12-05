import { FalloCaso } from '../../comun/domain/fallo.js';
import { toPublicUser } from '../domain/usuario-publico.js';

/** Puertos: usuarios.porId; sesiones.iniciar/revocar/leerRefresh/rotar/comprobarLimites;
 * tokens.crearRefresh/emitirAcceso/hash; mfa.verificar/habilitada; callbacks (códigos de un uso).
 * La política de MFA precede al consumo del callback y a la creación de cualquier sesión. */
export function createAutenticacionSesion({ usuarios, sesiones, tokens, mfa, callbacks }) {
  async function emitir(user, { totp, metadata = {} } = {}, beforeSession) {
    if (mfa.habilitada()) await mfa.verificar(user, totp);
    beforeSession?.();
    const refresh = tokens.crearRefresh();
    const session = await sesiones.iniciar(user.id_usuario, {
      id_usuario:user.id_usuario, token_hash:refresh.tokenHash, expires_at:refresh.expiresAt,
      user_agent:metadata.userAgent || null, ip_address:metadata.ip || null,
    }, { expectedRole:user.rol });
    const currentUser = {...user,rol:session.rol,id_entidad:session.id_entidad};
    const accessToken = tokens.emitirAcceso(currentUser,session);
    return {token:accessToken,accessToken,refreshToken:refresh.rawToken,refreshTokenExpiresAt:refresh.expiresAt,user:toPublicUser(user)};
  }
  return {
    emitir,
    async completarFederado(user, context) {
      if (mfa.habilitada() && user.rol === 'admin') return {mfaPendingUserId:user.id_usuario};
      return emitir(user,context);
    },
    async renovar({refreshToken,metadata = {}}) {
      if(typeof refreshToken !== 'string' || refreshToken.length < 32) throw new FalloCaso('validation','Refresh token requerido.');
      const currentHash=tokens.hash(refreshToken),current=await sesiones.leerRefresh(currentHash);
      if(!current || !current.session_id || Number(current.session_auth_version)!==Number(current.auth_version))
        throw new FalloCaso('unauthenticated','Refresh token invalido o expirado.');
      if(!await sesiones.comprobarLimites(current.session_id,current.id_usuario)) {
        await sesiones.revocar(currentHash);throw new FalloCaso('unauthenticated','Sesion caducada por inactividad o duración máxima.');
      }
      if(!current.activo) {await sesiones.revocar(currentHash);throw new FalloCaso('forbidden','Cuenta desactivada. Contacta al administrador.');}
      const next=tokens.crearRefresh();
      const rotated=await sesiones.rotar({current_hash:currentHash,next_hash:next.tokenHash,expires_at:next.expiresAt,user_agent:metadata.userAgent||null,ip_address:metadata.ip||null});
      if(!rotated)throw new FalloCaso('unauthenticated','Refresh token invalido o expirado.');
      const accessToken=tokens.emitirAcceso(current,{sid:rotated.session_id,ver:rotated.auth_version});
      return {token:accessToken,accessToken,refreshToken:next.rawToken,refreshTokenExpiresAt:next.expiresAt,user:toPublicUser(current)};
    },
    async intercambiar({code,...context}) {
      const pending=callbacks.peek(code);
      if(pending?.mfaPendingUserId){
        if(!callbacks.claim(code))throw new FalloCaso('validation','Codigo OAuth invalido, expirado o en uso.');
        try {
          const user=await usuarios.porId(pending.mfaPendingUserId);
          if(!user || !user.activo){callbacks.consume(code);throw new FalloCaso('forbidden','Cuenta desactivada. Contacta al administrador.');}
          try {
            return await emitir(user,context,()=>{
              if(!callbacks.consume(code))throw Object.assign(new Error('Codigo OAuth invalido o expirado.'),{statusCode:400});
            });
          }catch(error){if(error.statusCode===403)callbacks.recordFailure(code);throw error;}
        }finally{callbacks.release(code);}
      }
      const payload=callbacks.consume(code);
      if(!payload)throw new FalloCaso('validation','Codigo OAuth invalido o expirado.');
      return payload;
    },
    async salir({refreshToken,allDevices=false,actor}) {
      if(allDevices&&!actor?.sub)throw new FalloCaso('unauthenticated','JWT requerido para cerrar sesion en todos los dispositivos.');
      if(allDevices){await sesiones.revocarTodas(actor.sub);return {data:null,message:'Sesion cerrada en todos los dispositivos.'};}
      if(typeof refreshToken!=='string'||refreshToken.length<32)throw new FalloCaso('validation','Refresh token requerido.');
      await sesiones.revocar(tokens.hash(refreshToken));
      return {data:null,message:'Sesion cerrada correctamente.'};
    },
  };
}
