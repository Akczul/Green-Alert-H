import { AlertaEntidadModel } from '../models/alerta-entidad.model.js';
import { createAlertasEntidad } from '../modules/alertas/application/entidad.js';
import { createAlertStore } from '../modules/alertas/adapters/outbound/almacen.js';
export const {crearAlertaDesdeAsignacionReporte,crearAlertasDesdeAsignacionesReporte,listarAlertasEntidad,listarAlertasNoLeidasEntidad,contarAlertasNoLeidasEntidad,marcarAlertaEntidadLeida,marcarTodasAlertasEntidadLeidas} = createAlertasEntidad({store:createAlertStore(AlertaEntidadModel)});
