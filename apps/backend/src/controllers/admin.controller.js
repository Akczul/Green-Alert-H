// Puente HTTP conservado; el caso de uso y el SQL viven en administración.
import { adminHttp } from '../bootstrap/administracion.js';
export const statsUsuarios = adminHttp.estadisticas;
