// Puentes heredados: una única caché compartida entre zonas y alertas.
import { prediccionCache } from '../bootstrap/zonas-riesgo.js';
export { consultarZonasRiesgo as calcularZonasRiesgo } from '../bootstrap/zonas-riesgo.js';
export { parseZonasParams } from '../modules/zonas-riesgo/adapters/inbound/zonas-params.js';
export { DEFAULT_CELDA_GRADOS } from '../modules/zonas-riesgo/domain/zonas-riesgo.js';
export { PREDICCION_CACHE_TTL_MS } from '../modules/zonas-riesgo/adapters/outbound/prediction-cache.js';
export { parseAlertasParams } from '../modules/alertas/adapters/inbound/params.js';
export { calcularAlertasPredictivas } from '../bootstrap/alertas-predictivas.js';
export const invalidatePrediccionCache=()=>prediccionCache.clear();
export const getPrediccionCacheSize=()=>prediccionCache.size();
