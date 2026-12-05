import { FalloCaso } from '../../comun/domain/fallo.js';
import {normalizeHasta,parseAnalyticsLimit} from '../domain/filtros.js';
export function createAnaliticaReportes({reader,images,temporary}) {
return {
async paraExportacion(query={}) { const {tipo_contaminacion,estado,nivel_severidad,municipio,desde,hasta}=query;return reader.findForExport({tipo_contaminacion,estado,nivel_severidad,municipio,desde,hasta:normalizeHasta(hasta)}); },
async sugerirContenidoReporte(input) {
    const files = input.files;

    if (files.length === 0) {
      throw new FalloCaso('validation','Debes adjuntar al menos una imagen para generar la sugerencia.');
    }

    const firstImage = files.find((file) => file.mimetype?.startsWith('image/'));
    if (!firstImage) {
      throw new FalloCaso('validation','La sugerencia solo acepta imagenes.');
    }

    const contenido = await images.suggest(firstImage, input.fields?.categoria || null);

    return {data:contenido,message:'Contenido sugerido correctamente.'};
  
},
async getStats(input) {
    const stats = await reader.getStats();
    return {data:{ stats },message:'ok'};
  
},
async getStatsByCategoria(input) {
    const data = await reader.getStatsByCategoria();
    return {data:{ data, total: data.length },message:'Estadisticas por categoria obtenidas correctamente.'};
  
},
async getStatsTimeline(input) {
    const bucket = String(input.filters.bucket ?? 'week').toLowerCase();

    if (!['week', 'month'].includes(bucket)) {
      throw new FalloCaso('validation','El parametro bucket debe ser week o month.');
    }

    const limit = parseAnalyticsLimit(input.filters.limit);
    const data = await reader.getStatsTimeline({ bucket, limit });

    return {data:{ data, bucket, limit, total: data.length },message:'Timeline de reportes obtenido correctamente.'};
  
},
async getHeatmapPoints(input) {
    const data = await reader.getHeatmapPoints();
    return {data:{ data, total: data.length },message:'Puntos de heatmap obtenidos correctamente.'};
  
},
async getStatsIA(input) {
    const data = await reader.getStatsIA({ dias: input.filters?.dias });
    return {data:{ data },message:'Estadisticas IA obtenidas correctamente.'};
  
},
async getZonasRiesgo(input) {
    const zonas = await reader.getZonasRiesgo({
      dias: input.filters?.dias,
      min_score: input.filters?.min_score,
    });

    return {data:{ zonas, total: zonas.length },message:'Zonas de riesgo obtenidas correctamente.'};
  
},
async getAlertasPredictivas(input) {
    const alertas = await reader.getAlertasPredictivas({
      nivel_min: input.filters?.nivel_min,
      tipo: input.filters?.tipo,
      limite: input.filters?.limite,
      dias: input.filters?.dias,
      lat: input.filters?.lat,
      lng: input.filters?.lng,
      radio_km: input.filters?.radio_km,
    });

    return {data:{ alertas, total: alertas.length },message:'Alertas predictivas obtenidas correctamente.'};
  
},
async analizarImagen(input) {try {
    if (!input.file) {
      throw new FalloCaso('validation','Imagen requerida.');
    }

    const analysis = await images.classify(input.file);
    return {data:analysis,message:'Imagen analizada correctamente.'};
  } finally {if(input.file?.path)await temporary.remove(input.file.path).catch(()=>{});}
},
};
}
