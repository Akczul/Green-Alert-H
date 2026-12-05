import jwt from 'jsonwebtoken';
import { randomUUID, createHash } from 'node:crypto';
import pool from '../config/database.js';
import { RefreshTokenModel } from '../models/refresh-token.model.js';
import { createSeguridad } from '../modules/identidad/application/seguridad.js';
import { createMysqlSessionReader } from '../modules/identidad/adapters/outbound/mysql-session-reader.js';
import { passwordBlocklist } from '../modules/identidad/adapters/outbound/passwords.js';
import { createBreachedPasswords } from '../modules/identidad/adapters/outbound/breached-passwords.js';
import { createAuthMiddleware } from '../modules/identidad/adapters/inbound/auth-middleware.js';
import { createSessionLimits } from '../modules/identidad/adapters/outbound/session-limits.js';
import { createWebSession } from '../modules/identidad/adapters/inbound/web-session.js';
import { adminMfa } from './admin-mfa.js';
import { createPasswordPolicyQueries } from '../modules/identidad/application/password-policy.js';
import { UsuarioModel } from '../models/usuario.model.js';
export const sessionLimits = process.env.SESSION_LIMITS_ENABLED === 'true' ? createSessionLimits({
  pool, idleSeconds: Number(process.env.SESSION_IDLE_SECONDS ?? 1800), maxSeconds: Number(process.env.SESSION_MAX_SECONDS ?? 604800),
}) : null;
const reader = createMysqlSessionReader({ pool });
const breached = process.env.PASSWORD_BREACH_CHECK_ENABLED === 'true' ? createBreachedPasswords() : null;
export const seguridad = createSeguridad({
  tokens: { verify: (token) => jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }) },
  sesiones: {
    findActive: async (sid, userId) => {
      const state = await reader.findActive(sid, userId);
      if (state && sessionLimits && !await sessionLimits.check(sid, userId)) return null;
      return state;
    },
    create: (data) => RefreshTokenModel.create(data),
    revokeByHash: (hash) => RefreshTokenModel.revokeByHash(hash),
    revokeAllForUser: (id) => RefreshTokenModel.revokeAllForUser(id),
  },
  usuarios: reader, identificadores: { next: randomUUID },
  passwords: { isBlocked: async (value, original) => passwordBlocklist.isBlocked(value, original) || (breached ? await breached.isBlocked(original) : false),
    mfaGuaranteed: user => adminMfa?.isGuaranteed(user) ?? false },
});
export const { verifyToken, optionalAuth } = createAuthMiddleware({ verificarAcceso: (token) => seguridad.verificarAcceso(token) });
export const passwordPolicyQueries = createPasswordPolicyQueries({
  users: { findState: id => reader.findState(id), findByResetToken: hash => UsuarioModel.findByResetToken(hash) },
  policies: seguridad, tokens: { hash: value => createHash('sha256').update(value).digest('hex') }, clock: { now: Date.now },
});
export const webSession = createWebSession({ refreshSeconds: Number(process.env.SESSION_MAX_SECONDS ?? 604800) });
