// Puente a SQL heredado, conservando sus contratos y una única fuente de consultas.
export function createCatalogoPorts({ categories, reports }) { return {
 categories: { findAll: (...args) => categories.findAll(...args),
findByCodigoIncludingInactive: (...args) => categories.findByCodigoIncludingInactive(...args),
create: (...args) => categories.create(...args),
updateByCodigo: (...args) => categories.updateByCodigo(...args),
updateActivoByCodigo: (...args) => categories.updateActivoByCodigo(...args),
findByCodigo: (...args) => categories.findByCodigo(...args),
getEstadisticasPorCategoria: (...args) => categories.getEstadisticasPorCategoria(...args),
getEstadisticasPorSeveridad: (...args) => categories.getEstadisticasPorSeveridad(...args) },
 reports: { findAll: (...args) => reports.findAll(...args) }
}; }
