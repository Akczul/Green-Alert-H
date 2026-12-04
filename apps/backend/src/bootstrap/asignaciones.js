import { EntidadModel } from '../models/entidad.model.js';
import { ReporteEntidadModel } from '../models/reporte-entidad.model.js';
import { UsuarioModel } from '../models/usuario.model.js';
import { crearNotificacion } from './notificaciones.js';
import { crearAlertasDesdeAsignacionesReporte } from '../services/alerta-entidad.service.js';
import { notificarReporteCriticoAsignado } from '../config/socket.js';
import { createAsignacionPorts } from '../modules/asignaciones/adapters/outbound/puertos.js';
import { createAsignaciones } from '../modules/asignaciones/application/asignar.js';
export const {asignarEntidadesAReporte} = createAsignaciones(createAsignacionPorts({users:UsuarioModel,entities:EntidadModel,assignments:ReporteEntidadModel,notify:crearNotificacion,alerts:crearAlertasDesdeAsignacionesReporte,broadcast:notificarReporteCriticoAsignado,failure:()=>console.error('[alertas_entidad] error al crear alertas')}));
