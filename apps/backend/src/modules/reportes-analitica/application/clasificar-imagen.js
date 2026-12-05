import {CATEGORY_HINTS,normalizeText,getCategoriaNombre,CATEGORIAS_VALIDAS,SEVERIDADES_VALIDAS,normalizarCategoria,clampScore,normalizarSeveridad,buildContenidoSugeridoFallback} from '../domain/clasificacion.js';
export function createClasificarImagen({vision}) {
const clasificarImagen = async (file = {}) => {
  const { originalname = '', mimetype = '' } = file;

  try {
    const parsed = await vision.consultar({
      file,
      systemPrompt:
        'Eres un asistente experto en problemas ambientales en Colombia. ' +
        'Clasifica la imagen y responde solo con JSON valido.',
      userText:
        'Clasifica la imagen en una categoria ambiental. Usa una de estas keys exactas: ' +
        [...CATEGORIAS_VALIDAS].join(', ') +
        '. Devuelve JSON con "categoria", "confianza" de 0 a 100, "subcategoria", ' +
        '"confianza_subcategoria", "severidad" como bajo, medio, alto o critico, ' +
        '"confianza_severidad" y "etiquetas" como arreglo de palabras clave.',
      maxTokens: 1200,
      temperature: 0.2,
    });

    if (parsed?.categoria) {
      const categoria = normalizarCategoria(parsed.categoria);
      const subcategoria = typeof parsed.subcategoria === 'string' && parsed.subcategoria.trim()
        ? parsed.subcategoria.trim()
        : null;
      const severidad = normalizarSeveridad(parsed.severidad);
      const etiquetas = Array.isArray(parsed.etiquetas)
        ? parsed.etiquetas.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim())
        : [];

      return {
        categoria,
        nombre: getCategoriaNombre(categoria),
        confianza: clampScore(parsed.confianza),
        subcategoria,
        confianza_subcategoria: subcategoria ? clampScore(parsed.confianza_subcategoria) : 0,
        severidad,
        confianza_severidad: severidad ? clampScore(parsed.confianza_severidad) : 0,
        etiquetas: [...new Set([categoria, ...(subcategoria ? [subcategoria] : []), ...etiquetas])].slice(0, 8),
      };
    }
  } catch {
    // El formulario debe seguir funcionando aunque el proveedor externo falle.
  }

  const text = normalizeText(`${originalname} ${mimetype}`);
  const match = CATEGORY_HINTS.find((hint) => (
    hint.keywords.some((keyword) => text.includes(keyword))
  )) || CATEGORY_HINTS[CATEGORY_HINTS.length - 1];
  const matchedKeywords = match.keywords.filter((keyword) => text.includes(keyword));
  const confidence = Math.min(0.95, 0.55 + (matchedKeywords.length * 0.12));
  const etiquetas = [
    match.categoria,
    ...(match.subcategoria ? [match.subcategoria] : []),
    ...matchedKeywords,
  ];

  return {
    categoria: match.categoria,
    nombre: getCategoriaNombre(match.categoria),
    confianza: Number(confidence.toFixed(2)),
    subcategoria: match.subcategoria,
    confianza_subcategoria: match.subcategoria ? Number(Math.max(0.45, confidence - 0.08).toFixed(2)) : 0,
    severidad: match.severidad,
    confianza_severidad: Number(Math.max(0.5, confidence - 0.1).toFixed(2)),
    etiquetas: [...new Set(etiquetas)].slice(0, 8),
  };
};
const sugerirContenidoDesdeImagen = async (file, categoria = null) => {
  const analysis = await clasificarImagen({
    ...file,
    originalname: `${categoria || ''} ${file?.originalname || ''}`.trim(),
  });

  try {
    const parsed = await vision.consultar({
      file,
      systemPrompt:
        'Eres un asistente que ayuda a redactar reportes ambientales claros, concretos y objetivos. ' +
        'Analiza la imagen y responde solo con JSON valido.',
      userText:
        'Genera un JSON con "titulo" y "descripcion" para un reporte ciudadano ambiental. ' +
        'El titulo debe tener maximo 10 palabras. La descripcion debe tener 2 a 4 oraciones, ' +
        'describir solo lo visible y no especular sobre causas o responsables.' +
        (categoria ? ` Categoria sugerida: "${categoria}".` : ''),
      maxTokens: 1500,
      temperature: 0.3,
    });

    if (typeof parsed?.titulo === 'string' && typeof parsed?.descripcion === 'string') {
      return {
        titulo: parsed.titulo.trim().slice(0, 150),
        descripcion: parsed.descripcion.trim().slice(0, 1000),
        categoria: analysis.categoria,
        subcategoria: analysis.subcategoria,
        confianza: analysis.confianza,
        etiquetas: analysis.etiquetas,
      };
    }
  } catch {
    // Si falla el proveedor de IA, mantenemos una respuesta util para el formulario.
  }

  return {
    ...buildContenidoSugeridoFallback(analysis),
    categoria: analysis.categoria,
    subcategoria: analysis.subcategoria,
    confianza: analysis.confianza,
    etiquetas: analysis.etiquetas,
  };
};
return {clasificarImagen,sugerirContenidoDesdeImagen};
}
