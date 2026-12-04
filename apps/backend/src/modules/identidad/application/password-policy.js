import { PasswordPolicyError, CredencialRechazada } from '../domain/seguridad.js';

// La consulta anónima requiere posesión del token aleatorio; nunca acepta un correo/rol del cliente.
export function createPasswordPolicyQueries({ users, policies, tokens, clock }) {
  return {
    async forUser(id) {
      const user = await users.findState(id);
      if (!user || Number(user.activo) !== 1 || user.deleted_at) throw new CredencialRechazada('No autorizado.');
      return policies.passwordPolicy(user);
    },
    async forReset(token) {
      if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new PasswordPolicyError('Token invalido.');
      const user = await users.findByResetToken(tokens.hash(token));
      if (!user || Number(user.activo) !== 1 || user.deleted_at || !user.token_reset_exp ||
          !Number.isFinite(new Date(user.token_reset_exp).getTime()) || new Date(user.token_reset_exp).getTime() <= clock.now()) {
        throw new PasswordPolicyError('Token invalido o expirado.');
      }
      return policies.passwordPolicy(user);
    },
  };
}
