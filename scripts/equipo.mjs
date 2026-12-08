// Operación portable para instalaciones nuevas; nunca adopta el entorno de sustentación.
import {spawnSync} from 'node:child_process';
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=(cmd,args,quiet=false)=>{const r=spawnSync(cmd,args,{cwd:root,encoding:'utf8',windowsHide:true,stdio:quiet?'pipe':'inherit'});if(r.status!==0)throw Error(`${cmd}: operación fallida (${r.status}); revisar sin compartir secretos`);return r.stdout;};
const action=process.argv[2]||'help';
if(action==='help'){console.log('node scripts/equipo.mjs init|config|up|check|stop|start|logs|restart|rebuild [servicio]');process.exit(0);}
if(action==='init'){
 if(existsSync(root+'/.env.integracion'))throw Error('Existe configuración privada; conservarla. No ejecutar init sobre una instalación existente.');
 run(process.execPath,['scripts/setup-integracion.mjs']);
 const vars=readFileSync(root+'/.env.integracion','utf8');
 const project=vars.match(/^COMPOSE_PROJECT_NAME=(.+)$/m)[1];
 writeFileSync(root+'/.local/integracion/equipo.json',JSON.stringify({project,newInstallation:true}));
 console.log('Instalación independiente preparada; revisar puertos y certificado antes de up.');process.exit(0);
}
const vars=Object.fromEntries(readFileSync(root+'/.env.integracion','utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1)];}));
const marker=JSON.parse(readFileSync(root+'/.local/integracion/equipo.json','utf8'));
if(!marker.newInstallation||marker.project!==vars.COMPOSE_PROJECT_NAME||!/^greenalert-h-[a-f0-9]{8}$/.test(marker.project))throw Error('La configuración no pertenece a una instalación independiente creada por equipo init. No se adopta el entorno activo.');
const data=['compose','-p',marker.project,'--env-file','.env.integracion','-f','compose.datos.yml'];
const apps=['compose','-p',marker.project+'-apps','--env-file','.env.integracion','-f','compose.apps.yml'];
process.env.GREENALERT_DATA_PROJECT=marker.project;
const service=process.argv[3];
if(service&&!/^[a-z][a-z-]*$/.test(service))throw Error('Servicio inválido');
if(action==='config'){run('docker',[...data,'config','--quiet']);run('docker',[...apps,'config','--quiet']);}
else if(action==='up'){run(process.execPath,['scripts/infra-final.mjs','up']);}
else if(action==='check'){
 // Dos proyectos, sin imprimir variables ni inspecciones completas.
 const states=[data,apps].flatMap(args=>run('docker',[...args,'ps','--format','json'],true).trim().split(/\r?\n/).filter(Boolean).map(x=>JSON.parse(x))).filter(x=>x.Service!=='schema');
 console.log(JSON.stringify(states.map(x=>({service:x.Service,state:x.State,health:x.Health})),null,2));
 if(states.length!==14||states.some(x=>x.State!=='running'||x.Health!=='healthy'))throw Error('Se requieren 14 servicios saludables');
}else if(['stop','start'].includes(action)){for(const args of action==='stop'?[apps,data]:[data,apps])run('docker',[...args,action]);}
else if(['logs','restart','rebuild'].includes(action)){
 if(!service)throw Error('Indicar servicio');
 const target=['backend-prod','analytics','events','frontend'].includes(service)?apps:data;
 run('docker',[...target,...(action==='rebuild'?['up','-d','--no-deps','--build',service]:action==='logs'?['logs','--tail','100',service]:['restart',service])]);
}else throw Error('Acción desconocida; usar help');
