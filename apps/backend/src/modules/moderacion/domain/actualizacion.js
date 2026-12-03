import { ESTADO_INICIAL_REPORTE, NIVELES_SEVERIDAD_PERMITIDOS, normalizeEnumValue, buildAllowedValuesMessage } from '../../reportes-creacion/domain/validaciones.js';
import { normalizeReporteEstado, ESTADOS_REPORTE_LABELS, ESTADOS_REPORTE_PERMITIDOS } from '../../reportes-lectura/domain/reportes.js';
export class ModeracionError extends Error { constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; } }
const TRANSICIONES_ESTADO_REPORTE = {
  pendiente: ['en_proceso', 'rechazado'],
  en_proceso: ['resuelto', 'rechazado'],
  resuelto: [],
  rechazado: [],
};
const canTransitionReporteEstado = (estadoActual, estadoNuevo) => {
  if (estadoActual === estadoNuevo) return true;
  return (TRANSICIONES_ESTADO_REPORTE[estadoActual] ?? []).includes(estadoNuevo);
};


// Reglas puras de propiedad, campos editables y transiciones. No conoce HTTP ni persistencia.
export function decidirActualizacion({ reporte, user, input, isEntidadAsignada }) {
 const { rol, sub } = user;
 const isOwner = reporte.id_usuario === sub;
 const isMod = rol === 'moderador' || rol === 'admin';
    if (!isOwner && !isMod && !isEntidadAsignada) {
      throw new ModeracionError('No tienes permiso para editar este reporte.', 403);
    }

    // Owners solo pueden editar reportes en estado inicial.
    if (isOwner && !isMod && reporte.estado !== ESTADO_INICIAL_REPORTE) {
      throw new ModeracionError('No puedes editar un reporte que ya esta en proceso, resuelto o rechazado.',
        403
      );
    }

    const body = { ...(input ?? {}) };
    if (!Object.prototype.hasOwnProperty.call(body, 'comentario_moderacion')) {
      if (Object.prototype.hasOwnProperty.call(body, 'observacion')) {
        body.comentario_moderacion = body.observacion;
      } else if (Object.prototype.hasOwnProperty.call(body, 'motivo')) {
        body.comentario_moderacion = body.motivo;
      } else if (Object.prototype.hasOwnProperty.call(body, 'comentario')) {
        body.comentario_moderacion = body.comentario;
      }
    }

    // Owners edit content only; moderators/admins and assigned entities can update estado.
    const allowed = isOwner && !isMod
      ? ['titulo', 'descripcion', 'direccion', 'municipio', 'departamento']
      : isEntidadAsignada && !isMod
        ? ['estado', 'comentario_moderacion']
        : ['estado', 'nivel_severidad', 'titulo', 'descripcion', 'direccion', 'municipio', 'departamento', 'comentario_moderacion'];

    const campos = {};
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        campos[key] = body[key];
      }
    }

    if (Object.keys(campos).length === 0) {
      throw new ModeracionError('No se enviaron campos válidos para actualizar.', 400);
    }

    for (const [campo, valor] of Object.entries(campos)) {
      if (valor !== null && typeof valor !== 'string') throw new ModeracionError(`El campo ${campo} debe ser texto.`);
    }

    if (Object.prototype.hasOwnProperty.call(campos, 'estado')) {
      const estado = normalizeReporteEstado(campos.estado);

      if (!ESTADOS_REPORTE_PERMITIDOS.includes(estado)) {
        throw new ModeracionError(buildAllowedValuesMessage('El estado', ESTADOS_REPORTE_LABELS),
          400
        );
      }

      campos.estado = estado;

      const estadoActual = normalizeReporteEstado(reporte.estado);
      if (!canTransitionReporteEstado(estadoActual, campos.estado)) {
        throw new ModeracionError(`Transicion de estado no permitida: ${estadoActual} -> ${campos.estado}.`,
          400
        );
      }
    }

    if (Object.prototype.hasOwnProperty.call(campos, 'nivel_severidad')) {
      const nivelSeveridad = normalizeEnumValue(campos.nivel_severidad);

      if (!NIVELES_SEVERIDAD_PERMITIDOS.includes(nivelSeveridad)) {
        throw new ModeracionError(buildAllowedValuesMessage('El nivel de severidad', NIVELES_SEVERIDAD_PERMITIDOS),
          400
        );
      }

      campos.nivel_severidad = nivelSeveridad;
    }

    // La estructura actual permite guardar observacion en comentario_moderacion.
    if ((isMod || isEntidadAsignada) && ['resuelto', 'rechazado'].includes(campos.estado)) {
      const comentario = campos.comentario_moderacion?.trim();
      if (!comentario) {
        throw new ModeracionError('El comentario es obligatorio al resolver o rechazar un reporte.',
          400
        );
      }
      campos.comentario_moderacion = comentario;
    }

 return campos;
}
