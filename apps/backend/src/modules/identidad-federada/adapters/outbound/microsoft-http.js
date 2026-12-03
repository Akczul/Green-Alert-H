import { request as httpsRequest } from 'node:https';

// Docker Desktop puede resolver Microsoft solo por IPv6 aunque no tenga esa ruta.
// Acotado a Microsoft: IPv4 con DNS normal y validación TLS predeterminada, sin redirecciones.
export const createMicrosoftFetch = ({ request = httpsRequest } = {}) => (url, init = {}) => new Promise((resolve, reject) => {
  const endpoint = new URL(url);
  if (endpoint.origin !== 'https://login.microsoftonline.com' || endpoint.username || endpoint.password) {
    throw new Error('Endpoint Microsoft no admitido.');
  }
  const body = init.body === undefined ? undefined : String(init.body);
  const req = request(endpoint, {
    method: init.method || 'GET', family: 4, signal: init.signal,
    headers: { ...init.headers, ...(body === undefined ? {} : { 'Content-Length': Buffer.byteLength(body) }) },
  }, (res) => {
    const chunks = []; let size = 0;
    res.on('error', reject);
    res.on('aborted', () => reject(new Error('Respuesta Microsoft interrumpida.')));
    res.on('data', chunk => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) { req.destroy(new Error('Respuesta Microsoft demasiado grande.')); return; }
      chunks.push(chunk);
    });
    res.on('end', () => resolve({
      status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300,
      json: async () => JSON.parse(Buffer.concat(chunks).toString('utf8')),
    }));
  });
  req.on('error', reject);
  req.end(body);
});
