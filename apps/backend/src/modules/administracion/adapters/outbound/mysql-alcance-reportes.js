export function createMysqlAlcanceReportes({ pool, entidades }) {
  return {
    async contexto(id, entidadId) {
      const [rows] = await pool.execute(`SELECT u.rol AS rol_propietario,
        EXISTS (SELECT 1 FROM reporte_entidades re WHERE re.id_reporte=r.id_reporte AND re.id_entidad=?) AS asignado
        FROM reportes r JOIN usuarios u ON u.id_usuario=r.id_usuario
        WHERE r.id_reporte=? AND r.deleted_at IS NULL LIMIT 1`, [entidadId ?? 0, id]);
      return rows[0] ? { ...rows[0], asignado: Number(rows[0].asignado) === 1 } : null;
    },
    entidadDestino: input => entidades.findActiveAllowedByIdOrCodigo({ id_entidad: input.id_entidad ? Number(input.id_entidad) : null, codigo: input.codigo_entidad }),
  };
}
