import { Router } from 'express';
import { verifyToken, requireRoles } from '../middlewares/auth.middleware.js';
import { adminHttp } from '../src/bootstrap/administracion.js';
import { operaciones, outbox, reconcile, machineLearning } from '../src/bootstrap/integracion.js';
import { prediccionCache } from '../src/bootstrap/zonas-riesgo.js';
import { alcanceReportesHttp } from '../src/bootstrap/alcance-reportes.js';

const router = Router();
router.use(verifyToken);
const wrap = (fn, status = 200) => async (req, res, next) => {
  try { res.status(status).json({ status: 'success', message: 'Operación completada', data: await fn(req) }); }
  catch (error) { next(error); }
};
const range = (query, hours = false) => {
  const now = Date.now();
  const to = new Date(query.to ?? (hours ? Math.ceil(now / 3600000) * 3600000 : now));
  const from = new Date(query.from ?? to.getTime() - 30 * 86400000);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from >= to ||
      to - from > 366 * 86400000 || (hours && (from.getTime() % 3600000 || to.getTime() % 3600000))) {
    throw Object.assign(new Error('Rango inválido; máximo 366 días, indicadores en horas UTC completas.'), { statusCode: 400 });
  }
  return { from: from.toISOString(), to: to.toISOString() };
};
router.post('/analisis/riesgo', requireRoles('admin', 'moderador'), wrap(req => operaciones.risk(req.user, req.body)));
router.post('/ml/entrenamientos', requireRoles('admin', 'moderador'), wrap(req => machineLearning.train(req.user, req.body), 202));
router.get('/ml/entrenamientos', requireRoles('admin', 'moderador'), wrap(req => machineLearning.jobs(req.user)));
router.get('/ml/entrenamientos/:id', requireRoles('admin', 'moderador'), wrap(req => machineLearning.job(req.user, req.params.id)));
router.get('/ml/modelos/:id', requireRoles('admin', 'moderador'), wrap(req => machineLearning.model(req.user, req.params.id)));
router.post('/ml/modelos/:id/predecir', requireRoles('admin', 'moderador'), wrap(req => machineLearning.forecast(req.user, req.params.id, req.body)));
router.get('/ml/resumen', requireRoles('admin', 'moderador'), wrap(req => machineLearning.summary(req.user)));
router.get('/reportes/:id/historial', alcanceReportesHttp.reporte, wrap(req => {
  if (!/^[1-9]\d{0,14}$/.test(req.params.id)) throw Object.assign(new Error('ID inválido.'), { statusCode: 400 });
  return operaciones.history(req.user, req.params.id, { ...range(req.query), limit: 100 });
}));
router.get('/indicadores', requireRoles('admin', 'moderador'), wrap(req => operaciones.indicators(req.user, range(req.query, true))));
router.get('/cache/metricas', requireRoles('admin'), adminHttp.requireSuperadmin, wrap(() => prediccionCache.metrics?.() ?? { mode: 'memory' }));
router.post('/eventos/reenviar', requireRoles('admin'), adminHttp.requireSuperadmin, wrap(() => outbox.drain()));
router.post('/eventos/reconciliar/:day', requireRoles('admin'), adminHttp.requireSuperadmin, wrap(req => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.day) || !Number.isFinite(Date.parse(req.params.day))) {
    throw Object.assign(new Error('Día UTC inválido.'), { statusCode: 400 });
  }
  return reconcile(req.params.day);
}));
export default router;
