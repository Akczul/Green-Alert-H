import { UsuarioModel } from '../models/usuario.model.js';
import { seguridad } from './seguridad.js';
import { hashPassword,verifyPassword } from '../modules/identidad/adapters/outbound/passwords.js';
import { createAccesoLocal } from '../modules/identidad/application/acceso-local.js';
export const accesoLocal=createAccesoLocal({users:Object.fromEntries(['findByEmail','findById','create','updateUltimoAcceso'].map(name=>[name,(...a)=>UsuarioModel[name](...a)])),passwords:{hash:hashPassword,verify:verifyPassword},policy:seguridad});
