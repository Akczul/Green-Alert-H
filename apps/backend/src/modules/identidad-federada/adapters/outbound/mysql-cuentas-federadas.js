import { createHash } from 'node:crypto';
import { FederacionRechazada } from '../../domain/federacion.js';

// La huella conserva la identidad OIDC (issuer + sub), cabe en el esquema existente y evita
// colisiones entre inquilinos y las comparaciones de sub insensibles a mayúsculas de MySQL.
export const federatedSubject = (issuer, subject) => {
  if (typeof issuer !== 'string' || !issuer || typeof subject !== 'string' || !subject) {
    throw new FederacionRechazada('Identidad OIDC incompleta.');
  }
  return 'oidc-sha256:' + createHash('sha256').update(JSON.stringify([issuer, subject])).digest('hex');
};

// No se interpretan vínculos históricos sin emisor como prueba de una identidad de otro tenant.
export const createMysqlCuentasFederadas = ({ pool, uuid, usuarioModel }) => ({
  async findLinked(provider, subject, issuer) {
    const [rows] = await pool.execute(
      `SELECT u.* FROM federated_identities f JOIN usuarios u ON u.id_usuario = f.id_usuario
       WHERE f.provider = ? AND f.subject = ? AND u.deleted_at IS NULL LIMIT 1`, [provider, federatedSubject(issuer, subject)]);
    return rows[0] ?? null;
  },
  findByEmail: (email) => usuarioModel.findByEmail(email),
  async createFederated(perfil, provider) {
    const subject = federatedSubject(perfil.issuer, perfil.subject);
    const connection = await pool.getConnection();
    let id;
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        `INSERT INTO usuarios (uuid, nombre, apellido, email, password_hash, rol, email_verificado)
         VALUES (?, ?, ?, ?, ?, 'ciudadano', ?)`,
        [uuid(), perfil.nombre, perfil.apellido, perfil.email, `oauth:${provider}`, perfil.emailVerificado ? 1 : 0]);
      id = result.insertId;
      await connection.execute('INSERT INTO federated_identities (provider, subject, id_usuario, email) VALUES (?, ?, ?, ?)',
        [provider, subject, id, perfil.email]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      // Dos altas simultáneas con el mismo correo: el índice UNIQUE decide y se informa un conflicto.
      if (error.code === 'ER_DUP_ENTRY') throw new FederacionRechazada('Ya existe una cuenta con ese correo.', 409);
      throw error;
    } finally {
      connection.release();
    }
    return usuarioModel.findById(id);
  },
  touch: (idUsuario) => usuarioModel.updateUltimoAcceso(idUsuario),
});
