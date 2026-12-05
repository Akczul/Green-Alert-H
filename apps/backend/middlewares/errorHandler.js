// ruta no encontrada 
export const notFoundHandler = (req, res, next) => {
  res.status(404).json({
    status: 'error',
    message: `ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
};

// manejador global de errores 
 
export const errorHandler = (err, req, res, next) => {
  console.error('error:', err.code || err.name || 'Error');

  const unavailable = ['ECONNREFUSED', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR'].includes(err.code) || err.message === 'Queue limit reached.';
  const statusCode = err.statusCode || (err.name === 'MulterError' ? 400 : unavailable ? 503 : 500);
  if (unavailable) res.set('Retry-After', '2');

  res.status(statusCode).json({
    status: 'error',
    message: unavailable ? 'Capacidad o dependencia no disponible. Reintenta más tarde.' : err.message || 'error interno del servidor',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
