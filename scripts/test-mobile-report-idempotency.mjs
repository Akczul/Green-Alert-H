// MySQL nativo efímero, puerto/base/credenciales independientes; nunca usa MySQL80 ni .env.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import mysql from '../apps/backend/node_modules/mysql2/promise.js';
import {startNativeMysql,executeSqlFile} from './mysql-sandbox.mjs';
import {createMysqlReportOperations} from '../apps/backend/src/modules/reportes-creacion/adapters/outbound/mysql-operaciones.js';
import {createCrearIdempotente} from '../apps/backend/src/modules/reportes-creacion/application/crear-idempotente.js';
const sandbox=await startNativeMysql();let pool;
try{
 const db='ga_idempotency_'+randomUUID().replaceAll('-','');
 await sandbox.admin.query(`CREATE DATABASE ${db}`);await sandbox.admin.changeUser({database:db});
 await sandbox.admin.query('CREATE TABLE usuarios (id_usuario BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB');
 await sandbox.admin.query('CREATE TABLE reportes (id_reporte BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,id_usuario BIGINT UNSIGNED,titulo VARCHAR(100)) ENGINE=InnoDB');
 await sandbox.admin.query('INSERT INTO usuarios VALUES (42),(43)');
 const migration=await readFile(new URL('../apps/backend/migrations/027_report_idempotency.sql',import.meta.url),'utf8');
 await executeSqlFile(sandbox.admin,migration);await executeSqlFile(sandbox.admin,migration);
 pool=mysql.createPool({...sandbox.config,database:db,connectionLimit:4});
 const use=createCrearIdempotente({operations:createMysqlReportOperations({pool}),reports:{find:async id=>(await pool.execute('SELECT * FROM reportes WHERE id_reporte=?',[id]))[0][0]},create:async({user})=>{const [r]=await pool.execute('INSERT INTO reportes(id_usuario,titulo) VALUES (?,?)',[user.sub,'Sintético']);return {reporte:{id_reporte:r.insertId,id_usuario:user.sub,titulo:'Sintético'}};}});
 const input={user:{sub:42},operationKey:randomUUID(),requestHash:'a'.repeat(64)};
 const outcomes=await Promise.allSettled(Array.from({length:24},()=>use(input)));
 const successes=outcomes.filter(x=>x.status==='fulfilled');assert.ok(successes.length>=1);
 assert.equal((await pool.query('SELECT COUNT(*) n FROM reportes'))[0][0].n,1);
 const first=successes[0].value;assert.deepEqual(await use(input),first);
 await assert.rejects(use({...input,requestHash:'b'.repeat(64)}),/otros datos/);
 const other=await use({...input,user:{sub:43}});assert.notEqual(other.reporte.id_reporte,first.reporte.id_reporte);
 const [indexes]=await pool.query('SHOW INDEX FROM reporte_operaciones');assert.equal(indexes.filter(i=>i.Key_name==='PRIMARY').length,2);
 await assert.rejects(use({...input,user:{sub:99},operationKey:randomUUID()}),{code:'ER_NO_REFERENCED_ROW_2'});
 console.log(JSON.stringify({engine:'MySQL nativo efímero',concurrentRequests:24,workers:4,reportsForSameOperation:1,replay:true,changedPayloadRejected:true,ownerIsolation:true,foreignKey:true,uniqueCompositeKey:true,migrationIdempotent:true}));
}finally{if(pool)await pool.end();await sandbox.stop();}
