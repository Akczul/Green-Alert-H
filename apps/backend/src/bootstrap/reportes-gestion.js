import { ReporteModel } from '../models/reporte.model.js';
import { EvidenciaModel } from '../models/evidencia.model.js';
import { EntidadModel } from '../models/entidad.model.js';
import { ReporteEntidadModel } from '../models/reporte-entidad.model.js';
import { LikeModel } from '../models/like.model.js';
import { evidenceStorage } from './reportes-creacion.js';
import { calcularScoreEvidencias } from '../services/evidencia-score.service.js';
import { deleteFileByPublicId } from '../services/cloudinary.service.js';
import { validateUploadedFilesContent } from '../../middlewares/upload.middleware.js';
import { invalidatePrediccionCache } from '../services/prediccion.service.js';
import { crearAlertaDesdeAsignacionReporte } from '../services/alerta-entidad.service.js';
import { notificarReporteCriticoAsignado } from '../config/socket.js';
import { crearNotificacion } from './notificaciones.js';
import { createGestionPorts } from '../modules/reportes-gestion/adapters/outbound/puertos.js';
import { createGestionReportes } from '../modules/reportes-gestion/application/gestionar-reportes.js';
import { casoHttp } from '../modules/comun/adapters/inbound/http-caso.js';

const files = {
  validate:validateUploadedFilesContent, score:calcularScoreEvidencias,
  upload:evidenceStorage.upload, cleanup:evidenceStorage.cleanup,
  async remove(item) {
    if (item?.storage_provider !== 'cloudinary' || typeof item.cloudinary_public_id !== 'string' || !item.cloudinary_public_id.trim()) return;
    await deleteFileByPublicId(item.cloudinary_public_id,{resourceType:item.cloudinary_resource_type || (item.tipo_archivo === 'video' ? 'video':'image')});
  },
};
export const gestionReportes = createGestionReportes(createGestionPorts({ReporteModel,EvidenciaModel,EntidadModel,ReporteEntidadModel,LikeModel,files,effects:{invalidate:invalidatePrediccionCache,alert:crearAlertaDesdeAsignacionReporte,broadcast:notificarReporteCriticoAsignado,notify:crearNotificacion,storageFailure:()=>console.error('[cloudinary] no se pudo eliminar evidencia')}}));
const input = req => ({id:Number(req.params.id),actor:req.user,file:req.file,evidenceId:Number(req.params.evidenciaId),fields:req.body});
export const deleteReporte = casoHttp(gestionReportes.deleteReporte,input);
export const toggleLikeReporte = casoHttp(gestionReportes.toggleLikeReporte,input);
export const listEvidenciasReporte = casoHttp(gestionReportes.listEvidenciasReporte,input);
export const addEvidenciaReporte = casoHttp(gestionReportes.addEvidenciaReporte,input,{status:201});
export const deleteEvidenciaReporte = casoHttp(gestionReportes.deleteEvidenciaReporte,input);
export const asignarEntidadReporte = casoHttp(gestionReportes.asignarEntidadReporte,input,{status:201});
