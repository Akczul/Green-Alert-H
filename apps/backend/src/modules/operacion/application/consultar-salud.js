import {resultadoSalud} from '../domain/salud.js';
export function createConsultarSalud({database,clock}) {
 return async ()=>{
  try {await database.ping();return resultadoSalud(true,clock.iso());}
  catch {return resultadoSalud(false,clock.iso());}
 };
}
