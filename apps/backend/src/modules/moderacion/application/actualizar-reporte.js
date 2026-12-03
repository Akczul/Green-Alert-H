import { decidirActualizacion, ModeracionError } from '../domain/actualizacion.js';
// Puertos: reportes.findById/update, entidades.activaDelUsuario, asignaciones.findOneByReporteAndEntidad,
// cache.invalidar y notificaciones.crear. Los efectos conservan el orden del contrato anterior.
export function createActualizarReporte({ reportes, entidades, asignaciones, cache, notificaciones }) {
 const getEntidadActivaIdFromUser = user => entidades.activaDelUsuario(user);
 const buildReporteLink = reporte => `/reports/${reporte.uuid ?? reporte.id_reporte}`;
 return async ({ id: reporteId, user, input }) => {
    const id = Number(reporteId);
    const reporte = await reportes.findById(id);
    if (!reporte) throw new ModeracionError('Reporte no encontrado.', 404);

    const { rol, sub } = user;
    const isMod   = rol === 'moderador' || rol === 'admin';
    const idEntidadActiva = rol === 'entidad'
      ? await getEntidadActivaIdFromUser(user)
      : null;
    if (rol === 'entidad' && !idEntidadActiva) {
      throw new ModeracionError('Usuario entidad sin entidad asignada.', 403);
    }

    const asignacionEntidad = idEntidadActiva
      ? await asignaciones.findOneByReporteAndEntidad(id, idEntidadActiva)
      : null;
    const isEntidadAsignada = Boolean(asignacionEntidad);

    const campos = decidirActualizacion({ reporte, user, input, isEntidadAsignada });

    if (await reportes.update(id, campos, reporte.estado) === false) {
      throw new ModeracionError('El reporte cambió durante la edición. Actualiza la información e intenta nuevamente.', 409);
    }
    if (
      Object.prototype.hasOwnProperty.call(campos, 'estado') ||
      Object.prototype.hasOwnProperty.call(campos, 'nivel_severidad')
    ) {
      cache.invalidar();
    }
    const updated = await reportes.findById(id);

    if (isMod && reporte.id_usuario && Number(reporte.id_usuario) !== Number(sub)) {
      const cambioEstado = (
        Object.prototype.hasOwnProperty.call(campos, 'estado') &&
        campos.estado !== reporte.estado
      );
      const nuevoComentario = (
        Object.prototype.hasOwnProperty.call(campos, 'comentario_moderacion') &&
        String(campos.comentario_moderacion ?? '').trim().length > 0 &&
        campos.comentario_moderacion !== reporte.comentario_moderacion
      );

      if (cambioEstado) {
        await notificaciones.crear({
          id_usuario: reporte.id_usuario,
          tipo: 'reporte_estado',
          titulo: `Tu reporte cambio a "${campos.estado}"`,
          mensaje: `El reporte "${reporte.titulo}" ahora esta en estado: ${campos.estado}.`,
          referencia_tipo: 'reporte',
          referencia_uuid: reporte.uuid,
          link: buildReporteLink(reporte),
        });
      }

      if (nuevoComentario) {
        await notificaciones.crear({
          id_usuario: reporte.id_usuario,
          tipo: 'reporte_comentario',
          titulo: 'Comentario de moderacion en tu reporte',
          mensaje: String(campos.comentario_moderacion).slice(0, 240),
          referencia_tipo: 'reporte',
          referencia_uuid: reporte.uuid,
          link: buildReporteLink(reporte),
        });
      }
    }

 return { reporte: updated };
 };
}
