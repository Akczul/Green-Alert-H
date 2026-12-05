import { acquireRestoreLock } from './restore-lock.mjs';
// Restauración en frío de Druid + metadatos MySQL + ZooKeeper en volúmenes NUEVOS.
// Reserva memoria iniciando roles aislados por etapas; nunca pausa el proyecto operativo.
// Nunca copia ni restaura volúmenes del proyecto operativo; la muestra aislada es sintética.
import fs from 'node:fs/promises';import path from 'node:path';
import {execFile,spawn} from 'node:child_process';import {promisify} from 'node:util';
import {randomBytes,createHash} from 'node:crypto';import {createRequire} from 'node:module';
const exec=promisify(execFile),require=createRequire(new URL('../apps/backend/package.json',import.meta.url)),YAML=require('yaml');
if(process.argv.length>2)throw Error('No se admiten proyectos, volúmenes ni destinos externos');
const root=process.cwd(),run='ga-druid-restore-'+randomBytes(5).toString('hex');
acquireRestoreLock(root);
const folder=path.join(root,'.local/restore-tests',run),archive=path.join(folder,'archives');await fs.mkdir(archive,{recursive:true});await fs.writeFile(path.join(folder,'isolated.env'),'');
const mainProject='ga-android-20261125223033';
const password=randomBytes(24).toString('hex'),rootPassword=randomBytes(24).toString('hex');
const projects=[run+'-source',run+'-target'],ownedVolumes=[];
const started=Date.now(),result={runId:run,syntheticOnly:true,productionVolumesCopied:false,physicalColdRestore:false};

async function docker(args,timeout=30000){try{return(await exec('docker',args,{cwd:root,windowsHide:true,encoding:'utf8',maxBuffer:16*1024*1024,timeout})).stdout;}catch(e){const detail=String(e.stderr||'').replaceAll(password,'[privado]').replaceAll(rootPassword,'[privado]').slice(-1200);throw Error('Docker '+args[0]+' falló (código '+e.code+'): '+detail);}}
const compose=(project,...args)=>{if(result.memoryReserveTriggered&&args[0]!=='stop')throw Error('Reserva de memoria agotada: se aborta sin reiniciar recursos');return docker(['compose','--env-file',path.join(folder,'isolated.env'),'-p',project,'-f',path.join(folder,project+'.json'),...args],360000);};
async function mounts(project){const ids=(await docker(['ps','-aq','--filter','label=com.docker.compose.project='+project])).trim().split(/\s+/).filter(Boolean);const items=[];
 for(const id of ids){const m=JSON.parse(await docker(['inspect','--format','{{json .Mounts}}',id]));for(const x of m)if(x.Type==='volume')items.push({container:id,name:x.Name,destination:x.Destination});}return items;}
const activeTests=(await docker(['ps','-q','--filter','label=greenalert.restore-test'])).trim();if(activeTests)throw Error('Hay otra prueba activa; no se permite superponer motores');
const mem=await docker(['run','--rm','--network','none','--memory','32m','--cpus','0.1','--entrypoint','sh','redis:7.4.7-alpine','-c','cat /proc/meminfo']);const available=Number(mem.match(/MemAvailable:\s+(\d+)/)?.[1]);if(!available||available<2000000)throw Error('Se requieren al menos 2 GB disponibles en la VM, sin pausar producción');
const capacity=await fs.statfs(folder);if(capacity.bavail*capacity.bsize<3*1024**3)throw Error('Se requieren 3 GiB de espacio local');
const productionBefore=await mounts(mainProject);
const template=YAML.parse(await fs.readFile('compose.datos.yml','utf8'),{maxAliasCount:1000,merge:true});
const roles=['metadata','zookeeper','coordinator','broker','historical','middlemanager'];
const volumeNames=[...new Set(roles.flatMap(role=>(template.services[role].volumes||[]).map(v=>v.split(':')[0])))];
for(const project of projects){const selected={};for(const role of roles){const s=JSON.parse(JSON.stringify(template.services[role]));delete s.build;s.labels={'greenalert.restore-test':run};s.cpus=1;s.restart='no';s.memswap_limit=role==='middlemanager'?'896m':role==='zookeeper'?'256m':role==='metadata'?'512m':'512m';s.mem_limit=s.memswap_limit;
 if(!['metadata','zookeeper'].includes(role)){Object.assign(s.environment,{druid_host:role,DRUID_XMS:'256m',DRUID_XMX:'256m',DRUID_MAXDIRECTMEMORYSIZE:'64m',druid_processing_buffer_sizeBytes:'8MiB',druid_indexer_fork_property_druid_processing_buffer_sizeBytes:'8MiB',druid_indexer_runner_javaOptsArray:'["-server","-Xms128m","-Xmx256m","-XX:MaxDirectMemorySize=64m","-XX:ActiveProcessorCount=2","-Duser.timezone=UTC"]'});}

 for(const[k,v]of Object.entries(s.environment||{}))if(typeof v==='string'&&v.startsWith('${DRUID_METADATA'))s.environment[k]=v.includes('ROOT_PASSWORD')?rootPassword:password;
 const imageVolumes=JSON.parse(await docker(['image','inspect','--format','{{json .Config.Volumes}}',s.image]))||{};
 for(const destination of Object.keys(imageVolumes)){if(!(s.volumes||[]).some(v=>v.split(':')[1]===destination)){const logical=role+'-default-'+destination.replace(/[^a-zA-Z0-9]/g,'-').replace(/^-+/,'');(s.volumes??=[]).push(logical+':'+destination);if(!volumeNames.includes(logical))volumeNames.push(logical);}}
 selected[role]=s;}
 await fs.writeFile(path.join(folder,project+'.json'),JSON.stringify({services:selected,volumes:Object.fromEntries(volumeNames.map(n=>[n,{labels:{'greenalert.restore-test':run}}])),networks:{shared:{name:project+'-net',internal:true}}},null,2));}
const helperImage=(await docker(['inspect','--format','{{.Config.Image}}',mainProject+'-backend-prod-1'])).trim();
// HTTP a la red aislada, sin puertos publicados y sin credenciales productivas.
async function http(project,base,url,body){const code=`const fs=require('fs');(async()=>{const x=JSON.parse(fs.readFileSync(0,'utf8'));const r=await fetch(new URL(x.url,x.base),{method:x.body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:x.body===undefined?undefined:JSON.stringify(x.body),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('HTTP '+r.status+' '+(await r.text()).slice(0,500));process.stdout.write(await r.text());})().catch(e=>{process.stderr.write(String(e.message));process.exit(1);});`;
 return new Promise((resolve,reject)=>{const child=spawn('docker',['run','--rm','--pull','never','--network',project+'-net','--cpus','0.25','--memory','96m','--label','greenalert.restore-test='+run,'-i','--entrypoint','node',helperImage,'-e',code],{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='',diagnostic='';const timer=setTimeout(()=>{child.kill();reject(Error('HTTP aislado agotó su plazo'));},30000);child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>{diagnostic+=d.toString().slice(0,600);});child.stdin.on('error',()=>{});child.on('error',()=>reject(Error('No se pudo iniciar helper HTTP')));child.on('close',status=>{clearTimeout(timer);if(status!==0)return reject(Error('Solicitud HTTP aislada rechazada: '+diagnostic.replaceAll(password,'[privado]').replaceAll(rootPassword,'[privado]').slice(0,600)));try{resolve(JSON.parse(out));}catch{reject(Error('JSON de Druid inválido'));}});child.stdin.end(JSON.stringify({base,url,body}));});}
const query={query:'SELECT "report_uuid", SUM("events") AS "events", SUM("reportsCreated") AS "reportsCreated" FROM "restore_synthetic" GROUP BY 1',context:{useCache:false,populateCache:false,timeout:10000}};
const shared='00000000-0000-4000-8000-000000000019';
async function waitQuery(project){const end=Date.now()+180000;while(Date.now()<end){try{const rows=await http(project,'http://broker:8082','/druid/v2/sql',query);if(rows.length===1&&rows[0].report_uuid===shared&&rows[0].events===2&&rows[0].reportsCreated===1)return rows;}catch{}await new Promise(r=>setTimeout(r,1000));}throw Error('Druid no expuso los indicadores restaurados en el plazo previsto');}
async function prepareQuery(project){
 await compose(project,'up','-d','--no-build','--pull','never','--wait','--wait-timeout','240','metadata','zookeeper','coordinator','historical');
 const end=Date.now()+180000;let loaded=false;while(Date.now()<end){try{const state=await http(project,'http://coordinator:8081','/druid/coordinator/v1/loadstatus');if(state.restore_synthetic===100){loaded=true;break;}}catch{}await new Promise(r=>setTimeout(r,2000));}if(!loaded)throw Error('Segmentos no disponibles antes de iniciar broker');
 await compose(project,'up','-d','--no-deps','--no-build','--pull','never','--wait','--wait-timeout','180','broker');
}
async function ownVolume(name,project){if(!name.startsWith(project+'_'))throw Error('Volumen fuera del proyecto aislado');const label=(await docker(['volume','inspect','--format','{{index .Labels "com.docker.compose.project"}}',name])).trim();if(label!==project)throw Error('Volumen sin propiedad aislada verificada');}
async function volumeManifest(name){const code=`const fs=require('fs'),p=require('path'),c=require('crypto');(async()=>{const rows=[];async function walk(dir){for(const n of fs.readdirSync(dir).sort()){const f=p.join(dir,n),s=fs.lstatSync(f),r={path:p.relative('/data',f),mode:s.mode,uid:s.uid,gid:s.gid};if(s.isDirectory()){rows.push({...r,type:'dir'});await walk(f);}else if(s.isSymbolicLink())rows.push({...r,type:'link',target:fs.readlinkSync(f)});else if(s.isFile()){const h=c.createHash('sha256');for await(const b of fs.createReadStream(f))h.update(b);rows.push({...r,type:'file',bytes:s.size,sha256:h.digest('hex')});}}}await walk('/data');process.stdout.write(JSON.stringify(rows));})().catch(()=>process.exit(1));`;
 return JSON.parse(await docker(['run','--rm','--network','none','--cpus','0.5','--memory','128m','--user','0','--mount',`type=volume,source=${name},target=/data,readonly`,'--entrypoint','node',helperImage,'-e',code],120000));}
let monitoring=false,minimumAvailableKiB=Infinity;const memoryGuard=setInterval(async()=>{if(monitoring)return;monitoring=true;try{const ids=(await docker(['ps','-q','--filter','label=greenalert.restore-test='+run])).trim().split(/\s+/).filter(Boolean);if(ids.length){const info=await docker(['exec',ids[0],'cat','/proc/meminfo']);const free=Number(info.match(/MemAvailable:\s+(\d+)/)?.[1]);if(free){minimumAvailableKiB=Math.min(minimumAvailableKiB,free);if(free<300000){result.memoryReserveTriggered=true;for(const project of projects)await compose(project,'stop','--timeout','10');}}}}catch{}finally{monitoring=false;}},3000);memoryGuard.unref();
try{
 for(const project of projects)await compose(project,'config','--quiet');

 console.log('Arranque por etapas del origen aislado; entorno operativo intacto');await compose(projects[0],'up','-d','--no-build','--pull','never','--wait','--wait-timeout','240','metadata','zookeeper','coordinator','middlemanager');
 const rows=[{timestamp:'2000-01-19T00:00:00Z',report_uuid:shared,source_kind:'synthetic',created:1},{timestamp:'2000-01-19T01:00:00Z',report_uuid:shared,source_kind:'synthetic',created:0}];
 const spec={type:'index',spec:{dataSchema:{dataSource:'restore_synthetic',timestampSpec:{column:'timestamp',format:'iso'},dimensionsSpec:{dimensions:['report_uuid','source_kind']},metricsSpec:[{type:'count',name:'events'},{type:'longSum',name:'reportsCreated',fieldName:'created'}],granularitySpec:{type:'uniform',segmentGranularity:'DAY',queryGranularity:'HOUR',rollup:true,intervals:['2000-01-19/2000-01-20']}},ioConfig:{type:'index',inputSource:{type:'inline',data:rows.map(r=>JSON.stringify(r)).join('\n')},inputFormat:{type:'json'},appendToExisting:false,dropExisting:true},tuningConfig:{type:'index',maxRowsInMemory:1000}},context:{forceTimeChunkLock:true}};
 let task;spec.id=run+'-synthetic';for(let attempt=0;attempt<30;attempt++){try{task=(await http(projects[0],'http://coordinator:8081','/druid/indexer/v1/task',spec)).task;break;}catch(e){if(attempt===29)throw e;await new Promise(r=>setTimeout(r,2000));}};if(!task)throw Error('Druid no devolvió taskId');
 const end=Date.now()+300000;let complete=false;while(Date.now()<end){const status=(await http(projects[0],'http://coordinator:8081','/druid/indexer/v1/task/'+encodeURIComponent(task)+'/status')).status.status;if(status==='FAILED')throw Error('Falló ingestión sintética aislada');if(status==='SUCCESS'){complete=true;break;}await new Promise(r=>setTimeout(r,1000));}if(!complete)throw Error('Tarea Druid superó plazo');
 await compose(projects[0],'stop','--timeout','20','middlemanager');await prepareQuery(projects[0]);result.sourceRows=await waitQuery(projects[0]);console.log('Ingestión y consulta del origen aprobadas; iniciando backup en frío');await compose(projects[0],'stop','--timeout','30');
 const sourceVolumes=[...new Set((await mounts(projects[0])).map(m=>m.name))],checks=[];
 for(const volume of sourceVolumes){await ownVolume(volume,projects[0]);const logical=volume.slice(projects[0].length+1),before=await volumeManifest(volume);if(before.reduce((n,f)=>n+(f.bytes||0),0)>512*1024**2)throw Error('Volumen sintético excede presupuesto de 512 MiB');const filename=logical+'.tar';
  await docker(['run','--rm','--network','none','--cpus','0.5','--memory','128m','--user','0','--mount',`type=volume,source=${volume},target=/data,readonly`,'--mount',`type=bind,source=${archive},target=/backup`,'--entrypoint','tar',helperImage,'-C','/data','-cpf','/backup/'+filename,'.'],120000);
  const target=projects[1]+'_'+logical;await docker(['volume','create','--label','com.docker.compose.project='+projects[1],'--label','com.docker.compose.volume='+logical,'--label','greenalert.restore-test='+run,target]);ownedVolumes.push(target);await ownVolume(target,projects[1]);
  await docker(['run','--rm','--network','none','--cpus','0.5','--memory','128m','--user','0','--mount',`type=volume,source=${target},target=/data`,'--mount',`type=bind,source=${archive},target=/backup,readonly`,'--entrypoint','tar',helperImage,'-C','/data','-xpf','/backup/'+filename],120000);
  const ownershipFile=path.join(archive,logical+'.manifest.json');await fs.writeFile(ownershipFile,JSON.stringify(before));
  const links=before.filter(entry=>entry.type==='link');if(links.length){const code="const fs=require('fs'),p=require('path');for(const x of JSON.parse(process.argv[1])){const f=p.resolve('/data',x.path);if(!f.startsWith('/data/'))throw Error('Ruta ajena');fs.lchownSync(f,x.uid,x.gid);}";await docker(['run','--rm','--network','none','--cpus','0.2','--memory','64m','--user','0','--mount','type=volume,source='+target+',target=/data','--entrypoint','node',helperImage,'-e',code,JSON.stringify(links)]);}
  const after=await volumeManifest(target);if(JSON.stringify(before)!==JSON.stringify(after))throw Error('No coincide integridad de volumen restaurado: '+logical);
  const digest=createHash('sha256').update(await fs.readFile(path.join(archive,filename))).digest('hex');checks.push({logical,entries:before.length,archiveSha256:digest,manifestSha256:createHash('sha256').update(await fs.readFile(path.join(archive,logical+'.manifest.json'))).digest('hex'),filesAndOwnersEqual:true});
 }
 console.log('Restaurados '+checks.length+' volúmenes nuevos; arranque por etapas del destino');await prepareQuery(projects[1]);
 result.restoredRows=await waitQuery(projects[1]);result.physicalColdRestore=true;result.volumes=checks;result.status='passed';result.limit='Muestra sintética y mismas versiones, nodo local. No acredita RPO/RTO de producción ni recuperación de un clúster distribuido completo.';
}catch(error){result.status='failed';result.message=error.message;process.exitCode=1;}
finally{
 clearInterval(memoryGuard);result.minimumAvailableKiB=Number.isFinite(minimumAvailableKiB)?minimumAvailableKiB:null;
 for(const project of projects)try{await compose(project,'stop','--timeout','30');}catch{result.cleanupWarning=true;}
 const afterMounts=await mounts(mainProject);if(JSON.stringify(productionBefore)!==JSON.stringify(afterMounts))throw Error('Montajes activos cambiaron');result.productionVolumesPreserved=true;result.productionServicesStopped=false;
 result.elapsedMs=Date.now()-started;result.finishedAt=new Date().toISOString();await fs.writeFile(path.join(folder,'resultado.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify({evidence:path.relative(root,folder),...result}));
}
