// Adaptadores explícitos hacia los componentes conservados. Sin dependencias capturadas al importar.
export function createPuertosModeracion({ ReporteModel, EntidadModel, ReporteEntidadModel, invalidar, notificar }) {
 return {
  reportes: { findById: id => ReporteModel.findById(id), update: (...args) => ReporteModel.update(...args) },
  entidades: { async activaDelUsuario(user) {
   const id = Number(user?.id_entidad ?? user?.entidad_id);
   if (!id) return null;
   return (await EntidadModel.findActiveAllowedByIdOrCodigo({ id_entidad: id }))?.id_entidad ?? null;
  } },
  asignaciones: { findOneByReporteAndEntidad: (...args) => ReporteEntidadModel.findOneByReporteAndEntidad(...args) },
  cache: { invalidar: () => invalidar() }, notificaciones: { crear: data => notificar(data) },
 };
}
