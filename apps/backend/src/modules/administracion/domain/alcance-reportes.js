import { ambitoDe, PermisoDenegado } from './jerarquia.js';

// El ámbito administrativo también protege reportes, evidencias y asignaciones.
export function autorizarReporte(actor, reporte) {
  const ambito = ambitoDe(actor);
  if (ambito.tipo === 'global') return;
  if (ambito.tipo === 'organizacion' && reporte.asignado) return;
  if (ambito.tipo === 'comunidad' && ['ciudadano', 'moderador'].includes(reporte.rol_propietario)) return;
  throw new PermisoDenegado('Reporte fuera del ambito administrativo.');
}

export function autorizarEntidad(actor, entidadId) {
  const ambito = ambitoDe(actor);
  if (ambito.tipo === 'global' || (ambito.tipo === 'organizacion' && ambito.id_entidad === Number(entidadId))) return;
  throw new PermisoDenegado('Entidad fuera del ambito administrativo.');
}
