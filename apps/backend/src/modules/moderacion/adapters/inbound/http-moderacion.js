export function createModeracionHttp({ actualizar, successResponse, errorResponse }) {
 return async (req, res, next) => {
  try { return successResponse(res, await actualizar({ id: req.params.id, user: req.user, input: req.body }), 'Reporte actualizado.'); }
  catch (error) {
   if ([400, 403, 404, 409].includes(error.statusCode)) return errorResponse(res, error.message, error.statusCode);
   return next(error);
  }
 };
}
