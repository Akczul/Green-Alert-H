import { FalloCaso } from '../../comun/domain/fallo.js';
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function createAccesoLocal({users,passwords,policy}) {
 return {
  async registrar({nombre,apellido,email,password,telefono}={}) {
   const first=typeof nombre==='string'?nombre.trim():'';
   const last=typeof apellido==='string'?apellido.trim():'';
   const address=typeof email==='string'?email.trim().toLowerCase():'';
   if(first.length<2)throw new FalloCaso('validation','El nombre debe tener al menos 2 caracteres.');
   if(last.length<2)throw new FalloCaso('validation','El apellido debe tener al menos 2 caracteres.');
   if(!emailPattern.test(address))throw new FalloCaso('validation','Correo electronico invalido.');
   await policy.validarNuevaPassword(password);
   if(await users.findByEmail(address))throw new FalloCaso('conflict','Ya existe una cuenta registrada con ese correo.');
   const id=await users.create({nombre:first,apellido:last,email:address,password_hash:await passwords.hash(password),rol:'ciudadano',telefono:typeof telefono==='string'?telefono.trim()||null:null});
   const user=await users.findById(id);
   if(!user)throw new FalloCaso('internal','No fue posible recuperar el usuario recien creado.');
   return user;
  },
  async autenticar({email,password}={}) {
   const address=typeof email==='string'?email.trim().toLowerCase():'';
   if(!emailPattern.test(address))throw new FalloCaso('validation','Correo electronico invalido.');
   if(typeof password!=='string'||password.length<1)throw new FalloCaso('validation','Contrasena requerida.');
   const user=await users.findByEmail(address);
   if(!user)throw new FalloCaso('unauthenticated','Credenciales incorrectas.');
   if(!user.activo||user.deleted_at)throw new FalloCaso('forbidden','Cuenta desactivada. Contacta al administrador.');
   if(!user.password_hash){
    if(user.google_id||user.facebook_id)throw new FalloCaso('validation','Cuenta registrada con Google o Facebook. Inicia sesion con ese proveedor o crea una contrasena.');
    throw new FalloCaso('validation','No se puede iniciar sesion con contrasena en este momento.');
   }
   if(!await passwords.verify(password,user.password_hash))throw new FalloCaso('unauthenticated','Credenciales incorrectas.');
   await users.updateUltimoAcceso(user.id_usuario);
   return user;
  },
 };
}
