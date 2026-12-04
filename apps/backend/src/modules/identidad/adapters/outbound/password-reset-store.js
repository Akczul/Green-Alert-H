// CAS + revocación en la misma transacción: dos solicitudes con el mismo token no pueden ganar.
export function createPasswordResetStore({ pool }) {
  return {
    async change(id, passwordHash, policyGuard) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [result] = await connection.execute(`UPDATE usuarios SET password_hash = ?,
          token_reset = NULL, token_reset_exp = NULL, auth_version = auth_version + 1, updated_at = NOW()
          WHERE id_usuario = ? AND activo = 1 AND deleted_at IS NULL
          AND auth_version = ? AND rol = ?
          AND (? = 0 OR (rol = 'admin' AND EXISTS (SELECT 1 FROM admin_mfa WHERE id_usuario = ?)))`,
          [passwordHash, id, policyGuard.authVersion, policyGuard.role, policyGuard.mfaGuaranteed ? 1 : 0, id]);
        if (!result.affectedRows) { await connection.rollback(); return false; }
        await connection.execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id_usuario = ? AND revoked_at IS NULL', [id]);
        await connection.commit();
        return true;
      } catch (error) { await connection.rollback(); throw error; }
      finally { connection.release(); }
    },
    async consume(id, expectedHash, passwordHash, policyGuard = null) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [result] = await connection.execute(`UPDATE usuarios SET password_hash = ?,
          token_reset = NULL, token_reset_exp = NULL, auth_version = auth_version + 1, updated_at = NOW()
          WHERE id_usuario = ? AND token_reset = ? AND token_reset_exp > NOW()
          AND activo = 1 AND deleted_at IS NULL
          AND (? = 0 OR (auth_version = ? AND rol = ?))
          AND (? = 0 OR (rol = 'admin' AND EXISTS (SELECT 1 FROM admin_mfa WHERE id_usuario = ?)))`,
          [passwordHash, id, expectedHash, policyGuard ? 1 : 0, policyGuard?.authVersion ?? 0,
            policyGuard?.role ?? '', policyGuard?.mfaGuaranteed ? 1 : 0, id]);
        if (!result.affectedRows) { await connection.rollback(); return false; }
        await connection.execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id_usuario = ? AND revoked_at IS NULL', [id]);
        await connection.commit();
        return true;
      } catch (error) { await connection.rollback(); throw error; }
      finally { connection.release(); }
    },
  };
}
