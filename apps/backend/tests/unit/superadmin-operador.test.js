import test from 'node:test';
import assert from 'node:assert/strict';
import { promoverSuperadminOperador } from '../../scripts/promover-superadmin-operador.mjs';

function fixture({ user={id_usuario:7,rol:'ciudadano',nivel_admin:null,activo:1,google_id:'google'},auditFails=false }={}) {
  const calls=[];
  const conn={beginTransaction:async()=>calls.push('begin'),commit:async()=>calls.push('commit'),rollback:async()=>calls.push('rollback'),release:()=>calls.push('release'),execute:async(sql,values)=>{
    calls.push({sql,values});
    if(sql.startsWith('SELECT'))return [[user].filter(Boolean)];
    if(auditFails&&sql.startsWith('INSERT'))throw new Error('Auditoría no disponible');
    return [{affectedRows:1}];
  }};
  return {calls,pool:{getConnection:async()=>conn}};
}
const args=f=>({pool:f.pool,userId:7,confirmationId:7,reason:'Solicitud explícita del propietario para sustentación local'});
test('operador debe confirmar el ID exacto y explicar el motivo antes de acceder a DB',async()=>{
  const f=fixture();await assert.rejects(promoverSuperadminOperador({...args(f),confirmationId:8}));
  await assert.rejects(promoverSuperadminOperador({...args(f),reason:''}));assert.equal(f.calls.length,0);
});
test('promoción local conserva perfil, revoca sesiones y registra operador sin suplantar otro admin',async()=>{
  const f=fixture();assert.equal((await promoverSuperadminOperador(args(f))).changed,true);
  const updates=f.calls.filter(x=>x.sql?.startsWith('UPDATE'));
  assert.equal(updates.length,2);assert.ok(updates.every(x=>x.values.at(-1)===7));
  assert.ok(!updates[0].sql.includes('email'));assert.ok(!updates[0].sql.includes('password_hash'));
  const audit=f.calls.find(x=>x.sql?.startsWith('INSERT'));assert.match(audit.sql,/VALUES \(NULL,/);assert.equal(audit.values[0],'operador_promover_superadmin');
  assert.ok(f.calls.includes('commit'));assert.equal(f.calls.at(-1),'release');
});
test('fallo de auditoría revierte la promoción y la revocación en la misma transacción',async()=>{
  const f=fixture({auditFails:true});await assert.rejects(promoverSuperadminOperador(args(f)));assert.ok(f.calls.includes('rollback'));assert.ok(!f.calls.includes('commit'));
});
for(const user of [null,{activo:0,google_id:'g',rol:'ciudadano'},{activo:1,rol:'ciudadano'},{activo:1,google_id:'g',rol:'moderador'}])test('rechaza una cuenta que no cumple las condiciones autorizadas '+JSON.stringify(user),async()=>{
  const f=fixture({user});await assert.rejects(promoverSuperadminOperador(args(f)));assert.ok(!f.calls.some(x=>x.sql?.startsWith('UPDATE')));
});
test('administrador demo siempre recibe ámbito de comunidad y exige la cuenta local precisa',async()=>{
  const user={id_usuario:7,rol:'ciudadano',activo:1,email:'admin.demo@greenalert.test',password_hash:'a'.repeat(32)+':'+'b'.repeat(128)};
  const f=fixture({user});const result=await promoverSuperadminOperador({...args(f),demoAdmin:true});assert.equal(result.level,'ambito');
  const update=f.calls.find(x=>x.sql?.startsWith('UPDATE usuarios'));assert.equal(update.values[0],'ambito');assert.match(update.sql,/ambito_entidad=NULL/);
  const wrong=fixture({user:{...user,email:'otra@example.test'}});await assert.rejects(promoverSuperadminOperador({...args(wrong),demoAdmin:true}));
});
