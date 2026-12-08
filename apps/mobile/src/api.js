import { jwtDecode } from 'jwt-decode';
import { validateApiUrl } from './domain';

export class ApiError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}
const rejected = e => e.status === 401 || (e.status === 403 && /token inv[aá]lido o expirado|cuenta desactivada/i.test(e.message));
const stale = () => new ApiError('La sesión cambió. Inicia sesión de nuevo.', 401);
// Generaciones y cola de SecureStore: ninguna respuesta anterior publica otra identidad.
export function createClient({baseUrl, allowHttp = false, storage, fetcher = fetch, onExpired = () => {}, now = Date.now, timeout = 15000}) {
  let server = baseUrl, session = null, generation = 0, writes = Promise.resolve();
  let refreshing = null, restoring = null, authenticating = false, closing = null, profiling = null;
  const current = version => { if (version !== generation) throw stale(); };
  const persist = (value, version) => {
    writes = writes.catch(() => {}).then(async () => {
      current(version);
      try { await (value ? storage.set(value) : storage.clear()); }
      catch { throw new ApiError('No fue posible guardar la sesión de forma segura. Reintenta en este dispositivo.'); }
      current(version);
    });
    return writes;
  };
  const clear = async () => {
    const version = ++generation;
    session = null;
    onExpired();
    await persist(null, version);
  };
  async function commit(next, version) {
    current(version);
    await persist(next, version);
    current(version);
    session = next;
    return next.user;
  }
  async function wire(path, {method = 'GET', body, token, multipart = false, timeoutMs = timeout, headers = {}, signal} = {}, target = server) {
    const url = validateApiUrl(target, allowHttp);
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) throw new ApiError('Ruta de API inválida.');
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, {once: true});
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await fetcher(`${url}${path}`, {
        method, signal: controller.signal,
        headers: {Accept: 'application/json', ...(token ? {Authorization: `Bearer ${token}`} : {}), ...(!multipart && body ? {'Content-Type':'application/json'} : {}), ...headers},
        body: body ? (multipart ? body : JSON.stringify(body)) : undefined,
      });
      let payload;
      try { payload = await response.json(); }
      catch { throw new ApiError('El servidor devolvió una respuesta no válida.', response.status); }
      if (!response.ok) throw new ApiError(payload.message || `Error HTTP ${response.status}`, response.status);
      return payload.data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(controller.signal.aborted ? (signal?.aborted ? 'Operación cancelada.' : 'Tiempo de espera agotado. Comprueba tu conexión.') : 'No hay conexión con el servidor. Comprueba la red e intenta de nuevo.');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
  function normalize(data, previous = {}) {
    const next = {accessToken: data?.accessToken || data?.token, refreshToken: data?.refreshToken || previous.refreshToken, user: data?.user || previous.user};
    if (typeof next.accessToken !== 'string' || !next.accessToken || typeof next.refreshToken !== 'string' || !next.refreshToken || !next.user || typeof next.user.rol !== 'string') throw new ApiError('Contrato de sesión incompleto. Revisa la integración de seguridad.');
    return next;
  }
  async function refresh() {
    if (refreshing) return refreshing;
    const version = generation, previous = session;
    const task = (async () => {
      if (!previous?.refreshToken) throw new ApiError('Inicia sesión de nuevo.', 401);
      try {
        const data = await wire('/auth/refresh', {method:'POST', body:{refreshToken:previous.refreshToken}});
        current(version);
        await commit(normalize(data, previous), version);
      } catch (error) {
        if (version === generation && [400,401,403].includes(error.status)) await clear();
        throw error;
      }
    })();
    refreshing = task;
    try { await task; } finally { if (refreshing === task) refreshing = null; }
  }
  async function request(path, options = {}) {
    if (!session || closing) throw new ApiError('Inicia sesión de nuevo.', 401);
    const version = generation;
    let exp = 0;
    try { exp = jwtDecode(session.accessToken).exp || 0; } catch { /* El servidor valida la firma. */ }
    if (!exp || exp * 1000 - now() < 120000) await refresh();
    current(version);
    if (closing) throw stale();
    try { const result = await wire(path, {...options, token:session.accessToken}); current(version); if (closing) throw stale(); return result; }
    catch (error) {
      if (version !== generation || !rejected(error) || closing) throw error;
      await refresh();
      current(version);
      if (options.method && options.method.toUpperCase() !== 'GET') throw new ApiError('Sesión renovada. Revisa tus reportes antes de volver a enviar.', 401);
      try { const result = await wire(path, {...options, token:session.accessToken}); current(version); if (closing) throw stale(); return result; }
      catch (retryError) { if (version === generation && rejected(retryError)) await clear(); throw retryError; }
    }
  }
  async function authenticateAt(path, body) {
    if (authenticating || restoring || closing || session) throw new ApiError('Hay una sesión u operación pendiente. Espera o cierra sesión.');
    authenticating = true;
    const version = ++generation, target = server;
    let next;
    try {
      next = normalize(await wire(path, {method:'POST', body}, target));
      return await commit(next, version);
    } catch (error) {
      // Si falló SecureStore o se canceló el intento, revocar únicamente la sesión recién emitida.
      if (next?.refreshToken) await wire('/auth/logout', {method:'POST', body:{refreshToken:next.refreshToken,allDevices:false}}, target).catch(() => {});
      throw error;
    } finally { authenticating = false; }
  }
  const client = {
    request,
    publicRequest: async (path, options) => { const version = generation; const value = await wire(path, options); current(version); return value; },
    server: () => server,
    getUser: () => session?.user || null,
    isCurrentUser: value => Boolean(value && !closing && session?.user === value),
    draftScope: () => session?.user.id_usuario ? `${server}|${session.user.id_usuario}` : null,
    useServer(input) {
      if (session) throw new ApiError('Cierra sesión antes de cambiar de servidor.');
      if (authenticating || restoring || refreshing || closing) throw new ApiError('Espera a que termine la operación pendiente.');
      server = validateApiUrl(String(input || '').trim().replace(/\/+$/, ''), allowHttp);
      generation++;
      return server;
    },
    authenticate(form, register) {
      return authenticateAt(register ? '/auth/register' : '/auth/login', {email:form.email.trim().toLowerCase(), password:form.password, ...(!register && form.totp ? {totp:form.totp} : {}), ...(register ? {nombre:form.nombre.trim(),apellido:form.apellido.trim()} : {})});
    },
    federatedExchange: body => authenticateAt('/auth/mobile/oauth/exchange', body),
    async changePassword(fields) {
      await request('/auth/cambiar-contrasena', {method:'PATCH',body:fields});
      // El contrato del servidor ya revocó todas las sesiones; no se hace otro envío de contraseña.
      await clear();
    },
    async restore() {
      if (restoring) return restoring;
      const version = generation;
      const task = (async () => {
        await writes.catch(() => {});
        const saved = await storage.get();
        current(version);
        if (!saved) return null;
        try { session = normalize(saved); } catch { await clear(); return null; }
        const data = await request('/auth/perfil');
        current(version);
        if (!data?.user || typeof data.user.rol !== 'string') throw new ApiError('Perfil de usuario no válido. Revisa la integración de seguridad.');
        return commit({...session,user:data.user}, version);
      })();
      restoring = task;
      try { return await task; } finally { if (restoring === task) restoring = null; }
    },
    async profile() {
      if (profiling) return profiling;
      const version = generation;
      const task = (async () => {
        const data = await request('/auth/perfil'); current(version);
        if (!data?.user || typeof data.user.rol !== 'string') throw new ApiError('Perfil de usuario no válido. Revisa la integración de seguridad.');
        return commit({...session,user:data.user}, version);
      })();
      profiling = task;
      try { return await task; } finally { if (profiling === task) profiling = null; }
    },
    async logout({allDevices=false}={}) {
      if (closing) return closing;
      const task = (async () => {
        if (authenticating || restoring && !session) { await clear(); return; }
        if (refreshing) { try { await refreshing; } catch (error) { if (allDevices || !session) { if (allDevices) throw error; return; } } }
        if (allDevices && session) await refresh();
        if (session?.refreshToken) await wire('/auth/logout', {method:'POST', ...(allDevices?{token:session.accessToken}:{}), body:{refreshToken:session.refreshToken,allDevices}});
        await clear();
      })();
      closing = task;
      try { await task; } finally { if (closing === task) closing = null; }
    },
  };
  return client;
}
