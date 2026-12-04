const CODIGO_REGEX = /^[a-z0-9_]+$/;
const COLOR_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

const normalizeCodigo = (codigo) => (
  typeof codigo === 'string' ? codigo.trim().toLowerCase() : ''
);

const normalizeOptionalText = (value) => (
  typeof value === 'string' ? (value.trim() || null) : null
);

const parseActivo = (value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1 ? true : value === 0 ? false : null;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return null;
};

const parseNivelPrioridad = (value) => {
  if (value === undefined || value === null || value === '') return null;

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
};

const validateCodigo = (codigo) => {
  if (!codigo) return 'El codigo de categoria es requerido.';
  if (!CODIGO_REGEX.test(codigo)) {
    return 'El codigo solo puede contener letras minusculas, numeros y guion bajo.';
  }
  return null;
};

const buildCategoryPayload = ({ requireAll = false, body = {} } = {}) => {
  const payload = {};

  if (Object.prototype.hasOwnProperty.call(body, 'nombre') || requireAll) {
    const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
    if (!nombre || nombre.length < 3) {
      return { error: 'El nombre debe tener al menos 3 caracteres.' };
    }
    payload.nombre = nombre;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'descripcion')) {
    payload.descripcion = normalizeOptionalText(body.descripcion);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'icono')) {
    payload.icono = normalizeOptionalText(body.icono);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'color_hex')) {
    const colorHex = normalizeOptionalText(body.color_hex);
    if (colorHex && !COLOR_HEX_REGEX.test(colorHex)) {
      return { error: 'El color_hex debe tener formato hexadecimal, por ejemplo #16a34a.' };
    }
    payload.color_hex = colorHex;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'nivel_prioridad_default')) {
    const nivel = parseNivelPrioridad(body.nivel_prioridad_default);
    if (nivel === undefined) {
      return { error: 'El nivel_prioridad_default debe ser un entero positivo o cero.' };
    }
    payload.nivel_prioridad_default = nivel;
  }

  return { payload };
};


export { normalizeCodigo, parseActivo, validateCodigo, buildCategoryPayload };
