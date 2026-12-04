export const NIVEL_RANK = { bajo:1, medio:2, alto:3, critico:4 };
const distanceKm = (a, b) => {
  const radius = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(h));
};


export function seleccionarAlertas(zonas,params) {
  const minRank = NIVEL_RANK[params.nivel_min] || NIVEL_RANK.medio;
  const origin = params.lat !== null && params.lng !== null ? { lat: params.lat, lng: params.lng } : null;

  return zonas
    .filter((zona) => (NIVEL_RANK[zona.nivel] || 1) >= minRank)
    .filter((zona) => !params.tipo || zona.tipo_dominante === params.tipo)
    .map((zona) => ({
      id: zona.id,
      zona_id: zona.zona_id,
      centro: zona.centro,
      tipo_dominante: zona.tipo_dominante,
      subcategoria_dominante: zona.subcategoria_dominante,
      municipio: zona.municipio,
      departamento: zona.departamento,
      n_reportes: zona.n_reportes,
      n_reportes_previo: zona.n_reportes_previo,
      tendencia: zona.tendencia,
      score: zona.score,
      nivel: zona.nivel,
      ultimo_reporte: zona.ultimo_reporte,
      distancia_km: origin ? Number(distanceKm(origin, zona.centro).toFixed(2)) : null,
    }))
    .filter((alerta) => !origin || !params.radio_km || alerta.distancia_km <= params.radio_km)
    .sort((a, b) => b.score - a.score)
    .slice(0, params.limite);


}
