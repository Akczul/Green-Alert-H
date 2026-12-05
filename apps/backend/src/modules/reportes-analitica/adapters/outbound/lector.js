export const createAnaliticaReader = reports => ({findForExport:(...a)=>reports.findForExport(...a),
getStats:(...a)=>reports.getStats(...a),
getStatsByCategoria:(...a)=>reports.getStatsByCategoria(...a),
getStatsTimeline:(...a)=>reports.getStatsTimeline(...a),
getHeatmapPoints:(...a)=>reports.getHeatmapPoints(...a),
getStatsIA:(...a)=>reports.getStatsIA(...a),
getZonasRiesgo:(...a)=>reports.getZonasRiesgo(...a),
getAlertasPredictivas:(...a)=>reports.getAlertasPredictivas(...a)});
