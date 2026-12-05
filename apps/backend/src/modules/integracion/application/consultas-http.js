import {FalloCaso} from '../../comun/domain/fallo.js';
import {rangoConsulta,exigirDia} from '../domain/intervalos.js';
import {esSuperadmin} from '../../administracion/domain/jerarquia.js';

// Validaciones antes del acceso a los puertos; los motores y sus algoritmos no se modifican.
export function createConsultasIntegracion({operaciones,actores,maintenance,clock}) {
 const global=async actor=>{
  const state=actor?.sub?await actores.findState(actor.sub):null;
  if(!state||Number(state.activo)!==1||!esSuperadmin(state))throw new FalloCaso('forbidden','Acción reservada al superadministrador.');
 };
 return {
  async historial({actor,id,query}){
   if(!/^[1-9]\d{0,14}$/.test(id))throw new FalloCaso('validation','ID inválido.');
   return operaciones.history(actor,id,{...rangoConsulta(query,clock.now()),limit:100});
  },
  indicadores:({actor,query})=>operaciones.indicators(actor,rangoConsulta(query,clock.now(),true)),
  async metricas(actor){await global(actor);return maintenance.metricas();},
  async reenviar(actor){await global(actor);return maintenance.reenviar();},
  async reconciliar({actor,day}){await global(actor);return maintenance.reconciliar(exigirDia(day));},
 };
}
