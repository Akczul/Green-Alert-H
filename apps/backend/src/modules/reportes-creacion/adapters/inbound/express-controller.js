import { CrearReporteError,ConflictoCreacion } from '../../domain/validaciones.js';
import { errorResponse, successResponse } from '../../../../utils/response.js';

export const createPostReporte = ({ crearReporte,fingerprint }) => async (req, res, next) => {
  try {
    const files = [
      ...(req.file ? [req.file] : []),
      ...(Array.isArray(req.files) ? req.files : []),
      ...(Array.isArray(req.files?.file) ? req.files.file : []),
      ...(Array.isArray(req.files?.files) ? req.files.files : []),
    ];
    const operationKey=req.get?.('Idempotency-Key')?.toLowerCase();
    if(operationKey!==undefined && !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(operationKey))throw new CrearReporteError('Idempotency-Key debe ser un UUID v4.');
    const data = await crearReporte({ body: req.body, user: req.user, files,...(operationKey?{operationKey,requestHash:fingerprint({body:req.body,files})}:{}) });
    return successResponse(res, data, 'Reporte creado correctamente.', 201);
  } catch (error) {
    if(error instanceof ConflictoCreacion)return errorResponse(res,error.message,409);
    if (error instanceof CrearReporteError) return errorResponse(res, error.message, 400);
    return next(error);
  }
};
