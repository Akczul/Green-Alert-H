import { debeCrearAlertaEntidad, buildAlertaEntidadPayload } from '../domain/entidad.js';
export function createAlertasEntidad({store}) {
const crearAlertaDesdeAsignacionReporte = async ({ reporte, assignment }) => {
  if (!reporte?.id_reporte || !assignment?.id_reporte_entidad) return null;
  if (!debeCrearAlertaEntidad(assignment.prioridad)) return null;

  const payload = buildAlertaEntidadPayload({ reporte, assignment });
  if (!payload) return null;

  const id_alerta_entidad = await store.create(payload);
  return {
    ...payload,
    id_alerta_entidad,
  };
};

const crearAlertasDesdeAsignacionesReporte = async ({ reporte, assignments = [] }) => {
  if (!reporte?.id_reporte || !Array.isArray(assignments)) return [];

  const alertas = [];

  for (const assignment of assignments) {
    const alerta = await crearAlertaDesdeAsignacionReporte({ reporte, assignment });
    if (alerta) alertas.push(alerta);
  }

  return alertas;
};

const listarAlertasEntidad = (idEntidad, filtros = {}) => (
  store.findByEntidad(idEntidad, filtros)
);

const listarAlertasNoLeidasEntidad = (idEntidad, filtros = {}) => (
  store.findByEntidad(idEntidad, { ...filtros, leida: false })
);

const contarAlertasNoLeidasEntidad = (idEntidad) => (
  store.countNoLeidasByEntidad(idEntidad)
);

const marcarAlertaEntidadLeida = (idAlertaEntidad, idEntidad, idUsuario) => (
  store.markAsReadByEntidad(idAlertaEntidad, idEntidad, idUsuario)
);

const marcarTodasAlertasEntidadLeidas = (idEntidad, idUsuario) => (
  store.markAllAsReadByEntidad(idEntidad, idUsuario)
);


return {crearAlertaDesdeAsignacionReporte,crearAlertasDesdeAsignacionesReporte,listarAlertasEntidad,listarAlertasNoLeidasEntidad,contarAlertasNoLeidasEntidad,marcarAlertaEntidadLeida,marcarTodasAlertasEntidadLeidas};
}
