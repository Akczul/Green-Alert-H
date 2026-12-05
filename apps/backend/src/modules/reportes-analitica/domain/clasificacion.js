import {CATEGORIAS_FALLBACK} from '../../catalogo/domain/catalogo-base.js';
const CATEGORY_HINTS = [
  {
    categoria: 'agua',
    subcategoria: 'vertimiento',
    severidad: 'alto',
    keywords: ['agua', 'rio', 'quebrada', 'inundacion', 'vertimiento', 'alcantarilla'],
  },
  {
    categoria: 'aire',
    subcategoria: 'humo',
    severidad: 'medio',
    keywords: ['aire', 'humo', 'quema', 'gases', 'polvo'],
  },
  {
    categoria: 'residuos',
    subcategoria: 'basuras',
    severidad: 'medio',
    keywords: ['basura', 'residuo', 'escombro', 'desecho', 'lixiviado'],
  },
  {
    categoria: 'deforestacion',
    subcategoria: 'tala',
    severidad: 'alto',
    keywords: ['arbol', 'bosque', 'tala', 'deforestacion', 'vegetacion'],
  },
  {
    categoria: 'otro',
    subcategoria: null,
    severidad: 'medio',
    keywords: [],
  },
];
const normalizeText = (value) => (
  typeof value === 'string'
    ? value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    : ''
);
const getCategoriaNombre = (codigo) => (
  CATEGORIAS_FALLBACK.find((categoria) => categoria.codigo === codigo)?.nombre || 'Otro'
);
const CATEGORIAS_VALIDAS = new Set(CATEGORIAS_FALLBACK.map((categoria) => categoria.codigo));
const SEVERIDADES_VALIDAS = new Set(['bajo', 'medio', 'alto', 'critico']);
const normalizarCategoria = (value) => {
  const key = normalizeText(value).replace(/\s+/g, '_');
  return CATEGORIAS_VALIDAS.has(key) ? key : 'otro';
};
const clampScore = (value) => {
  const score = Number(value);
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
};
const normalizarSeveridad = (value) => {
  const severity = normalizeText(value);
  return SEVERIDADES_VALIDAS.has(severity) ? severity : null;
};
const buildContenidoSugeridoFallback = ({ categoria = 'otro', nombre = 'Otro', subcategoria = null }) => {
  const label = nombre || categoria || 'incidencia ambiental';
  const detail = subcategoria ? ` asociada a ${subcategoria}` : '';

  return {
    titulo: `${label}${detail} reportada en la zona`.slice(0, 80),
    descripcion:
      `Se reporta una posible situacion de ${label.toLowerCase()}${detail} en el sector indicado. ` +
      'La evidencia adjunta muestra condiciones que requieren revision por parte de la comunidad o las autoridades competentes. ' +
      'Se solicita verificar el sitio, evaluar el nivel de afectacion y tomar las medidas necesarias.',
  };
};
export {CATEGORY_HINTS,normalizeText,getCategoriaNombre,CATEGORIAS_VALIDAS,SEVERIDADES_VALIDAS,normalizarCategoria,clampScore,normalizarSeveridad,buildContenidoSugeridoFallback};
