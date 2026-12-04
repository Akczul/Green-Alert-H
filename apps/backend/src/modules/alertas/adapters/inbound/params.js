import { parseZonasParams } from '../../../zonas-riesgo/adapters/inbound/zonas-params.js';
import { NIVEL_RANK } from '../../domain/predictivas.js';
const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const validationError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const clampInt = (value, { fallback, min, max }) => {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    throw validationError(`El parametro debe ser un entero entre ${min} y ${max}.`);
  }
  return Math.max(min, Math.min(max, parsed));
};

export const parseAlertasParams = (query = {}) => {
  const zonasParams = parseZonasParams(query);
  const limite = clampInt(query.limite, { fallback: 10, min: 1, max: 50 });
  const nivel_min = query.nivel_min === undefined || query.nivel_min === ''
    ? 'medio'
    : String(query.nivel_min).toLowerCase();
  if (!NIVEL_RANK[nivel_min]) {
    throw validationError('nivel_min debe ser uno de: bajo, medio, alto, critico.');
  }
  const lat = toNumber(query.lat);
  const lng = toNumber(query.lng);
  const radio_km = toNumber(query.radio_km);

  if (query.lat !== undefined && (lat === null || lat < -90 || lat > 90)) {
    throw validationError('lat debe ser un numero entre -90 y 90.');
  }
  if (query.lng !== undefined && (lng === null || lng < -180 || lng > 180)) {
    throw validationError('lng debe ser un numero entre -180 y 180.');
  }
  if (query.radio_km !== undefined && (radio_km === null || radio_km <= 0 || radio_km > 500)) {
    throw validationError('radio_km debe ser un numero mayor a 0 y menor o igual a 500.');
  }
  const hasLat = query.lat !== undefined && query.lat !== null && query.lat !== '';
  const hasLng = query.lng !== undefined && query.lng !== null && query.lng !== '';
  if (hasLat !== hasLng) {
    throw validationError('lat y lng deben enviarse juntos.');
  }
  if (query.radio_km !== undefined && (!hasLat || !hasLng)) {
    throw validationError('radio_km requiere lat y lng.');
  }

  return {
    ...zonasParams,
    limite,
    nivel_min,
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lng: lng !== null && lng >= -180 && lng <= 180 ? lng : null,
    radio_km: radio_km !== null && radio_km > 0 ? Math.min(radio_km, 500) : null,
  };
};

