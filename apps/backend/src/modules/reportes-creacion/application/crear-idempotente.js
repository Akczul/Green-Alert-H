import {ConflictoCreacion} from '../domain/validaciones.js';
// La clave primaria del puerto garantiza exclusión entre procesos. No se reintenta una operación incierta.
export function createCrearIdempotente({create,operations,reports}) {
 return async input=>{
  if(!input.operationKey)return create(input);
  const owner=input.user.sub,key=input.operationKey,hash=input.requestHash;
  const claim=await operations.reserve(owner,key,hash);
  if(!claim.created){
   if(claim.hash!==hash)throw new ConflictoCreacion('Este identificador ya se usó con otros datos. Consulta Mis reportes antes de descartar el borrador.');
   if(claim.state==='completed'){
    const reporte=await reports.find(claim.reportId);
    if(reporte && Number(reporte.id_usuario)===Number(owner))return {reporte};
   }
   throw new ConflictoCreacion('El envío anterior está procesándose o quedó sin confirmación. Consulta Mis reportes; no se creará otro reporte con este identificador.');
  }
  try{const result=await create(input);await operations.complete(owner,key,result.reporte.id_reporte);return result;}
  catch(error){await operations.fail(owner,key).catch(()=>{});throw error;}
 };
}
