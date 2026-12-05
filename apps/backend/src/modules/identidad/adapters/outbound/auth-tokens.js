import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
// Algoritmos/formato/expiración existentes; configuración privada inyectada y leída al usarla.
export function createAuthTokens(settings) {
const DEFAULT_ACCESS_EXPIRES_IN='15m',DEFAULT_REFRESH_EXPIRES_DAYS=7;
const getJwtSecret = () => {
  if (!settings.secret()) {
    const error = new Error('JWT_SECRET no configurado');
    error.statusCode = 500;
    throw error;
  }

  return settings.secret();
};

const validateGeneratedToken = (token, secret, user) => {
  const decoded = jwt.verify(token, secret);

  if (
    Number(decoded.sub) !== Number(user.id_usuario) ||
    decoded.email !== user.email ||
    decoded.rol !== user.rol ||
    (user.id_entidad && Number(decoded.id_entidad) !== Number(user.id_entidad)) ||
    (user.uuid && decoded.uuid !== user.uuid)
  ) {
    const error = new Error('JWT generado no coincide con el usuario autenticado');
    error.statusCode = 500;
    throw error;
  }

  return decoded;
};

const buildToken = (user, session) => {
  const secret = getJwtSecret();
  const expiresIn = settings.accessExpiry() || DEFAULT_ACCESS_EXPIRES_IN;

  const token = jwt.sign(
    {
      sid: session.sid,
      ver: session.ver,
      sub: user.id_usuario,
      uuid: user.uuid,
      rol: user.rol,
      id_entidad: user.id_entidad ?? null,
      email: user.email,
    },
    secret,
    { expiresIn }
  );

  validateGeneratedToken(token, secret, user);

  return token;
};

const getRefreshExpiresDays = () => {
  const value = Number(settings.refreshDays());
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_REFRESH_EXPIRES_DAYS;
};

const getRefreshTokenExpiration = () => {
  const exp = new Date();
  exp.setDate(exp.getDate() + getRefreshExpiresDays());
  return exp;
};

const buildRefreshToken = () => {
  const rawToken = crypto.randomBytes(64).toString('hex');
  return {
    rawToken,
    tokenHash: hashToken(rawToken),
    expiresAt: getRefreshTokenExpiration(),
  };
};

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const generateOtpCode = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

const buildResetToken = () => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  return { rawToken, tokenHash };
};

return {crearRefresh:buildRefreshToken,emitirAcceso:buildToken,hash:hashToken,otp:generateOtpCode,reset:buildResetToken};
}
