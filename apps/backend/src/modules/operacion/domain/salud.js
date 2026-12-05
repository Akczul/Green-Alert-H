export const resultadoSalud=(connected,timestamp)=>({
 status:connected?'ok':'error',
 message:connected?'servidor funcionando correctamente':'base de datos no responde',
 database:connected?'conectada':'desconectada',timestamp,
});
