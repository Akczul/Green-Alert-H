import { exigirSuperadmin, alcanceListado } from '../domain/jerarquia.js';
import { PARAMETROS, validarParametro } from '../domain/parametros.js';

export function createParametros({ repositorio }) {
  return {
    async listar(actor) {
      exigirSuperadmin(actor);
      const filas = await repositorio.listar();
      return Object.entries(PARAMETROS).map(([clave, regla]) => ({ clave, ...regla,
        valor: filas.find(f => f.clave === clave)?.valor ?? regla.inicial,
        revision: filas.find(f => f.clave === clave)?.revision ?? 0 }));
    },
    async pagina(actor, seccion) {
      alcanceListado(actor);
      const clave = `${seccion}.pagina_por_defecto`, regla = PARAMETROS[clave];
      const filas = await repositorio.listar();
      return filas.find(f => f.clave === clave)?.valor ?? regla.inicial;
    },
    async cambiar(actor, clave, valor, revision) {
      exigirSuperadmin(actor);
      validarParametro(clave, valor, revision);
      return repositorio.cambiar({ actorId: actor.sub, actorVersion: actor.auth_version, clave, valor, revision });
    },
  };
}
