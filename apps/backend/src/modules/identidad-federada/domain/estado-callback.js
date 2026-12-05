export function mensajeEstadoCallback(reason) {
 if(reason==='missing')return 'State OAuth requerido.';
 if(reason==='expired')return 'State OAuth expirado.';
 return 'State OAuth invalido.';
}
