import { consultarZonasRiesgo,prediccionCache } from './zonas-riesgo.js';
import { createAlertasPredictivas } from '../modules/alertas/application/predictivas.js';
import {parseAlertasParams} from '../modules/alertas/adapters/inbound/params.js';
import {createAlertasPredictivasHttp} from '../modules/alertas/adapters/inbound/http-predictivas.js';
export const calcularAlertasPredictivas = createAlertasPredictivas({zones:consultarZonasRiesgo,cache:prediccionCache,clock:{iso:()=>new Date().toISOString()}});
export const getAlertasPredictivas=createAlertasPredictivasHttp({consultar:calcularAlertasPredictivas,parseParams:parseAlertasParams});
