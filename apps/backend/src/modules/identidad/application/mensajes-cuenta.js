import { FalloCaso } from '../../comun/domain/fallo.js';

/** Puertos de persistencia, aleatoriedad, reloj, correo y cola. El transporte SMTP sigue en su adaptador existente. */
export function createMensajesCuenta({usuarios,tokens,clock,correo,cola,logger}) {
  const OTP_MINUTES=10, RESET_MINUTES=30, COOLDOWN_SECONDS=60;
  async function enviarVerificacion(user) {
    const code=tokens.otp();
    await usuarios.guardarOtp(user.id_usuario,tokens.hash(code),new Date(clock.now()+OTP_MINUTES*60000));
    await usuarios.marcarSolicitudOtp(user.id_usuario);
    await correo.verificacion(user,code,OTP_MINUTES);
    return {expiresIn:OTP_MINUTES*60};
  }
  return {
    enviarVerificacion,
    async verificarSolicitud({actor}) {
      const id=actor?.sub;
      if(!id)throw new FalloCaso('unauthenticated','No autorizado.');
      const user=await usuarios.porId(id);
      if(!user)throw new FalloCaso('missing','Usuario no encontrado.');
      if(user.email_verificado)throw new FalloCaso('conflict','El email ya está verificado.');
      const last=await usuarios.ultimaSolicitudOtp(id);
      if(last){const diff=(clock.now()-new Date(last).getTime())/1000;if(diff<COOLDOWN_SECONDS)
        throw new FalloCaso('saturated',`Por favor espera ${Math.ceil(COOLDOWN_SECONDS-diff)} segundos antes de solicitar otro código.`);}
      const otp=await enviarVerificacion(user);
      return {data:{message:`Codigo de verificacion enviado a ${user.email}`,expiresIn:otp.expiresIn},message:'Codigo OTP enviado correctamente.'};
    },
    async recuperar({email}) {
      const normalized=typeof email==='string'?email.trim().toLowerCase():'';
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))throw new FalloCaso('validation','Correo electronico invalido.');
      const accepted=cola.enqueue(async()=>{
        const user=await usuarios.porCorreo(normalized);
        if(!user?.activo||!/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(user.password_hash??''))return;
        const {rawToken,tokenHash}=tokens.reset();
        await usuarios.guardarReset(user.id_usuario,tokenHash,new Date(clock.now()+RESET_MINUTES*60000));
        await correo.recuperacion(user,rawToken,RESET_MINUTES);
      });
      if(!accepted)logger.saturacion();
      return {data:null,message:'Si el correo existe, recibiras un enlace de recuperacion.'};
    },
  };
}
