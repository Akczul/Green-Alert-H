// Operación local de operador explícitamente autorizada; no se expone mediante HTTP.
// El inicializador del primer superadmin conserva su protección cuando ya existen otros.
// Requiere acceso al servidor/DB, ID repetido como confirmación y motivo auditable.
import { pathToFileURL } from 'node:url';

export async function promoverSuperadminOperador({ pool, userId, confirmationId, reason, demoAdmin = false }) {
  if (typeof demoAdmin !== 'boolean') throw new Error('Modalidad de operador inválida.');
  if (!Number.isSafeInteger(userId) || userId < 1 || confirmationId !== userId) {
    throw new Error('Confirma exactamente el ID de la cuenta autorizada.');
  }
  if (typeof reason !== 'string' || reason.trim().length < 20 || reason.length > 500) {
    throw new Error('Se requiere un motivo explícito de entre 20 y 500 caracteres.');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute(
      'SELECT id_usuario,rol,nivel_admin,ambito_entidad,id_entidad,activo,google_id,email,password_hash FROM usuarios WHERE id_usuario=? AND deleted_at IS NULL FOR UPDATE', [userId]);
    const user = rows[0];
    if (!user || Number(user.activo) !== 1) throw new Error('Se requiere una cuenta activa autorizada.');
    if (demoAdmin) {
      if (user.email !== 'admin.demo@greenalert.test' || user.google_id || !/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(user.password_hash ?? '')) {
        throw new Error('El modo demostración solo acepta la cuenta local admin.demo revisada.');
      }
    } else if (!user.google_id) throw new Error('Se requiere la cuenta Google activa autorizada.');
    const level=demoAdmin ? 'ambito' : 'global';
    if (user.rol === 'admin' && user.nivel_admin === level) {
      await conn.rollback(); return { changed: false, alreadySuperadmin: true };
    }
    if (user.rol !== 'ciudadano') throw new Error('La promoción de operador solo acepta la cuenta Google ciudadana revisada.');
    await conn.execute("UPDATE usuarios SET rol='admin',nivel_admin=?,ambito_entidad=NULL,id_entidad=NULL,auth_version=auth_version+1,updated_at=NOW() WHERE id_usuario=?", [level,userId]);
    await conn.execute('UPDATE refresh_tokens SET revoked_at=NOW() WHERE id_usuario=? AND revoked_at IS NULL', [userId]);
    // NULL identifica al operador del servidor: no se suplanta a otro administrador como actor.
    await conn.execute(
      'INSERT INTO admin_audit (actor_id,action,target_id,before_state,after_state) VALUES (NULL,?,?,?,?)',
      [demoAdmin?'operador_asignar_admin_demo':'operador_promover_superadmin',userId,JSON.stringify({rol:user.rol,nivel_admin:user.nivel_admin,ambito_entidad:user.ambito_entidad,id_entidad:user.id_entidad}),JSON.stringify({rol:'admin',nivel_admin:level,ambito_entidad:null,motivo:reason.trim(),origen:'CLI local de operador'})]);
    await conn.commit();
    return { changed: true, role:'admin', level, previousSessionsRevoked:true, mfaRequired:true };
  } catch(error) {
    await conn.rollback().catch(()=>{});throw error;
  } finally { conn.release(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options=Object.fromEntries(process.argv.slice(2).map(arg=>{const at=arg.indexOf('=');return [arg.slice(0,at),arg.slice(at+1)];}));
  const { default:pool }=await import('../src/config/database.js');
  try {
    if(options['--admin-demo']!==undefined&&options['--admin-demo']!=='true')throw new Error('Modalidad inválida');
    const result=await promoverSuperadminOperador({pool,userId:Number(options['--usuario']),confirmationId:Number(options['--confirmar-id']),reason:options['--motivo'],demoAdmin:options['--admin-demo']==='true'});
    console.log(JSON.stringify(result));
  } catch { console.error('Promoción no completada. Revisar identidad, confirmación, estado y motivo; sin imprimir datos personales.');process.exitCode=1; }
  finally { await pool.end(); }
}
