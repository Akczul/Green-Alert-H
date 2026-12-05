import { SolicitudInvalida } from './jerarquia.js';

// Lista cerrada: nunca almacena secretos ni permite desactivar MFA o controles de acceso.
export const PARAMETROS = Object.freeze({
  'usuarios.pagina_por_defecto': Object.freeze({ inicial: 20, min: 10, max: 100 }),
  'auditoria.pagina_por_defecto': Object.freeze({ inicial: 50, min: 10, max: 100 }),
});
export function validarParametro(clave, valor, revision) {
  const regla = typeof clave === 'string' && Object.hasOwn(PARAMETROS, clave) ? PARAMETROS[clave] : null;
  if (!regla || !Number.isInteger(valor) || valor < regla.min || valor > regla.max || !Number.isSafeInteger(revision) || revision < 0) {
    throw new SolicitudInvalida('Parámetro, valor o revisión inválidos.');
  }
  return { clave, valor, revision };
}
