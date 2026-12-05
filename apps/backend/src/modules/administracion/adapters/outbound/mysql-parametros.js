import { Conflicto, PermisoDenegado } from '../../domain/jerarquia.js';

export function createMysqlParametros({ pool, disponible }) {
  return {
    async listar() {
      // Compatibilidad de lectura con instalaciones anteriores a la migración aditiva.
      if (!await disponible()) return [];
      const [rows] = await pool.execute('SELECT clave, valor, revision FROM parametros_sistema ORDER BY clave');
      return rows.map(row => ({ ...row, valor: Number(row.valor), revision: Number(row.revision) }));
    },
    async cambiar({ actorId, actorVersion, clave, valor, revision }) {
      if (!await disponible()) throw new Conflicto('Aplica la migración 026 antes de cambiar parámetros.');
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        // Mismo orden de bloqueo que los cambios de usuarios: la revocación gana o pierde atómicamente.
        const [admins] = await conn.execute("SELECT id_usuario, nivel_admin, activo, auth_version FROM usuarios WHERE rol='admin' AND deleted_at IS NULL ORDER BY id_usuario FOR UPDATE");
        const actor = admins.find(row => Number(row.id_usuario) === Number(actorId));
        if (!actor || actor.nivel_admin !== 'global' || Number(actor.activo) !== 1 || Number(actor.auth_version) !== Number(actorVersion)) {
          throw new PermisoDenegado('Los permisos administrativos cambiaron. Inicia sesión de nuevo.');
        }
        const [rows] = await conn.execute('SELECT valor, revision FROM parametros_sistema WHERE clave=? FOR UPDATE', [clave]);
        if (!rows[0] || Number(rows[0].revision) !== revision) throw new Conflicto('El parámetro cambió. Recarga antes de guardar.');
        if (Number(rows[0].valor) !== valor) {
          await conn.execute('UPDATE parametros_sistema SET valor=?, revision=revision+1, updated_at=NOW(3) WHERE clave=?', [valor, clave]);
          await conn.execute('INSERT INTO admin_audit (actor_id, action, before_state, after_state) VALUES (?, ?, ?, ?)',
            [actorId, 'cambiar_parametro', JSON.stringify({ clave, valor: Number(rows[0].valor), revision }), JSON.stringify({ clave, valor, revision: revision + 1 })]);
        }
        await conn.commit();
        return { clave, valor, revision: revision + (Number(rows[0].valor) !== valor ? 1 : 0) };
      } catch (error) { await conn.rollback().catch(() => {}); throw error; }
      finally { conn.release(); }
    },
  };
}
