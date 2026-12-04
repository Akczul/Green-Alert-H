import { FalloCaso } from '../../domain/fallo.js';
import { successResponse, errorResponse } from '../../../../utils/response.js';

const codes = { validation:400, unauthenticated:401, forbidden:403, missing:404, conflict:409, saturated:429, dependency:502 };
// Los DTO se construyen aquí: los núcleos no conocen Request, Response ni Express.
export const casoHttp = (action, input, { status = 200, privateResponse = false, onError } = {}) => async (req, res, next) => {
  try {
    const result = await action(input(req));
    if (privateResponse) res.setHeader('Cache-Control', 'no-store');
    return successResponse(res, result.data, result.message, status);
  } catch (error) {
    if (error instanceof FalloCaso) return errorResponse(res, error.message, codes[error.kind] || 500);
    if (onError) return onError(error,res,next);
    return next(error);
  }
};
