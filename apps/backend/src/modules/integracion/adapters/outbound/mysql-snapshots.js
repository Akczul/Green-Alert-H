export function createSnapshots({ pool }) {
  return {
    async weekly(now) {
      const end = new Date(now); end.setUTCHours(0, 0, 0, 0);
      end.setUTCDate(end.getUTCDate() - (end.getUTCDay() + 6) % 7);
      const start = new Date(end.getTime() - 104 * 7 * 86400000);
      const [rows] = await pool.execute(`SELECT
        DATE_FORMAT(DATE_SUB(created_at, INTERVAL WEEKDAY(created_at) DAY), '%Y-%m-%d') AS week,
        CONCAT(FORMAT(FLOOR(latitud / 0.05) * 0.05, 4, 'en_US'), ':',
               FORMAT(FLOOR(longitud / 0.05) * 0.05, 4, 'en_US')) AS zone_id, COUNT(*) AS count
        FROM reportes WHERE deleted_at IS NULL AND estado IN ('en_proceso','resuelto')
        AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180
        AND created_at >= ? AND created_at < ? GROUP BY week, zone_id ORDER BY week, zone_id LIMIT 20001`,
        [start, end].map(value => value.toISOString().slice(0, 19).replace('T', ' ')));
      if (rows.length > 20000) throw Object.assign(new Error('Demasiadas zonas; acote el conjunto antes de entrenar.'), { statusCode: 413 });
      const first = rows[0] && new Date(`${rows[0].week}T00:00:00Z`);
      const weeks = first ? Math.round((end - first) / (7 * 86400000)) : 0;
      if (weeks < 20) throw Object.assign(new Error('MySQL no contiene al menos 20 semanas de historial. Use la demostración sintética, identificada como tal.'), { statusCode: 422 });
      const split = weeks - Math.max(4, Math.ceil((weeks - 4) * .2));
      const cutoff = new Date(first.getTime() + split * 7 * 86400000).toISOString().slice(0, 10);
      // Selección de zonas exclusivamente en el pasado del holdout; sin mirar objetivos futuros.
      const totals = new Map();
      for (const row of rows) if (row.week < cutoff) totals.set(row.zone_id, (totals.get(row.zone_id) ?? 0) + Number(row.count));
      const zones = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 100).map(([id]) => id).sort();
      if (!zones.length) throw Object.assign(new Error('No hay observaciones anteriores a la evaluación.'), { statusCode: 422 });
      const counts = new Map(rows.map(row => [`${row.zone_id}/${row.week}`, Number(row.count)]));
      return zones.map(zone_id => ({ zone_id, points: Array.from({ length: weeks }, (_, i) => {
        const week = new Date(first.getTime() + i * 7 * 86400000).toISOString().slice(0, 10);
        return { week, count: counts.get(`${zone_id}/${week}`) ?? 0 };
      }) }));
    },
    async risk(from, to) {
      const [rows] = await pool.execute(`SELECT uuid AS report_uuid, tipo_contaminacion, subcategoria,
        nivel_severidad, latitud, longitud, municipio, departamento, created_at FROM reportes
        WHERE deleted_at IS NULL AND estado IN ('en_proceso','resuelto')
        AND latitud IS NOT NULL AND longitud IS NOT NULL AND created_at >= ? AND created_at <= ?
        ORDER BY id_reporte LIMIT 20001`, [from, to]);
      return rows.map(row => ({ ...row, latitud: Number(row.latitud), longitud: Number(row.longitud),
        created_at: new Date(row.created_at).toISOString() }));
    },
    async authorizedReport(user, id) {
      const clauses = ['r.id_reporte = ?', 'r.deleted_at IS NULL'];
      const values = [id];
      if (user.rol === 'entidad') {
        clauses.push('EXISTS (SELECT 1 FROM reporte_entidades re WHERE re.id_reporte=r.id_reporte AND re.id_entidad=?)');
        values.push(user.id_entidad ?? 0);
      } else if (!['admin', 'moderador'].includes(user.rol)) {
        clauses.push('r.id_usuario = ?'); values.push(user.sub);
      }
      const [rows] = await pool.execute(`SELECT r.uuid FROM reportes r WHERE ${clauses.join(' AND ')} LIMIT 1`, values);
      return rows[0] ?? null;
    },
  };
}
