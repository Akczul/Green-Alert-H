import {createHash} from 'node:crypto';
export const fingerprintReport=({body,files})=>createHash('sha256').update(JSON.stringify({body:Object.fromEntries(Object.entries(body||{}).sort(([a],[b])=>a.localeCompare(b))),files:files.map(file=>({type:file.mimetype,hash:createHash('sha256').update(file.buffer).digest('hex')}))})).digest('hex');
export function createMysqlReportOperations({pool}){
 return {
  async reserve(owner,key,hash){
   try{await pool.execute('INSERT INTO reporte_operaciones (id_usuario,operation_key,request_hash) VALUES (?,?,?)',[owner,key,hash]);return {created:true};}
   catch(error){if(error.code!=='ER_DUP_ENTRY')throw error;}
   const [rows]=await pool.execute('SELECT request_hash,estado,id_reporte FROM reporte_operaciones WHERE id_usuario=? AND operation_key=?',[owner,key]);
   const row=rows[0];if(!row)throw Error('No se pudo confirmar el identificador de envío.');
   return {created:false,hash:row.request_hash,state:row.estado,reportId:row.id_reporte};
  },
  async complete(owner,key,id){const [r]=await pool.execute("UPDATE reporte_operaciones SET estado='completed',id_reporte=? WHERE id_usuario=? AND operation_key=? AND estado='processing'",[id,owner,key]);if(r.affectedRows!==1)throw Error('No se pudo confirmar la operación de reporte.');},
  fail:(owner,key)=>pool.execute("UPDATE reporte_operaciones SET estado='failed' WHERE id_usuario=? AND operation_key=? AND estado='processing'",[owner,key]),
 };
}
