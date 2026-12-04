import { FalloCaso } from '../../comun/domain/fallo.js';
import { normalizeCodigo, parseActivo, validateCodigo, buildCategoryPayload } from '../domain/categorias.js';

// Puertos: categories (catálogo persistido) y reports (lectura filtrada).
export function createCatalogo({ categories, reports }) {
return {
async obtenerTodasLasCategorias(input = {}) {
    const categorias = await categories.findAll(true);
    
    if (!categorias || categorias.length === 0) {
      return { data: { categorias: [] }, message: 'No hay categorías disponibles.' };
    }

    return { data: { 
        categorias,
        total: categorias.length 
      }, message: 'Categorías obtenidas correctamente.' };
  
},
async crearCategoria(input = {}) {
    const codigo = normalizeCodigo(input.fields?.codigo);
    const codigoError = validateCodigo(codigo);

    if (codigoError) {
      throw new FalloCaso('validation', codigoError);
    }

    const { payload, error } = buildCategoryPayload({
      requireAll: true,
      body: input.fields,
    });

    if (error) {
      throw new FalloCaso('validation', error);
    }

    const existing = await categories.findByCodigoIncludingInactive(codigo);
    if (existing) {
      throw new FalloCaso('conflict', 'Ya existe una categoria con ese codigo.');
    }

    const activo = Object.prototype.hasOwnProperty.call(input.fields ?? {}, 'activo')
      ? parseActivo(input.fields.activo)
      : true;

    if (activo === null) {
      throw new FalloCaso('validation', 'El campo activo debe ser booleano.');
    }

    await categories.create({
      codigo,
      ...payload,
      activo,
    });

    const categoria = await categories.findByCodigoIncludingInactive(codigo);

    return { data: { categoria }, message: 'Categoria creada correctamente.' };
  
},
async actualizarCategoria(input = {}) {
    const codigo = normalizeCodigo(input.codigo);
    const codigoError = validateCodigo(codigo);

    if (codigoError) {
      throw new FalloCaso('validation', codigoError);
    }

    const existing = await categories.findByCodigoIncludingInactive(codigo);
    if (!existing) {
      throw new FalloCaso('missing', 'Categoria no encontrada.');
    }

    const { payload, error } = buildCategoryPayload({ body: input.fields });
    if (error) {
      throw new FalloCaso('validation', error);
    }

    if (Object.keys(payload).length === 0) {
      throw new FalloCaso('validation', 'No se enviaron campos validos para actualizar.');
    }

    await categories.updateByCodigo(codigo, payload);
    const categoria = await categories.findByCodigoIncludingInactive(codigo);

    return { data: { categoria }, message: 'Categoria actualizada correctamente.' };
  
},
async cambiarEstadoCategoria(input = {}) {
    const codigo = normalizeCodigo(input.codigo);
    const codigoError = validateCodigo(codigo);

    if (codigoError) {
      throw new FalloCaso('validation', codigoError);
    }

    const activo = parseActivo(input.fields?.activo);
    if (activo === null) {
      throw new FalloCaso('validation', 'El campo activo debe ser booleano.');
    }

    const existing = await categories.findByCodigoIncludingInactive(codigo);
    if (!existing) {
      throw new FalloCaso('missing', 'Categoria no encontrada.');
    }

    await categories.updateActivoByCodigo(codigo, activo);
    const categoria = await categories.findByCodigoIncludingInactive(codigo);

    return { data: { categoria }, message: 'Estado de categoria actualizado correctamente.' };
  
},
async obtenerCategoriaPorCodigo(input = {}) {
    const { codigo } = input;

    if (!codigo || !codigo.trim()) {
      throw new FalloCaso('validation', 'El código de categoría es requerido.');
    }

    const categoria = await categories.findByCodigo(codigo.toLowerCase());

    if (!categoria) {
      throw new FalloCaso('missing', 'Categoría no encontrada.');
    }

    return { data: { categoria }, message: 'Categoría obtenida correctamente.' };
  
},
async obtenerReportesPorCategoria(input = {}) {
    const { codigo } = input;
    const { estado, nivel_severidad, municipio, limit = 20, offset = 0 } = input.filters;

    if (!codigo || !codigo.trim()) {
      throw new FalloCaso('validation', 'El código de categoría es requerido.');
    }

    // Verificar que la categoría exista
    const categoria = await categories.findByCodigo(codigo.toLowerCase());
    if (!categoria) {
      throw new FalloCaso('missing', 'Categoría no encontrada.');
    }

    // Obtener reportes de esta categoría con filtros opcionales
    const reportes = await reports.findAll({
      tipo_contaminacion: codigo.toLowerCase(),
      estado: estado ? estado.toLowerCase() : undefined,
      nivel_severidad: nivel_severidad ? nivel_severidad.toLowerCase() : undefined,
      municipio: municipio ? municipio.toLowerCase() : undefined,
      limit: Math.max(1, Math.min(100, parseInt(limit, 10) || 20)),
      offset: Math.max(0, parseInt(offset, 10) || 0),
    });

    return { data: { 
        categoria,
        reportes,
        total: reportes.length,
        paginacion: {
          limit: parseInt(limit, 10),
          offset: parseInt(offset, 10)
        }
      }, message: `${reportes.length} reportes encontrados para la categoría "${categoria.nombre}".` };
  
},
async obtenerEstadisticasCategorias(input = {}) {
    const estadisticas = await categories.getEstadisticasPorCategoria();

    if (!estadisticas || estadisticas.length === 0) {
      return { data: { estadisticas: [] }, message: 'No hay reportes disponibles.' };
    }

    // Calcular totales
    const totales = {
      total_reportes: 0,
      pendientes: 0,
      en_proceso: 0,
      resueltos: 0,
      criticos: 0
    };

    estadisticas.forEach(cat => {
      totales.total_reportes += cat.total_reportes || 0;
      totales.pendientes += cat.pendientes || 0;
      totales.en_proceso += cat.en_proceso || 0;
      totales.resueltos += cat.resueltos || 0;
      totales.criticos += cat.criticos || 0;
    });

    return { data: { 
        estadisticas,
        totales,
        cantidad_categorias: estadisticas.length
      }, message: 'Estadísticas de categorías obtenidas correctamente.' };
  
},
async obtenerEstadisticasSeveridad(input = {}) {
    // Obtener todas las categorías
    const estadisticas = await categories.getEstadisticasPorSeveridad();

    const estadisticasPorSeveridad = {};

    // Para cada categoría, contar por severidad
    for (const categoria of estadisticas) {
      estadisticasPorSeveridad[categoria.codigo] = {
        nombre_categoria: categoria.nombre,
        icono: categoria.icono,
        color: categoria.color_hex,
        por_severidad: {
          bajo: Number(categoria.bajo) || 0,
          medio: Number(categoria.medio) || 0,
          alto: Number(categoria.alto) || 0,
          critico: Number(categoria.critico) || 0
        }
      };
    }

    return { data: { estadisticasPorSeveridad }, message: 'Estadísticas por severidad obtenidas correctamente.' };
  
},
};
}
