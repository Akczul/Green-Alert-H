import { FalloCaso } from '../../comun/domain/fallo.js';
export function exigirGestionEvidencia(reporte, actor) {
  if (!reporte) throw new FalloCaso('missing', 'Reporte no encontrado.');
  if (!actor || !(Number(reporte.id_usuario) === Number(actor.sub) || ['moderador','admin'].includes(actor.rol)))
    throw new FalloCaso('forbidden','No tienes permiso para gestionar evidencias de este reporte.');
}
export function exigirEliminacion(reporte, actor) {
  if (!reporte) throw new FalloCaso('missing','Reporte no encontrado.');
  const owner = reporte.id_usuario === actor?.sub;
  const moderator = ['moderador','admin'].includes(actor?.rol);
  if (!owner && !moderator) throw new FalloCaso('forbidden','No tienes permiso para eliminar este reporte.');
  if (owner && !moderator && reporte.estado !== 'pendiente')
    throw new FalloCaso('forbidden','No puedes eliminar un reporte que ya esta en proceso, resuelto o rechazado.');
}
export const tiposAsignacion = ['principal','apoyo'];
export const prioridadesAsignacion = ['baja','media','alta','critica'];
export const normalizarEnum = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
