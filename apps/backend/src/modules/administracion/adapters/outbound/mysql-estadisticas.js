// Estadísticas privadas filtradas por el mismo alcance que el listado de usuarios.
export function createMysqlEstadisticas({ pool }) {
  return { async leer(alcance) {
    const organizacion = alcance?.roles?.includes('entidad');
    const whereUsuarios = !alcance ? '' : organizacion ? " AND rol='entidad' AND id_entidad=?" : " AND rol IN ('ciudadano','moderador')";
    const params = organizacion ? [alcance.id_entidad] : [];
    const [[usuarios]] = await pool.execute(`SELECT COUNT(*) AS total,
      SUM(rol='ciudadano') AS ciudadanos, SUM(rol='moderador') AS moderadores,
      SUM(rol='admin') AS admins, SUM(rol='entidad') AS entidades,
      SUM(activo=1) AS activos, SUM(activo=0) AS inactivos,
      SUM(created_at >= DATE_FORMAT(CURRENT_DATE, '%Y-%m-01')) AS nuevos_este_mes
      FROM usuarios WHERE deleted_at IS NULL${whereUsuarios}`, params);
    const whereReportes = !alcance ? '' : organizacion
      ? ' AND EXISTS (SELECT 1 FROM reporte_entidades re WHERE re.id_reporte=r.id_reporte AND re.id_entidad=?)'
      : " AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id_usuario=r.id_usuario AND u.rol IN ('ciudadano','moderador'))";
    const [[reportes]] = await pool.execute(`SELECT COUNT(*) AS total_reportes,
      SUM(MONTH(r.created_at)=MONTH(NOW()) AND YEAR(r.created_at)=YEAR(NOW())) AS reportes_este_mes,
      SUM(estado='pendiente') AS pendientes, SUM(estado='en_proceso') AS en_proceso,
      SUM(estado='resuelto') AS resueltos, COUNT(DISTINCT NULLIF(municipio,'')) AS municipios_activos,
      SUM(estado='en_proceso') AS con_seguimiento
      FROM reportes r WHERE r.deleted_at IS NULL${whereReportes}`, params);
    const [[activos]] = await pool.execute(`SELECT COUNT(*) AS total_usuarios FROM usuarios WHERE activo=1 AND deleted_at IS NULL${whereUsuarios}`, params);
    const normalizar = value => Object.fromEntries(Object.entries(value).map(([k, v]) => [k, Number(v) || 0]));
    return { usuarios: normalizar(usuarios), reportes: normalizar({ ...reportes, ...activos }) };
  } };
}
