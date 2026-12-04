import { FalloCaso } from '../../comun/domain/fallo.js';
import { exigirGestionEvidencia, exigirEliminacion, tiposAsignacion, prioridadesAsignacion, normalizarEnum } from '../domain/permisos.js';

// Puertos: reportes/evidencias/asignaciones/entidades, archivos y efectos posteriores.
export function createGestionReportes({ reports, evidence, entities, assignments, files, effects }) {
  const owned = async (id, actor) => {
    const report = await reports.findById(id);
    exigirGestionEvidencia(report, actor);
    return report;
  };
  return {
    async deleteReporte({ id, actor }) {
      const report = await reports.findById(id);
      exigirEliminacion(report, actor);
      const changed = await reports.remove(id, { owner: report.id_usuario, state:report.estado });
      if (changed === false) throw new FalloCaso('conflict','El reporte cambió. Actualiza e intenta nuevamente.');
      effects.invalidate();
      return { data:null, message:'Reporte eliminado.' };
    },
    async listEvidenciasReporte({ id, actor }) {
      const report = await owned(id, actor);
      const evidencias = await evidence.findByReporte(report.id_reporte);
      return { data:{evidencias,total:evidencias.length}, message:'Evidencias obtenidas correctamente.' };
    },
    async addEvidenciaReporte({ id, actor, file }) {
      const report = await owned(id, actor);
      if (!file) throw new FalloCaso('validation','Archivo de evidencia requerido.');
      const error = files.validate([file]);
      if (error) throw new FalloCaso('validation',error);
      const score = await files.score([file], report.nivel_severidad);
      const {uploadResult,evidencia:payload} = await files.upload(file,{idReporte:report.id_reporte,idUsuario:actor.sub,hashSha256:score.evidencias[0]?.hash_sha256 ?? null,orden:0});
      let evidenceId;
      try { evidenceId = await evidence.create(payload); }
      catch(error) { await files.cleanup([uploadResult]); throw error; }
      const evidencia = await evidence.findById(evidenceId);
      return {data:{evidencia},message:'Evidencia agregada correctamente.'};
    },
    async deleteEvidenciaReporte({ id, actor, evidenceId }) {
      const report = await owned(id, actor);
      const item = await evidence.findById(evidenceId);
      if (!item || Number(item.id_reporte) !== Number(report.id_reporte)) throw new FalloCaso('missing','Evidencia no encontrada.');
      try { await files.remove(item); }
      catch(error) {
        effects.storageFailure(error);
        throw new FalloCaso('dependency','No se pudo eliminar el archivo asociado en Cloudinary. Intenta nuevamente.');
      }
      await evidence.remove(evidenceId);
      return {data:null,message:'Evidencia eliminada correctamente.'};
    },
    async toggleLikeReporte({ id, actor }) {
      const report = await reports.findById(id);
      if (!report) throw new FalloCaso('missing','Reporte no encontrado.');
      if (Number(report.id_usuario) === Number(actor?.sub)) throw new FalloCaso('validation','No puedes reaccionar a tu propio reporte.');
      const result = await effects.toggleLike(id, actor?.sub);
      return {data:result,message:result.liked ? 'Like registrado.' : 'Like retirado.'};
    },
    async asignarEntidadReporte({ id, actor, fields = {} }) {
      if (!['admin','moderador'].includes(actor?.rol)) throw new FalloCaso('forbidden','No tienes permiso para asignar reportes.');
      const {id_entidad,codigo_entidad,comentario=null} = fields;
      const tipo = normalizarEnum(fields.tipo_asignacion) || 'principal';
      const prioridad = normalizarEnum(fields.prioridad) || 'media';
      if (!tiposAsignacion.includes(tipo)) throw new FalloCaso('validation',`El tipo_asignacion debe ser uno de: ${tiposAsignacion.join(', ')}.`);
      if (!prioridadesAsignacion.includes(prioridad)) throw new FalloCaso('validation',`La prioridad debe ser uno de: ${prioridadesAsignacion.join(', ')}.`);
      const reporte = await reports.findById(id);
      if (!reporte) throw new FalloCaso('missing','Reporte no encontrado.');
      const entidad = await entities.findActiveAllowedByIdOrCodigo({id_entidad:id_entidad ? Number(id_entidad):null,codigo:codigo_entidad});
      if (!entidad) throw new FalloCaso('validation','Entidad invalida, inactiva o fuera del alcance institucional definido.');
      await assignments.createAssignment({id_reporte:id,id_entidad:entidad.id_entidad,tipo_asignacion:tipo,prioridad,estado_atencion:'pendiente',comentario:typeof comentario === 'string' ? comentario.trim() || null : null});
      const asignacion = await assignments.findOneByReporteAndEntidad(id,entidad.id_entidad);
      const alertAssignment = {...asignacion,id_reporte:id,id_entidad:entidad.id_entidad,tipo_asignacion:asignacion?.tipo_asignacion ?? tipo,prioridad:asignacion?.prioridad ?? prioridad,entidad};
      await effects.alert({reporte,assignment:alertAssignment});
      effects.broadcast({reporte,assignments:[alertAssignment]});
      if (reporte.id_usuario) await effects.notify({id_usuario:reporte.id_usuario,tipo:'reporte_asignado_entidad',titulo:'Reporte asignado a entidad responsable',mensaje:`Tu reporte "${reporte.titulo}" fue asignado a ${entidad.nombre}.`,referencia_tipo:'reporte',referencia_uuid:reporte.uuid,link:`/reports/${reporte.uuid ?? reporte.id_reporte}`});
      return {data:{reporte,entidad,asignacion},message:'Reporte asignado a entidad correctamente.'};
    },
  };
}
