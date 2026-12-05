import { acquireRestoreLock } from './restore-lock.mjs';
// Backup/restauración REAL con datos sintéticos, sin cargar .env ni abrir puertos al host.
// Cada motor se prueba secuencialmente. Nunca acepta nombres de contenedores/bases externos.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
const exec=promisify(execFile),run='ga-restore-'+randomBytes(6).toString('hex');
const root=process.cwd(),folder=path.join(root,'.local/restore-tests',run),network=run+'-net';
const volumes=new Set(),auth=new Map(),cassandraAuth=new Map();
const passwords={mongo:randomBytes(24).toString('hex'),redis:randomBytes(24).toString('hex'),cassandra:randomBytes(24).toString('hex')};
const shared='00000000-0000-4000-8000-000000000019',created=new Set(),results=[],privateValues=Object.values(passwords);
for(const arg of process.argv.slice(2))if(!/^--only=(mysql|mongo|redis|cassandra)$/.test(arg))throw Error('Se admite únicamente --only=mysql|mongo|redis|cassandra; no se acepta destino externo');
acquireRestoreLock(root);
await fs.mkdir(folder,{recursive:true});await fs.writeFile(path.join(folder,'isolated.env'),'');
const existing=(await exec('docker',['ps','-q','--filter','label=greenalert.restore-test'],{windowsHide:true})).stdout.trim();if(existing)throw Error('No se permite superponer restauraciones');
function authenticated(args){if(args[0]!=='exec')return args;const at=args[1]==='-i'?2:1,kind=auth.get(args[at]),command=args[at+1];if(kind==='mongo'&&['mongosh','mongodump','mongorestore'].includes(command))return [...args.slice(0,at+2),'--username','restore_fixture','--password',passwords.mongo,'--authenticationDatabase','admin',...args.slice(at+2)];if(kind==='cassandra'&&command==='cqlsh')return [...args.slice(0,at+2),'-u','cassandra','-p',cassandraAuth.get(args[at])||'cassandra',...args.slice(at+2)];if(kind==='redis'&&command==='redis-cli')return [...args.slice(0,at+2),'--no-auth-warning','-a',passwords.redis,...args.slice(at+2)];return args;}
async function docker(args,input,timeout=30000){
 args=authenticated(args);
  try{return(await exec('docker',args,{cwd:root,windowsHide:true,encoding:'buffer',maxBuffer:32*1024*1024,timeout,input})).stdout;}
  catch(error){let detail=error.stderr?.toString()||'';for(const secret of privateValues)detail=detail.replaceAll(secret,'[privado]');throw Object.assign(new Error('Operación Docker de restauración falló: '+args[0]+' '+detail.slice(0,600)),{exitCode:error.code});}
}
// execFile no admite input: la variante de proceso envía los backups por stdin sin argumentos secretos.
import {spawn} from 'node:child_process';
async function stdinDocker(args,input,timeout=30000){args=authenticated(args);return new Promise((resolve,reject)=>{
 const child=spawn('docker',args,{cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe']});const chunks=[];let total=0,diagnostic='';
 const timer=setTimeout(()=>{child.kill();reject(Error('Tiempo de restauración agotado'));},timeout);
 child.stdout.on('data',data=>{total+=data.length;if(total>32*1024*1024)child.kill();else chunks.push(data);});child.stderr.on('data',data=>{if(diagnostic.length<2000)diagnostic+=data.toString();});child.stdin.on('error',()=>{});
 child.on('error',()=>{clearTimeout(timer);reject(Error('No se pudo iniciar Docker'));});
 child.on('close',code=>{clearTimeout(timer);code===0?resolve(Buffer.concat(chunks)):reject(Error('Comando de backup/restauración rechazado: '+privateValues.reduce((s,v)=>s.replaceAll(v,'[privado]'),diagnostic).slice(0,1000)));});child.stdin.end(input);
});}
async function own(name){const label=(await docker(['inspect','--format','{{index .Config.Labels "greenalert.restore-test"}}',name])).toString().trim();if(label!==run)throw Error('Recurso ajeno: operación rechazada');}
async function remove(name){await own(name);await docker(['rm','-f',name]);created.delete(name);}
async function start(engine,image,args=[],options=[]){
  const name=run+'-'+engine+'-'+created.size+'-'+randomBytes(2).toString('hex');
  await docker(['image','inspect',image]);
  const memory=engine==='cassandra'?'1536m':engine==='redis'?'96m':'768m';
  const env={},mounts=[];if(engine==='mongo'){env.MONGO_INITDB_ROOT_USERNAME='restore_fixture';env.MONGO_INITDB_ROOT_PASSWORD=passwords.mongo;auth.set(name,'mongo');}if(engine==='redis'){args=[...args,'--requirepass',passwords.redis];auth.set(name,'redis');}for(let i=0;i<options.length;i++){if(options[i]==='-e'){const [key,...rest]=options[++i].split('=');env[key]=rest.join('=');}else if(options[i]==='--tmpfs'){const target=options[++i].split(':')[0],volume=name+'-v'+mounts.length;await docker(['volume','create','--label','greenalert.restore-test='+run,volume]);volumes.add(volume);mounts.push({type:'volume',source:volume,target});}else if(options[i]==='--mount'){const fields=Object.fromEntries(options[++i].split(',').map(x=>x.split('=')));mounts.push({type:fields.type,source:fields.source,target:fields.target});}else throw Error('Opción de contenedor no admitida');}
  const config={services:{[engine]:{image,container_name:name,command:args,environment:env,labels:{'greenalert.restore-test':run},cpus:engine==='cassandra'?2:1,mem_limit:memory,memswap_limit:memory,volumes:mounts,networks:['isolated']}},networks:{isolated:{external:true,name:network}},volumes:Object.fromEntries(mounts.filter(m=>m.type==='volume').map(m=>[m.source,{external:true}]))};
  if(engine==='cassandra'){auth.set(name,'cassandra');config.services[engine].entrypoint=['sh','-c',"sed -i 's/^authenticator: AllowAllAuthenticator/authenticator: PasswordAuthenticator/' /etc/cassandra/cassandra.yaml; exec /usr/local/bin/docker-entrypoint.sh cassandra -f"];}
  const file=path.join(folder,name+'.json');await fs.writeFile(file,JSON.stringify(config));created.add(name);await docker(['compose','--env-file',path.join(folder,'isolated.env'),'-p',run,'-f',file,'up','-d','--no-build','--pull','never'],undefined,60000);created.add(name);return name;
}
async function ready(name,args){for(let n=0;n<120;n++){try{await docker(['exec',name,...args],undefined,10000);if(auth.get(name)==='mongo')await docker(['exec',name,'sh','-c','test \"$(cat /proc/1/comm)\" = mongod']);if(auth.get(name)==='cassandra'&&!cassandraAuth.has(name)){await stdinDocker(['exec','-i',name,'cqlsh'],"ALTER ROLE cassandra WITH PASSWORD = '"+passwords.cassandra+"';");cassandraAuth.set(name,passwords.cassandra);}return;}catch{}
  const state=JSON.parse((await docker(['inspect','--format','{{json .State}}',name])).toString());
  if(!state.Running)throw Error('Motor aislado detenido: exit='+state.ExitCode+', OOM='+state.OOMKilled);
  await new Promise(r=>setTimeout(r,1000));}throw Error('El motor aislado no inició a tiempo');}
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
async function mysql(){
  const image='mysql:8.4.11',password=randomBytes(24).toString('hex');privateValues.push(password);
  const options=['--tmpfs','/var/lib/mysql:rw,size=768m','-e','MYSQL_ROOT_PASSWORD='+password];
  const args=['--skip-log-bin','--mysqlx=OFF','--innodb-buffer-pool-size=64M'];
  const client=['sh','-c','MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql --protocol=TCP -h127.0.0.1 -uroot --batch --skip-column-names'];
  let source=await start('mysql',image,args,options);await ready(source,['sh','-c','MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql --protocol=TCP -h127.0.0.1 -uroot -e "SELECT 1"']);
  await stdinDocker(['exec','-i',source,...client],`CREATE DATABASE ga_restore; CREATE TABLE ga_restore.reports (uuid CHAR(36) PRIMARY KEY,source_kind VARCHAR(20) NOT NULL, value INT NOT NULL); INSERT INTO ga_restore.reports VALUES ('${shared}','synthetic',19);`);
  await stdinDocker(['exec','-i',source,...client],"CREATE TABLE ga_restore.analysis (report_uuid CHAR(36) PRIMARY KEY, value INT NOT NULL, FOREIGN KEY (report_uuid) REFERENCES reports(uuid)); INSERT INTO ga_restore.analysis SELECT uuid,19 FROM ga_restore.reports; CREATE UNIQUE INDEX uq_source ON ga_restore.reports(source_kind); CREATE TRIGGER ga_restore.guard_value BEFORE UPDATE ON ga_restore.reports FOR EACH ROW SET NEW.value=19;");
  const backup=await docker(['exec',source,'sh','-c','MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump --protocol=TCP -h127.0.0.1 -uroot --routines --events --triggers --single-transaction --databases ga_restore --set-gtid-purged=OFF']);await fs.writeFile(path.join(folder,'mysql.sql'),backup);
  await remove(source);const target=await start('mysql',image,args,options);await ready(target,['sh','-c','MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql --protocol=TCP -h127.0.0.1 -uroot -e "SELECT 1"']);
  if(hash(await fs.readFile(path.join(folder,'mysql.sql')))!==hash(backup))throw Error('Hash MySQL no coincide');
  await stdinDocker(['exec','-i',target,...client],await fs.readFile(path.join(folder,'mysql.sql')));
  let foreignKeyRejected=false;try{await stdinDocker(['exec','-i',target,...client],"INSERT INTO ga_restore.analysis VALUES ('00000000-0000-4000-8000-000000000099',19);");}catch{foreignKeyRejected=true;}if(!foreignKeyRejected)throw Error('FK restaurada no impide huérfanos');
  const value=(await stdinDocker(['exec','-i',target,...client],`SELECT CONCAT(uuid,':',source_kind,':',value) FROM ga_restore.reports; SELECT COUNT(*) FROM ga_restore.analysis a JOIN ga_restore.reports r ON r.uuid=a.report_uuid;`)).toString().trim();
  const structure=(await stdinDocker(['exec','-i',target,...client],"SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='ga_restore' AND TABLE_NAME='reports' AND INDEX_NAME='uq_source'; SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA='ga_restore'; UPDATE ga_restore.reports SET value=42; SELECT value FROM ga_restore.reports;")).toString().trim();if(structure!=='1\n1\n19')throw Error('Índice o trigger MySQL no restaurado');
  if(value!==shared+':synthetic:19\n1')throw Error('Integridad MySQL incorrecta');await remove(target);
  return {engine:'MySQL',method:'mysqldump --single-transaction → instancia vacía → mysql',rows:1,backupSha256:hash(backup),sharedIdVerified:true,relationIndexAndTriggerRestored:true};
}
async function mongo(){
  const image='mongo:8.0',options=['--tmpfs','/data/db:rw,size=1536m','--tmpfs','/data/configdb:rw,size=32m'];
  const args=['--bind_ip_all','--wiredTigerCacheSizeGB','0.25'];
  const source=await start('mongo',image,args,options);await ready(source,['mongosh','--quiet','--eval','quit(db.adminCommand("ping").ok?0:1)']);
  await docker(['exec',source,'mongosh','--quiet','--eval',`const d=db.getSiblingDB('ga_restore');d.createCollection('runs',{validator:{$jsonSchema:{bsonType:'object',required:['report_uuid','source_kind'],properties:{source_kind:{enum:['synthetic']}}}}});d.runs.createIndex({report_uuid:1},{unique:true});d.runs.insertOne({report_uuid:'${shared}',source_kind:'synthetic',value:19});`]);
  const backup=await docker(['exec',source,'mongodump','--db','ga_restore','--archive']);await fs.writeFile(path.join(folder,'mongo.archive'),backup);await remove(source);
  const target=await start('mongo',image,args,options);await ready(target,['mongosh','--quiet','--eval','quit(db.adminCommand("ping").ok?0:1)']);if(hash(await fs.readFile(path.join(folder,'mongo.archive')))!==hash(backup))throw Error('Hash Mongo incorrecto');await stdinDocker(['exec','-i',target,'mongorestore','--archive'],await fs.readFile(path.join(folder,'mongo.archive')));
  await docker(['exec',target,'mongosh','--quiet','--eval',`const d=db.getSiblingDB('ga_restore'),r=d.runs.findOne({report_uuid:'${shared}'});if(!r||r.source_kind!=='synthetic'||r.value!==19||d.runs.countDocuments({})!==1||!d.runs.getIndexes().some(i=>i.unique&&i.key.report_uuid))quit(2);try{d.runs.insertOne({report_uuid:'other',source_kind:'invalid'});quit(3);}catch(e){if(e.code!==121)throw e;}`]);await remove(target);
  return {engine:'MongoDB',method:'mongodump --archive → instancia vacía → mongorestore',rows:1,backupSha256:hash(backup),sharedIdVerified:true,indexAndValidatorRestored:true};
}
async function redis(){
 const image='redis:7.4.7-alpine';const source=await start('redis',image,['redis-server','--appendonly','yes'],['--tmpfs','/data:rw,size=32m']);await ready(source,['redis-cli','ping']);
 await docker(['exec',source,'redis-cli','SET','demo:report:'+shared,'synthetic:19']);await docker(['exec',source,'redis-cli','SAVE']);
 const rdb=await docker(['exec',source,'cat','/data/dump.rdb']);await fs.writeFile(path.join(folder,'redis.rdb'),rdb);
 await docker(['exec',source,'redis-cli','SET','aof:after-rdb','synthetic:19']);await docker(['exec',source,'redis-cli','SET','demo:ttl','synthetic','EX','120']);await own(source);await docker(['stop',source]);
 const mount=JSON.parse((await docker(['inspect','--format','{{json .Mounts}}',source])).toString()).find(m=>m.Destination==='/data');if(!volumes.has(mount.Name))throw Error('Volumen Redis ajeno');
 const backup=await docker(['run','--rm','--network','none','--cpus','0.2','--memory','64m','--mount','type=volume,source='+mount.Name+',target=/data,readonly','--entrypoint','tar',image,'-C','/data','-cf','-','.']);await fs.writeFile(path.join(folder,'redis-data.tar'),backup);await remove(source);
 const volume=run+'-redis-restored';await docker(['volume','create','--label','greenalert.restore-test='+run,volume]);volumes.add(volume);
 const stored=await fs.readFile(path.join(folder,'redis-data.tar'));if(hash(stored)!==hash(backup))throw Error('Hash Redis incorrecto');
 await stdinDocker(['run','--rm','-i','--network','none','--memory','64m','--cpus','0.2','--mount','type=volume,source='+volume+',target=/data','--entrypoint','tar',image,'-C','/data','-xf','-'],stored);
 const target=await start('redis',image,['redis-server','--appendonly','yes'],['--mount','type=volume,source='+volume+',target=/data']);await ready(target,['redis-cli','ping']);
 const get=async key=>(await docker(['exec',target,'redis-cli','--raw','GET',key])).toString().trim();
 if(await get('demo:report:'+shared)!=='synthetic:19'||await get('aof:after-rdb')!=='synthetic:19')throw Error('Redis no recuperó AOF');const ttl=Number((await docker(['exec',target,'redis-cli','TTL','demo:ttl'])).toString());if(ttl<=0||ttl>120)throw Error('TTL no restaurado');await remove(target);
 return {engine:'Redis',method:'RDB y directorio AOF coherente en frío → volumen nuevo',backupSha256:hash(backup),rdbSha256:hash(rdb),sharedIdVerified:true,aofWriteAfterRdbRecovered:true,ttlRestored:true};
}
async function cassandra(){
  const image='cassandra:5.0.9',options=['--tmpfs','/var/lib/cassandra:rw,size=512m','-e','MAX_HEAP_SIZE=512M','-e','HEAP_NEWSIZE=128M','-e','JVM_EXTRA_OPTS=-XX:ActiveProcessorCount=2','-e','CASSANDRA_NUM_TOKENS=8','-e','CASSANDRA_CLUSTER_NAME='+run];
  const source=await start('cassandra',image,[],options);await ready(source,['cqlsh','-e','SELECT release_version FROM system.local;']);
  const schema=await fs.readFile(path.join(root,'apps/events/infra/schema.cql'),'utf8');
  await stdinDocker(['exec','-i',source,'cqlsh'],schema);
  const payload=JSON.stringify({eventId:shared,reportId:shared,source_kind:'synthetic',value:19});
  await stdinDocker(['exec','-i',source,'cqlsh'],`INSERT INTO greenalert_events.events_by_id(event_id,payload) VALUES (${shared},'${payload}'); INSERT INTO greenalert_events.events_by_report(report_id,month,occurred_at,event_id,payload) VALUES (${shared},'2000-01','2000-01-19T00:00:00Z',${shared},'${payload}'); INSERT INTO greenalert_events.events_by_day(day,shard,occurred_at,event_id,payload) VALUES ('2000-01-19',0,'2000-01-19T00:00:00Z',${shared},'${payload}');`);
  const backups=[];
  for(const table of ['events_by_id','events_by_report','events_by_day']){await docker(['exec',source,'cqlsh','-e',`COPY greenalert_events.${table} TO '/tmp/${table}.csv' WITH HEADER=TRUE;`]);await docker(['cp',source+':/tmp/'+table+'.csv',path.join(folder,table+'.csv')]);backups.push({table,sha256:hash(await fs.readFile(path.join(folder,table+'.csv')))});}
  await fs.writeFile(path.join(folder,'cassandra-schema.cql'),schema);await remove(source);
  const target=await start('cassandra',image,[],options);await ready(target,['cqlsh','-e','SELECT release_version FROM system.local;']);await stdinDocker(['exec','-i',target,'cqlsh'],schema);
  for(const {table,sha256}of backups){if(hash(await fs.readFile(path.join(folder,table+'.csv')))!==sha256)throw Error('Hash Cassandra incorrecto');await docker(['cp',path.join(folder,table+'.csv'),target+':/tmp/'+table+'.csv']);await docker(['exec',target,'cqlsh','-e',`COPY greenalert_events.${table} FROM '/tmp/${table}.csv' WITH HEADER=TRUE;`]);const result=(await docker(['exec',target,'cqlsh','-e',`SELECT payload FROM greenalert_events.${table} WHERE ${table==='events_by_id'?'event_id='+shared:table==='events_by_report'?"report_id="+shared+" AND month='2000-01'":"day='2000-01-19' AND shard=0"}; SELECT JSON count(*) FROM greenalert_events.${table};`])).toString();const objects=result.split(/\r?\n/).map(l=>l.trim()).filter(l=>l.startsWith('{')&&l.endsWith('}')).map(l=>JSON.parse(l));const payload=objects.find(r=>r.reportId);if(!payload||payload.reportId!==shared||payload.eventId!==shared||payload.value!==19||!objects.some(r=>r.count===1))throw Error('Integridad Cassandra incorrecta');}
  await remove(target);return {engine:'Cassandra',method:'DDL y COPY de tres proyecciones → nodo vacío → consultas',rows:3,backups,sharedIdVerified:true,limit:'Backup lógico de muestra; no acredita recuperación de un clúster multinodo ni sustituye snapshots/SSTables de producción.'};
}
try{
 const memoryInfo=(await docker(['run','--rm','--network','none','--memory','32m','--cpus','0.1','--entrypoint','sh','redis:7.4.7-alpine','-c','cat /proc/meminfo'])).toString();const available=Number(memoryInfo.match(/MemAvailable:\s+(\d+)/)?.[1]);if(!available||available<(process.argv.includes('--only=redis')?200000:1700000))throw Error('Memoria disponible insuficiente; no se pausará el entorno activo');
 await docker(['network','create','--internal','--label','greenalert.restore-test='+run,network]);
 const selected=process.argv.find(x=>x.startsWith('--only='))?.slice(7);
 for(const[name,fn]of Object.entries({mysql,mongo,redis,cassandra}))if(!selected||selected===name){console.log('Iniciando restauración aislada: '+name);const started=Date.now();try{const r={...await fn(),status:'passed',elapsedMs:Date.now()-started};results.push(r);console.log(JSON.stringify(r));}catch(error){results.push({engine:name,status:'failed',elapsedMs:Date.now()-started,message:error.message});process.exitCode=1;break;}}
}finally{
 for(const name of created)try{await remove(name);}catch{process.exitCode=1;}
 for(const volume of volumes){const label=(await docker(['volume','inspect','--format','{{index .Labels \"greenalert.restore-test\"}}',volume])).toString().trim();if(label!==run)throw Error('Volumen ajeno');await docker(['volume','rm',volume]);}
 try{await docker(['network','rm',network]);}catch{process.exitCode=1;}
 const report={runId:run,checkedAt:new Date().toISOString(),syntheticOnly:true,productionEnvLoaded:false,productionVolumesTouched:false,results,druid:'Pendiente de prueba coordinada de segmentos, metadatos MySQL y ZooKeeper; no se presume aprobado.'};
 await fs.writeFile(path.join(folder,'resultado.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({evidence:path.relative(root,folder),results:results.map(r=>({engine:r.engine,status:r.status}))}));
}
