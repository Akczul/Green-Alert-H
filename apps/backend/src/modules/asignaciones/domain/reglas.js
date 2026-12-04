const normalize = (value) => (
  typeof value === 'string'
    ? value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
    : ''
);

const normalizeText = (value) => (
  typeof value === 'string'
    ? value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    : ''
);

const isHighSeverity = (reporte) => ['alto', 'critico'].includes(normalize(reporte?.nivel_severidad));

export const REGLAS_ASIGNACION_ENTIDADES = [
  {
    match: { subcategoria: ['incendio_activo'] },
    keywords: [
      'incendio activo',
      'incendio forestal activo',
      'llamas',
      'fuego activo',
      'humo por incendio',
      'explosion',
      'explosiones',
    ],
    principal: 'bomberos',
    apoyo: ['gestion_riesgo', 'corpoamazonia'],
    prioridad: 'critica',
  },
  {
    match: { subcategoria: ['quema_a_cielo_abierto', 'quema_de_bosques', 'rastrojos_quemados'] },
    keywords: ['quema activa', 'quema no controlada', 'quema fuera de control'],
    principal: 'bomberos',
    apoyo: ['corpoamazonia', 'secretaria_salud'],
    prioridad: 'alta',
  },
  {
    match: {
      subcategoria: [
        'derrame_de_combustible',
        'derrame_de_quimicos',
        'derrame_de_petroleo',
        'derrame_de_hidrocarburos',
      ],
    },
    keywords: [
      'derrame de combustible',
      'derrame combustible',
      'derrame de gasolina',
      'derrame de ACPM',
      'derrame de diesel',
      'derrame de petroleo',
      'derrame de petróleo',
      'derrame de hidrocarburos',
      'derrame de quimicos',
      'derrame de químicos',
      'combustible',
      'petroleo',
      'petróleo',
      'hidrocarburos',
      'quimicos',
      'químicos',
      'liquido inflamable',
      'líquido inflamable',
      'sustancia peligrosa',
      'material peligroso',
      'emergencia quimica',
      'emergencia química',
    ],
    principal: 'bomberos',
    apoyo: ['corpoamazonia'],
    prioridad: 'critica',
  },
  {
    match: {},
    keywords: [
      'accidente vehicular con derrame',
      'tractomula accidentada con derrame',
      'camion accidentado con derrame',
      'camión accidentado con derrame',
      'volcamiento con derrame',
    ],
    principal: 'bomberos',
    apoyo: ['corpoamazonia', 'gestion_riesgo'],
    prioridad: 'critica',
  },
  {
    match: {},
    keywords: [
      'rescate',
      'personas atrapadas',
      'persona atrapada',
      'lesionados',
      'persona lesionada',
      'riesgo directo a personas',
      'personas en riesgo',
    ],
    principal: 'bomberos',
    apoyo: ['gestion_riesgo'],
    prioridad: 'critica',
  },
  {
    match: { categoria: ['deforestacion'], subcategoria: ['tala_ilegal'] },
    keywords: ['tala', 'arbol', 'deforestacion'],
    principal: 'corpoamazonia',
    apoyo: (reporte) => (isHighSeverity(reporte) ? ['gestion_riesgo'] : []),
    prioridad: 'alta',
  },
  {
    match: { categoria: ['residuos'], subcategoria: ['basura_en_via_publica', 'escombros', 'vertedero_ilegal'] },
    keywords: ['basura', 'escombros', 'puntos criticos de residuos', 'recoleccion de residuos'],
    principal: 'alcaldia_servicios_publicos',
    apoyo: ['secretaria_salud'],
    prioridad: 'media',
  },
  {
    match: { subcategoria: ['residuos_peligrosos', 'residuos_hospitalarios'] },
    keywords: ['hospitalario', 'residuos peligrosos', 'residuo peligroso'],
    principal: 'secretaria_salud',
    apoyo: ['corpoamazonia', 'alcaldia_servicios_publicos'],
    prioridad: 'alta',
  },
  {
    match: {
      categoria: ['avalanchas_fluviotorrenciales'],
      subcategoria: ['deslizamiento_de_tierra', 'derrumbe_de_talud', 'creciente_subita'],
    },
    keywords: ['deslizamiento', 'derrumbe', 'avalancha', 'creciente', 'inundacion'],
    principal: 'gestion_riesgo',
    apoyo: ['bomberos', 'alcaldia_servicios_publicos'],
    prioridad: 'critica',
  },
  {
    match: { subcategoria: ['represamiento_de_rio'] },
    keywords: ['represamiento', 'represamiento rio'],
    principal: 'gestion_riesgo',
    apoyo: ['corpoamazonia', 'bomberos'],
    prioridad: 'critica',
  },
  {
    match: { subcategoria: ['vertimiento_industrial'] },
    keywords: ['vertimiento', 'vertidos ilegales'],
    principal: 'corpoamazonia',
    apoyo: (reporte) => (isHighSeverity(reporte) ? ['gestion_riesgo'] : []),
    prioridad: 'alta',
  },
  {
    match: { subcategoria: ['aguas_residuales'] },
    keywords: ['aguas negras', 'alcantarilla', 'aguas residuales'],
    principal: 'alcaldia_servicios_publicos',
    apoyo: ['secretaria_salud', 'corpoamazonia'],
    prioridad: 'media',
  },
  {
    match: { subcategoria: ['olores_ofensivos'] },
    keywords: ['mal olor', 'olores', 'olores ofensivos'],
    principal: 'secretaria_salud',
    apoyo: ['corpoamazonia'],
    prioridad: 'media',
  },
  {
    match: {},
    keywords: [
      'agua contaminada para consumo humano',
      'agua de consumo contaminada',
      'agua potable contaminada',
      'riesgo sanitario',
      'salud publica',
      'salud pública',
      'brote',
      'condiciones insalubres',
    ],
    principal: 'secretaria_salud',
    apoyo: ['alcaldia_servicios_publicos'],
    prioridad: 'alta',
  },
  {
    match: { subcategoria: ['contaminacion_por_mineria'] },
    keywords: ['mineria', 'mineria ilegal'],
    principal: 'corpoamazonia',
    apoyo: (reporte) => (isHighSeverity(reporte) ? ['gestion_riesgo'] : []),
    prioridad: 'alta',
  },
  {
    match: { categoria: ['agua', 'aire', 'suelo'] },
    keywords: [
      'contaminacion ambiental',
      'contaminación ambiental',
      'fauna',
      'flora',
      'ecosistema',
      'vertimiento ambiental',
      'vertimientos ambientales',
      'daño ambiental',
      'dano ambiental',
    ],
    principal: 'corpoamazonia',
    apoyo: [],
    prioridad: 'media',
  },
];

const matchesRule = (rule, reporte) => {
  const categoria = normalize(reporte?.tipo_contaminacion ?? reporte?.categoria);
  const subcategoria = normalize(reporte?.subcategoria);
  const text = normalizeText([
    reporte?.titulo,
    reporte?.descripcion,
    reporte?.subcategoria,
  ].filter(Boolean).join(' '));

  const categoriaMatch = rule.match?.categoria?.includes(categoria);
  const subcategoriaMatch = subcategoria && rule.match?.subcategoria?.includes(subcategoria);
  const keywordMatch = rule.keywords?.some((keyword) => text.includes(normalizeText(keyword)));

  return Boolean(categoriaMatch || subcategoriaMatch || keywordMatch);
};

export const resolverAsignacionesEntidades = (reporte) => {
  const rule = REGLAS_ASIGNACION_ENTIDADES.find((item) => matchesRule(item, reporte));
  if (!rule) return [];

  const apoyo = typeof rule.apoyo === 'function' ? rule.apoyo(reporte) : rule.apoyo;
  const codigos = [rule.principal, ...apoyo].filter(Boolean);

  return [...new Set(codigos)].map((codigo, index) => ({
    codigo,
    tipo_asignacion: index === 0 ? 'principal' : 'apoyo',
    prioridad: rule.prioridad,
  }));
};

