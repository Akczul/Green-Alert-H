import {FalloCaso} from '../../comun/domain/fallo.js';
export function rangoConsulta(query,now,hours=false) {
 const to=new Date(query.to??(hours?Math.ceil(now/3600000)*3600000:now));
 const from=new Date(query.from??to.getTime()-30*86400000);
 if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||from>=to||to-from>366*86400000||(hours&&(from.getTime()%3600000||to.getTime()%3600000)))
  throw new FalloCaso('validation','Rango inválido; máximo 366 días, indicadores en horas UTC completas.');
 return {from:from.toISOString(),to:to.toISOString()};
}
export function exigirDia(day) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day)))throw new FalloCaso('validation','Día UTC inválido.');
 return day;
}
