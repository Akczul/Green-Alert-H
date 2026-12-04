import { seleccionarAlertas } from '../domain/predictivas.js';
export function createAlertasPredictivas({zones,cache,clock}) {
const cacheKey=(name,params)=>name+':'+JSON.stringify(params);
const calcularAlertasPredictivas = async (params) => {
  const key = cacheKey('alertas', {
    dias: params.dias,
    tipo: params.tipo,
    min_score: params.min_score,
    limite: params.limite,
    nivel_min: params.nivel_min,
    lat: params.lat,
    lng: params.lng,
    radio_km: params.radio_km,
  });
  const revision = await cache.getRevision?.();
  const cached = await cache.get(key, revision);
  if (cached) return cached;

  const zonasPayload = await zones({ ...params, min_score: params.min_score ?? 0 });
  const alertas = seleccionarAlertas(zonasPayload.zonas,params);

  const payload = {
    generado_en: clock.iso(),
    alertas,
  };

  return cache.set(key, payload, revision);
};

return calcularAlertasPredictivas;
}
