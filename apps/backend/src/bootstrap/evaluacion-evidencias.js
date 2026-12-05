import {createEvaluarEvidencias} from '../modules/reportes-gestion/application/evaluar-evidencias.js';
import {descripcionArchivos} from '../modules/reportes-gestion/adapters/outbound/descripcion-archivos.js';
export const calcularScoreEvidencias=createEvaluarEvidencias({archivos:descripcionArchivos,clock:{date:()=>new Date()},maxExifAgeHours:Number(process.env.EXIF_MAX_HORAS||72)});
