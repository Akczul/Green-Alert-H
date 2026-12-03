import { autorizarReporte, autorizarEntidad } from '../domain/alcance-reportes.js';
import { exigirSuperadmin, PermisoDenegado } from '../domain/jerarquia.js';

// Puertos de salida: actores.findState(id), reportes.contexto(id, entidadId).
export function createAlcanceReportes({ actores, reportes }) {
  const cargar = async user => {
    const actor = await actores.findState(user.sub);
    if (!actor || Number(actor.activo) !== 1 || actor.rol !== 'admin') throw new PermisoDenegado('Administrador no disponible.');
    return actor;
  };
  return {
    async reporte(user, id, entidadDestino) {
      if (user.rol !== 'admin') return;
      const actor = await cargar(user);
      const reporte = await reportes.contexto(id, actor.ambito_entidad);
      if (!reporte) throw Object.assign(new Error('Reporte no encontrado.'), { statusCode: 404 });
      autorizarReporte(actor, reporte);
      if (entidadDestino !== undefined && actor.nivel_admin !== 'global') {
        const entidad = await reportes.entidadDestino(entidadDestino);
        autorizarEntidad(actor, entidad?.id_entidad);
      }
    },
    async global(user) {
      if (user.rol === 'admin') exigirSuperadmin(await cargar(user));
    },
    async entidad(user, id) {
      if (user.rol === 'admin') autorizarEntidad(await cargar(user), id);
    },
  };
}
