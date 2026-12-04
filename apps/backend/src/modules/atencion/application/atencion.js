import { FalloCaso } from '../../comun/domain/fallo.js';
import { estadosAtencion } from '../domain/atencion.js';
// Toda consulta/modificación institucional deriva la entidad del actor y verifica su vigencia.
export function createAtencion({entities,assignments,evidence,alerts}) {
const getEntidadIdFromUser = (input) => Number(input.actor?.id_entidad ?? input.actor?.entidad_id);

const getEntidadActivaFromUser = async (input) => {
  const idEntidad = getEntidadIdFromUser(input);
  if (!idEntidad) {
    throw new FalloCaso('forbidden','Usuario entidad sin entidad asignada.');
  }

  const entidad = await entities.findActiveAllowedByIdOrCodigo({ id_entidad: idEntidad });
  if (!entidad) {
    throw new FalloCaso('forbidden','Entidad asociada no encontrada, inactiva o fuera de alcance.');
  }

  return entidad;
};


return {
async listarEntidades(input) {
    const entidades = await entities.findActive();
    return {data:{ entidades, total: entidades.length },message:'Entidades obtenidas correctamente.'};
  
},
async listarMisReportesEntidad(input) {
    const entidad = await getEntidadActivaFromUser(input);


    const data = await assignments.findByEntidad(entidad.id_entidad, {
      prioridad: input.filters?.prioridad,
      estado_atencion: input.filters?.estado_atencion,
      tipo_asignacion: input.filters?.tipo_asignacion,
      categoria: input.filters?.categoria,
      severidad: input.filters?.severidad,
      limit: input.filters?.limit,
      offset: input.filters?.offset,
    });

    return {data:data,message:'Reportes asignados obtenidos correctamente.'};
  
},
async listarReportesPorEntidad(input) {
    const idEntidad = Number(input.id);
    if (!idEntidad) {
      throw new FalloCaso('validation','Id de entidad invalido.');
    }

    if (input.actor?.rol === 'entidad' && getEntidadIdFromUser(input) !== idEntidad) {
      throw new FalloCaso('forbidden','No tienes permiso para consultar esta entidad.');
    }

    const entidad = await entities.findActiveAllowedByIdOrCodigo({ id_entidad: idEntidad });
    if (!entidad) {
      throw new FalloCaso('missing','Entidad no encontrada, inactiva o fuera de alcance.');
    }

    const data = await assignments.findByEntidad(idEntidad, {
      prioridad: input.filters?.prioridad,
      estado_atencion: input.filters?.estado_atencion,
      tipo_asignacion: input.filters?.tipo_asignacion,
      categoria: input.filters?.categoria,
      severidad: input.filters?.severidad,
      limit: input.filters?.limit,
      offset: input.filters?.offset,
    });

    return {data:{ entidad, ...data },message:'Reportes asignados a entidad obtenidos correctamente.'};
  
},
async obtenerMiReporteEntidad(input) {
    const entidad = await getEntidadActivaFromUser(input);
    const idReporte = Number(input.id);


    if (!idReporte) {
      throw new FalloCaso('validation','Id de reporte invalido.');
    }

    const reporte = await assignments.findReporteAsignadoByEntidad(idReporte, entidad.id_entidad);
    if (!reporte) {
      throw new FalloCaso('missing','Reporte asignado no encontrado.');
    }

    const evidencias = await evidence.findByReporte(idReporte);
    return {data:{ reporte, evidencias },message:'Reporte asignado obtenido correctamente.'};
  
},
async actualizarAtencionMiEntidad(input) {
    const entidad = await getEntidadActivaFromUser(input);
    const idReporte = Number(input.id);
    const { estado_atencion, comentario = null } = input.fields ?? {};


    if (!idReporte) {
      throw new FalloCaso('validation','Id de reporte invalido.');
    }
    if (!estadosAtencion.includes(estado_atencion)) {
      throw new FalloCaso('validation',`estado_atencion debe ser uno de: ${estadosAtencion.join(', ')}.`);
    }

    const asignacion = await assignments.findOneByReporteAndEntidad(idReporte, entidad.id_entidad);
    if (!asignacion) {
      throw new FalloCaso('missing','Reporte asignado no encontrado.');
    }

    await assignments.updateEstadoAtencion(
      asignacion.id_reporte_entidad,
      estado_atencion,
      typeof comentario === 'string' ? comentario.trim() || null : null
    );

    const reporte = await assignments.findReporteAsignadoByEntidad(idReporte, entidad.id_entidad);
    return {data:{ reporte },message:'Estado de atencion actualizado correctamente.'};
  
},
async listarMisAlertasEntidad(input) {
    const entidad = await getEntidadActivaFromUser(input);


    const data = await alerts.listarAlertasEntidad(entidad.id_entidad, {
      limit: input.filters?.limit,
      offset: input.filters?.offset,
    });

    
    return {data:data,message:'Alertas de entidad obtenidas correctamente.'};
  
},
async listarMisAlertasNoLeidasEntidad(input) {
    const entidad = await getEntidadActivaFromUser(input);


    const data = await alerts.listarAlertasNoLeidasEntidad(entidad.id_entidad, {
      limit: input.filters?.limit,
      offset: input.filters?.offset,
    });

    
    return {data:data,message:'Alertas no leidas de entidad obtenidas correctamente.'};
  
},
async contarMisAlertasNoLeidasEntidad(input) {
    const entidad = await getEntidadActivaFromUser(input);


    const no_leidas = await alerts.contarAlertasNoLeidasEntidad(entidad.id_entidad);

    
    return {data:{ no_leidas },message:'ok'};
  
},
async marcarMiAlertaEntidadLeida(input) {
    const entidad = await getEntidadActivaFromUser(input);
    const idUsuario = input.actor?.sub;
    const idAlerta = Number(input.id);


    if (!idAlerta) {
      throw new FalloCaso('validation','Id de alerta invalido.');
    }

    const ok = await alerts.marcarAlertaEntidadLeida(idAlerta, entidad.id_entidad, idUsuario);
    if (!ok) {
      throw new FalloCaso('missing','Alerta de entidad no encontrada.');
    }

    return {data:{ id_alerta_entidad: idAlerta },message:'Alerta marcada como leida.'};
  
},
async marcarTodasMisAlertasEntidadLeidas(input) {
    const entidad = await getEntidadActivaFromUser(input);
    const idUsuario = input.actor?.sub;



    const actualizadas = await alerts.marcarTodasAlertasEntidadLeidas(entidad.id_entidad, idUsuario);

    return {data:{ actualizadas },message:'Alertas de entidad marcadas como leidas.'};
  
},
};
}
