export function createInicioLocal({cuentas,sesiones,mensajes,correo,logger}) {
 return {
  async registrar({fields,context}) {
   const user=await cuentas.registrar(fields);
   try {await mensajes.enviarVerificacion(user);}catch{logger.verificacionFallida();}
   const payload=await sesiones.emitir(user,context);
   correo.bienvenida(user.email,user.nombre,user.apellido).catch(()=>logger.bienvenidaFallida());
   return {data:{...payload,pendingEmailVerification:true},message:'Cuenta creada correctamente. Verifica tu email con el codigo enviado.'};
  },
  async entrar({fields,context}) {
   const user=await cuentas.autenticar(fields);
   return {data:await sesiones.emitir(user,context),message:'Inicio de sesion exitoso.'};
  },
 };
}
