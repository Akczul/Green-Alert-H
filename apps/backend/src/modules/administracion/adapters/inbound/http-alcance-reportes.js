export function createAlcanceReportesHttp({ alcance }) {
  const wrap = action => async (req, res, next) => {
    try { await action(req); return next(); }
    catch (error) {
      if ([400, 403, 404].includes(error.statusCode)) return res.status(error.statusCode).json({ status: 'error', message: error.message });
      return next(error);
    }
  };
  return {
    reporte: wrap(req => {
      if (!/^[1-9]\d{0,14}$/.test(String(req.params.id))) throw Object.assign(new Error('ID inválido.'), { statusCode: 400 });
      return alcance.reporte(req.user, Number(req.params.id), req.method === 'POST' && req.path.endsWith('/asignaciones') ? (req.body ?? {}) : undefined);
    }),
    global: wrap(req => alcance.global(req.user)),
    entidad: wrap(req => alcance.entidad(req.user, req.params.id)),
  };
}
