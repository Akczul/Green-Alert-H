// Recupera un build propio después de un cierre del cliente; no recompila ni altera servicios.
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {assertCleanMobile,gitAt,mobileTree} from './apk-provenance.mjs';
import {storeApkArtifacts} from './apk-artifact-store.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const id=process.argv[2];if(!/^ga-apk-[a-f0-9]{10}-\d+$/.test(id||''))throw Error('Indicar ID de build GreenAlert válido');
const docker=args=>execFileSync('docker',args,{cwd:root,encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8e6}).trim();
assertCleanMobile(root);
const info=JSON.parse(docker(['inspect',id]))[0];
if(info.Config.Labels?.['greenalert.apk.build']!=='true')throw Error('Contenedor ajeno; no se modifica');
const sourceTree=mobileTree(root);
const files=gitAt(root,['ls-files','--','apps/mobile']).split(/\r?\n/).map(p=>p.slice('apps/mobile/'.length));
const program='const fs=require("node:fs"),c=require("node:crypto");console.log(JSON.stringify(Object.fromEntries('+JSON.stringify(files)+'.map(p=>[p,c.createHash("sha256").update(fs.readFileSync("/src/"+p)).digest("hex")]))));';
const hashes=JSON.parse(docker(['run','--rm','--pull','never','--network','none','--memory','128m','--cpus','0.25','--entrypoint','node',info.Image,'-e',program]));
for(const file of files)if(hashes[file]!==createHash('sha256').update(readFileSync(path.join(root,'apps/mobile',file))).digest('hex'))throw Error('Las fuentes del build difieren: '+file);
if(info.State.Running){
  const waited=spawnSync('docker',['logs','--follow','--tail','10',id],{cwd:root,stdio:'inherit',windowsHide:true,timeout:45*60*1000});
  if(waited.error?.code==='ETIMEDOUT')throw Error('Build sigue activo; reanudar después. No se eliminó el contenedor.');
}
const state=JSON.parse(docker(['inspect','--format','{{json .State}}',id]));
const staging=path.join(root,'.local/apk-staging',id);mkdirSync(staging,{recursive:true});
docker(['cp',id+':/out/.',staging]);
const execution={runId:id,exitCode:state.ExitCode,oomKilled:state.OOMKilled,memoryBytes:info.HostConfig.Memory,nanoCpus:info.HostConfig.NanoCpus,resumed:true,sourceFilesVerified:files.length};
writeFileSync(path.join(staging,'execution.json'),JSON.stringify(execution,null,2));
if(state.ExitCode!==0||state.OOMKilled)throw Error('Build fallido; revisar métricas en staging, no se reemplazó APK anterior');
const env=Object.fromEntries(info.Config.Env.map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)];}));
const result=storeApkArtifacts(root,staging,{mobileSourceTree:sourceTree,commit:gitAt(root,['rev-parse','HEAD']),
  abis:env.ANDROID_ABIS||'arm64-v8a',initialApiUrl:env.EXPO_PUBLIC_API_URL,allowHttp:env.EXPO_PUBLIC_ALLOW_HTTP==='true',execution});
console.log(JSON.stringify({sha256:result.sha256,bytes:result.bytes,signing:result.signing,sourceFilesVerified:files.length}));
