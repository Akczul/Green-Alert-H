import { resolverAsignacionesEntidades } from '../domain/reglas.js';
export function createAsignaciones({users,entities,assignments:assignmentStore,notify,alerts,broadcast,failure}) {
const notificarUsuariosEntidad = async ({ reporte, entidad, prioridad }) => {
  const usuarios = await users.findActiveByEntidad(entidad.id_entidad);
  const critica = prioridad === 'critica';

  for (const usuario of usuarios) {
    await notify({
      id_usuario: usuario.id_usuario,
      tipo: 'reporte_asignado_entidad',
      titulo: critica ? 'Nuevo reporte critico asignado' : 'Nuevo reporte asignado',
      mensaje: critica
        ? 'Nuevo reporte critico asignado a tu entidad.'
        : 'Nuevo reporte asignado a tu entidad.',
      referencia_tipo: 'reporte',
      referencia_uuid: reporte.uuid,
      link: `/reports/${reporte.uuid ?? reporte.id_reporte}`,
    });
  }
};

const asignarEntidadesAReporte = async (reporte) => {
  if (!reporte?.id_reporte) return [];

  const asignacionesResueltas = resolverAsignacionesEntidades(reporte);
  const entidades = await entities.findManyByCodigos(
    asignacionesResueltas.map((item) => item.codigo)
  );
  const entidadByCodigo = new Map(entidades.map((entidad) => [entidad.codigo, entidad]));

  const assignments = asignacionesResueltas
    .map((item) => {
      const entidad = entidadByCodigo.get(item.codigo);
      if (!entidad) return null;

      return {
        id_reporte: reporte.id_reporte,
        id_entidad: entidad.id_entidad,
        tipo_asignacion: item.tipo_asignacion,
        prioridad: item.prioridad,
        entidad,
      };
    })
    .filter(Boolean);

  const createdAssignments = await assignmentStore.bulkCreateAssignments(assignments);

  for (const assignment of createdAssignments) {
    await notificarUsuariosEntidad({
      reporte,
      entidad: assignment.entidad,
      prioridad: assignment.prioridad,
    });
  }

  try {
    await alerts({ reporte, assignments: createdAssignments });
  } catch (error) {
    failure(error);
  }

  broadcast({ reporte, assignments: createdAssignments });

  return createdAssignments;
};


return {asignarEntidadesAReporte};
}
