// Persistencia OIDC en un MySQL Docker propio y efímero; no lee el .env ni usa bases del usuario.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import mysql from '../apps/backend/node_modules/mysql2/promise.js';
import {startDockerMysql,executeSqlFile} from './mysql-sandbox.mjs';
import {createMysqlCuentasFederadas} from '../apps/backend/src/modules/identidad-federada/adapters/outbound/mysql-cuentas-federadas.js';
import {createInicioFederado} from '../apps/backend/src/modules/identidad-federada/application/inicio-federado.js';
import {createMemoryTransactions} from '../apps/backend/src/modules/identidad-federada/adapters/outbound/oidc-client.js';
const sandbox=await startDockerMysql();let pool;const checks=[];
const check=async(name,fn)=>{await fn();checks.push(name);console.log('OK: '+name);};
try{
 const database='ga_microsoft_'+randomBytes(6).toString('hex');
 await sandbox.admin.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
 await sandbox.admin.changeUser({database});
 await executeSqlFile(sandbox.admin,await readFile(new URL('../apps/backend/DATABASE_SCHEMA_COMPLETE.sql',import.meta.url),'utf8'));
 await executeSqlFile(sandbox.admin,await readFile(new URL('../apps/backend/migrations/025_federated_identities.sql',import.meta.url),'utf8'));
 pool=mysql.createPool({...sandbox.config,database,connectionLimit:6});
 const model={findById:async id=>(await pool.execute('SELECT * FROM usuarios WHERE id_usuario=?',[id]))[0][0],findByEmail:async email=>(await pool.execute('SELECT * FROM usuarios WHERE email=?',[email]))[0][0]??null,updateUltimoAcceso:async id=>pool.execute('UPDATE usuarios SET ultimo_acceso=NOW() WHERE id_usuario=?',[id])};
 const cuentas=createMysqlCuentasFederadas({pool,uuid:randomUUID,usuarioModel:model});
 const issuer='https://login.microsoftonline.com/11111111-2222-3333-4444-555555555555/v2.0';
 const perfil=(subject,email,iss=issuer)=>({issuer:iss,subject,email,nombre:'Persona',apellido:'Sintética',emailVerificado:true});
 let first;
 await check('Alta y vínculo atómicos; rol ciudadano y contraseña local inutilizable',async()=>{
  first=await cuentas.createFederated(perfil('sub-1','first@example.test'),'microsoft');
  assert.equal(first.rol,'ciudadano');assert.equal(first.password_hash,'oauth:microsoft');
  assert.equal((await cuentas.findLinked('microsoft','sub-1',issuer)).id_usuario,first.id_usuario);
 });
 await check('Identidad duplicada revierte el alta sin dejar usuario huérfano',async()=>{
  await assert.rejects(cuentas.createFederated(perfil('sub-1','orphan@example.test'),'microsoft'),e=>e.statusCode===409);
  assert.equal(await cuentas.findByEmail('orphan@example.test'),null);
 });
 await check('Correo duplicado no altera usuario ni vínculo anterior',async()=>{
  await assert.rejects(cuentas.createFederated(perfil('otra-sub','first@example.test'),'microsoft'),e=>e.statusCode===409);
  assert.equal(await cuentas.findLinked('microsoft','otra-sub',issuer),null);
  assert.equal((await model.findById(first.id_usuario)).rol,'ciudadano');
 });
 await check('Dos altas concurrentes de una identidad: una cuenta y un vínculo, sin huérfanos',async()=>{
  const results=await Promise.allSettled(['race-a@example.test','race-b@example.test'].map(email=>cuentas.createFederated(perfil('race',email),'microsoft')));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.statusCode,409);
  const [[row]]=await pool.query("SELECT COUNT(*) n FROM usuarios WHERE email IN ('race-a@example.test','race-b@example.test')");assert.equal(row.n,1);
 });
 await check('Mismo sub en otro emisor y sub con otra capitalización son identidades independientes',async()=>{
  const other=issuer.replace('11111111','aaaaaaaa');
  assert.equal(await cuentas.findLinked('microsoft','sub-1',other),null);
  const u=await cuentas.createFederated(perfil('sub-1','tenant@example.test',other),'microsoft');assert.notEqual(u.id_usuario,first.id_usuario);
  assert.equal(await cuentas.findLinked('microsoft','SUB-1',issuer),null);
 });
 await check('Correo administrativo verificado no permite apropiación, vínculo ni cambio de rol',async()=>{
  await pool.execute("INSERT INTO usuarios(uuid,nombre,apellido,email,password_hash,rol,google_id) VALUES(?,'Admin','Sintético','admin@example.test','hash-sintético','admin','google-sintético')",[randomUUID()]);
  const before=await model.findByEmail('admin@example.test');
  const providers=new Map([['microsoft',{authorizationUrl:async tx=>'https://provider.test/?state='+tx.state,exchangeCode:async()=>({idToken:'synthetic'}),verifyIdToken:async()=>({iss:issuer,sub:'attacker',email:'admin@example.test',email_verified:true,roles:['admin']})}]]);
  const app=createInicioFederado({proveedores:providers,transacciones:createMemoryTransactions(),cuentas});
  const state=new URL((await app.iniciar('microsoft')).url).searchParams.get('state');
  await assert.rejects(app.completar('microsoft',{code:'code',state}),e=>e.statusCode===409);
  assert.deepEqual(await model.findByEmail('admin@example.test'),before);
  assert.equal(await cuentas.findLinked('microsoft','attacker',issuer),null);
 });
 await check('Vínculo existente conserva rol local; cuenta desactivada no se autentica',async()=>{
  await pool.execute("UPDATE usuarios SET rol='moderador' WHERE id_usuario=?",[first.id_usuario]);
  assert.equal((await cuentas.findLinked('microsoft','sub-1',issuer)).rol,'moderador');
  await pool.execute('UPDATE usuarios SET activo=0 WHERE id_usuario=?',[first.id_usuario]);
  const {exigirCuentaActiva}=await import('../apps/backend/src/modules/identidad-federada/domain/federacion.js');
  const inactive=await cuentas.findLinked('microsoft','sub-1',issuer);
  assert.throws(()=>exigirCuentaActiva(inactive),e=>e.statusCode===403);
 });
 console.log(JSON.stringify({passed:checks.length,checks,provider:'synthetic',mysql:'Docker aislado',realMicrosoftAcceptance:false}));
}finally{await pool?.end();await sandbox.stop();}
