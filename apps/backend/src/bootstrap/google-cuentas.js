import { UsuarioModel } from '../models/usuario.model.js';
import { createResolverCuentaGoogle } from '../modules/identidad-federada/application/resolver-cuenta-google.js';

export const resolverCuentaGoogle=createResolverCuentaGoogle({cuentas:{
  porGoogle:id=>UsuarioModel.findByGoogleId(id),
  porCorreo:email=>UsuarioModel.findByEmail(email),
  porId:id=>UsuarioModel.findById(id),
  vincularSiDisponible:(id,googleId)=>UsuarioModel.updateGoogleId(id,googleId),
  registrarAcceso:id=>UsuarioModel.updateUltimoAcceso(id),
  crearCiudadano:data=>UsuarioModel.createFromGoogle(data),
}});
