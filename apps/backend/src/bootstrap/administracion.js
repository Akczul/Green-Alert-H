// Composition root del módulo administrativo (jerarquía superadministrador / administrador de ámbito).
import { createParametros } from '../modules/administracion/application/administrar-parametros.js';
import { createMysqlParametros } from '../modules/administracion/adapters/outbound/mysql-parametros.js';
import pool from '../config/database.js';
import { columnExists, tableExists } from '../config/schema-compat.js';
import { UsuarioModel } from '../models/usuario.model.js';
import { EntidadModel } from '../models/entidad.model.js';
import { successResponse, errorResponse } from '../utils/response.js';
import { createAdministracion } from '../modules/administracion/application/administrar-usuarios.js';
import { createMysqlAdministracion } from '../modules/administracion/adapters/outbound/mysql-administracion.js';
import { createAdminHttp } from '../modules/administracion/adapters/inbound/http-admin.js';
import { createMysqlEstadisticas } from '../modules/administracion/adapters/outbound/mysql-estadisticas.js';

const jerarquiaDisponible = async () =>
  await columnExists('usuarios', 'nivel_admin') && await tableExists('admin_audit');

const puertos = createMysqlAdministracion({ pool, jerarquiaDisponible, usuarioModel: UsuarioModel, entidadModel: EntidadModel });
export const actoresAdministrativos = puertos.usuarios;
export const administracion = createAdministracion({ ...puertos, estadisticas: createMysqlEstadisticas({ pool }) });

// El actor se recarga desde MySQL en cada operación administrativa: nivel y ámbito vigentes.
const actorDe = async (req) => {
  if (!req.user?.sub) return null;
  const state = await puertos.usuarios.findState(req.user.sub);
  return state && Number(state.activo) === 1 ? { ...state, sub: Number(state.id_usuario) } : null;
};

const parametros = createParametros({ repositorio: createMysqlParametros({ pool, disponible: () => tableExists('parametros_sistema') }) });
export const adminHttp = createAdminHttp({ administracion, parametros, actorDe, successResponse, errorResponse });
export const statsUsuarios=adminHttp.estadisticas;
