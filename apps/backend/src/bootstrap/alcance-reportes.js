import pool from '../config/database.js';
import { EntidadModel } from '../models/entidad.model.js';
import { actoresAdministrativos } from './administracion.js';
import { createAlcanceReportes } from '../modules/administracion/application/controlar-alcance-reportes.js';
import { createAlcanceReportesHttp } from '../modules/administracion/adapters/inbound/http-alcance-reportes.js';
import { createMysqlAlcanceReportes } from '../modules/administracion/adapters/outbound/mysql-alcance-reportes.js';

export const alcanceReportes = createAlcanceReportes({ actores: actoresAdministrativos, reportes: createMysqlAlcanceReportes({ pool, entidades: EntidadModel }) });
export const alcanceReportesHttp = createAlcanceReportesHttp({ alcance: alcanceReportes });
