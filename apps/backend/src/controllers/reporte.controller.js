// Contrato de importaciones conservado; ninguna regla ni formato se ensambla aquí.
export {createReporte} from '../bootstrap/reportes-creacion.js';
export {getReportes,getMisReportes,getReporteById,getTrendingReportes} from '../bootstrap/reportes-lectura.js';
export {exportReportes} from '../bootstrap/analitica-reportes.js';
export { updateReporte } from '../bootstrap/moderacion.js';

export { toggleLikeReporte, asignarEntidadReporte, deleteReporte, listEvidenciasReporte, addEvidenciaReporte, deleteEvidenciaReporte } from '../bootstrap/reportes-gestion.js';

export {getStats,getStatsByCategoria,getStatsTimeline,getHeatmapPoints,getStatsIA,getZonasRiesgo,getAlertasPredictivas,sugerirContenidoReporte,analizarImagen} from '../bootstrap/analitica-reportes.js';
