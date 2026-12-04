export const TIPOS_ALERTA_POR_PRIORIDAD = {
  critica: 'reporte_critico_asignado',
  alta: 'reporte_prioritario_asignado',
};

const getCategoriaResumen = (reporte) => (
  reporte?.tipo_contaminacion ||
  reporte?.categoria ||
  reporte?.subcategoria ||
  reporte?.titulo ||
  reporte?.descripcion ||
  'reporte ambiental'
);

export const debeCrearAlertaEntidad = (prioridad) => (
  Object.hasOwn(TIPOS_ALERTA_POR_PRIORIDAD, prioridad)
);

export const buildAlertaEntidadPayload = ({ reporte, assignment }) => {
  const tipo_alerta = TIPOS_ALERTA_POR_PRIORIDAD[assignment.prioridad];
  if (!tipo_alerta) return null;

  const critica = assignment.prioridad === 'critica';
  const resumen = getCategoriaResumen(reporte);

  return {
    id_reporte_entidad: assignment.id_reporte_entidad,
    id_reporte: reporte.id_reporte,
    id_entidad: assignment.id_entidad,
    tipo_alerta,
    prioridad: assignment.prioridad,
    titulo: critica ? 'Reporte critico asignado' : 'Reporte prioritario asignado',
    mensaje: critica
      ? `Se asigno un reporte critico a tu entidad: ${resumen}.`
      : `Se asigno un reporte prioritario a tu entidad: ${resumen}.`,
    metadata: {
      reporte_uuid: reporte.uuid ?? null,
      tipo_asignacion: assignment.tipo_asignacion ?? null,
      entidad_codigo: assignment.entidad?.codigo ?? null,
      entidad_nombre: assignment.entidad?.nombre ?? null,
      categoria: reporte.tipo_contaminacion ?? reporte.categoria ?? null,
      subcategoria: reporte.subcategoria ?? null,
      nivel_severidad: reporte.nivel_severidad ?? null,
      estado: reporte.estado ?? null,
      municipio: reporte.municipio ?? null,
      departamento: reporte.departamento ?? null,
      latitud: reporte.latitud ?? null,
      longitud: reporte.longitud ?? null,
    },
  };
};

