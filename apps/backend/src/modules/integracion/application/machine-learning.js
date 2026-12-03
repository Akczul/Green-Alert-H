// Casos de uso: Express conserva autorización y extracción; FastAPI aprende e infiere.
import { esSuperadmin } from '../../administracion/domain/jerarquia.js';

const invalid = message => Object.assign(new Error(message), { statusCode: 400 });
const identifier = value => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value ?? '')) throw invalid('Identificador inválido.');
  return value;
};

export function createMachineLearning({ snapshots, analytics, uuid, clock }) {
  const authorize = user => {
    if (!['admin', 'moderador'].includes(user?.rol)) throw Object.assign(new Error('Rol no autorizado.'), { statusCode: 403 });
    return { scope: `user:${user.sub}` };
  };
  return {
    async train(user, input = {}) {
      const context = authorize(user);
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw invalid('Entrada de entrenamiento inválida.');
      if (Object.keys(input).some(k => k !== 'source') || !['mysql', 'synthetic'].includes(input.source)) throw invalid('Seleccione mysql o synthetic.');
      if (input.source === 'synthetic') return analytics.request('/internal/v1/demo-training-jobs', { body: {}, ...context });
      // Un administrador limitado no recibe agregados de reportes ajenos a su ámbito.
      if (!esSuperadmin(user)) throw Object.assign(new Error('El conjunto MySQL global requiere superadministrador.'), { statusCode: 403 });
      const end = new Date(clock.now());
      const histories = await snapshots.weekly(end);
      return analytics.request('/internal/v1/training-jobs', { body: { run_id: uuid(), source_kind: 'mysql',
        source_revision: `mysql-weekly-snapshot-${end.toISOString()}`, histories }, ...context });
    },
    async jobs(user) { return analytics.request('/internal/v1/training-jobs', authorize(user)); },
    async job(user, id) { const context = authorize(user); return analytics.request(`/internal/v1/training-jobs/${identifier(id)}`, context); },
    async model(user, id) { const context = authorize(user); return analytics.request(`/internal/v1/runs/${identifier(id)}`, context); },
    async summary(user) { return analytics.request('/internal/v1/model-summary', authorize(user)); },
    async forecast(user, id, input = {}) {
      const context = authorize(user); identifier(id);
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw invalid('Entrada de inferencia inválida.');
      const horizon = input.horizon_weeks ?? 1;
      if (Object.keys(input).some(k => k !== 'horizon_weeks') || !Number.isInteger(horizon) || horizon < 1 || horizon > 8) throw invalid('Horizonte entero entre 1 y 8 semanas.');
      // El navegador no controla identidades, características, roles ni la procedencia.
      const snapshot = await analytics.request(`/internal/v1/models/${id}/snapshot`, context);
      return analytics.request('/internal/v1/forecast-runs', { body: { ...snapshot, run_id: uuid(), model_id: id,
        horizon_weeks: horizon }, ...context });
    },
  };
}
