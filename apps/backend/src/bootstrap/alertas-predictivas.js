import { consultarZonasRiesgo,prediccionCache } from './zonas-riesgo.js';
import { createAlertasPredictivas } from '../modules/alertas/application/predictivas.js';
export const calcularAlertasPredictivas = createAlertasPredictivas({zones:consultarZonasRiesgo,cache:prediccionCache,clock:{iso:()=>new Date().toISOString()}});
