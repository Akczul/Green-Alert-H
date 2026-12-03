// CAS + revocación en la misma transacción: dos solicitudes con el mismo token no pueden ganar.
export function createPasswordResetStore({ pool }) {
  return {
    async consume(id, expectedHash, passwordHash) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [result] = await connection.execute(`UPDATE usuarios SET password_hash = ?,
          token_reset = NULL, token_reset_exp = NULL, auth_version = auth_version + 1, updated_at = NOW()
          WHERE id_usuario = ? AND token_reset = ? AND token_reset_exp > NOW()
          AND activo = 1 AND deleted_at IS NULL`, [passwordHash, id, expectedHash]);
        if (!result.affectedRows) { await connection.rollback(); return false; }
        await connection.execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id_usuario = ? AND revoked_at IS NULL', [id]);
        await connection.commit();
        return true;
      } catch (error) { await connection.rollback(); throw error; }
      finally { connection.release(); }
    },
  };
}
