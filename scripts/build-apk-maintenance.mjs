// Ventana local explícita. Nunca detiene motores, elimina recursos ni cambia límites de admisión.
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {allowedBuildServices,extendedBuildServices,idleBuildServices} from './apk-maintenance-policy.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),project='ga-android-20261125223033';
const compose=['compose','-p',project,'--env-file','.env.integracion','-f','compose.datos.yml','-f','compose.apps.yml'];
const run=(args,options={})=>execFileSync('docker',[...compose,...args],{cwd:root,windowsHide:true,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:30000,...options});
const health=()=>execFileSync(process.execPath,['scripts/verificar-salud.mjs'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:20000});
const dir=path.join(root,'.local/apk-maintenance');mkdirSync(dir,{recursive:true});
const file=path.join(dir,'current.json');
const snapshot=()=>{const ids=run(['ps','--all','--quiet']).trim().split(/\r?\n/).filter(Boolean);const rows=JSON.parse(execFileSync('docker',['inspect',...ids],{cwd:root,windowsHide:true,encoding:'utf8'}));return rows.map(row=>({service:row.Config.Labels['com.docker.compose.service'],volumes:row.Mounts.filter(m=>m.Type==='volume').map(m=>m.Name+'='+m.Destination).sort()})).sort((a,b)=>a.service.localeCompare(b.service));};
// Una interrupción anterior se recupera antes de volver a comprobar inactividad.
let previous;try{previous=JSON.parse(readFileSync(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
if(previous?.phase==='stopped'){run(['start',...allowedBuildServices(previous.services)]);await waitHealthy();}
health();const before=snapshot();
const jobs=Number(run(['exec','-T','analytics','python','-c','import os;from pymongo import MongoClient;c=MongoClient(os.environ["ANALYTICS_MONGO_URI"],serverSelectionTimeoutMS=3000);print(c.greenalert_analytics.analytics_jobs.count_documents({"status":{"$in":["queued","running"]}}));c.close()']).trim());
if(jobs!==0)throw Error('Hay entrenamientos aceptados; no se abre mantenimiento.');
const tasks=JSON.parse(run(['exec','-T','backend-prod','node','-e','Promise.all(["runningTasks","pendingTasks","waitingTasks"].map(async n=>{const r=await fetch("http://coordinator:8081/druid/indexer/v1/"+n,{signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error("Estado no disponible");return (await r.json()).length;})).then(v=>console.log(JSON.stringify(v))).catch(()=>process.exit(2));']));
if(tasks.some(n=>n!==0))throw Error('Hay tareas Druid; no se abre mantenimiento.');
const pausedServices=process.env.APK_PAUSE_DRUID_QUERIES==='true' ? extendedBuildServices : idleBuildServices;
const lease={project,root,pid:process.pid,at:Date.now(),nonce:randomBytes(32).toString('hex'),services:[...pausedServices],phase:'stopped',activeTrainingJobs:jobs,activeDruidTasks:tasks};
// Persistir antes del stop: permite recuperar si se interrumpe el proceso en esa llamada.
writeFileSync(file,JSON.stringify(lease,null,2));let code=1;
try{
 console.log('Mantenimiento temporal sin trabajos activos: '+pausedServices.join(', ')+'. Los volúmenes se conservan.');
 run(['stop','--timeout','120',...pausedServices],{timeout:150000});
 const build=spawnSync(process.execPath,['scripts/build-apk-docker.mjs'],{cwd:root,windowsHide:true,stdio:'inherit',env:{...process.env,GREENALERT_APK_MAINTENANCE:lease.nonce}});
 code=build.status??1;
}finally{
 run(['start',...pausedServices]);await waitHealthy();
 const after=snapshot();if(JSON.stringify(after)!==JSON.stringify(before))throw Error('Los montajes persistentes no coinciden. No eliminar recursos.');
 const result={...lease,nonce:undefined,phase:'restored',finishedAt:new Date().toISOString(),buildExitCode:code,healthyServices:14,volumesPreserved:true};
 writeFileSync(file,JSON.stringify(result,null,2));console.log(JSON.stringify({maintenanceRestored:true,healthyServices:14,volumesPreserved:true,buildExitCode:code}));
}
process.exitCode=code;
async function waitHealthy(){const deadline=Date.now()+240000;while(true){try{health();return;}catch{if(Date.now()>deadline)throw Error('La recuperación requiere revisar salud; se conservaron los contenedores y volúmenes.');await new Promise(resolve=>setTimeout(resolve,5000));}}}
