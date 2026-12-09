// Compila la APK de evaluación dentro de Linux (Docker) para evitar el límite Win32 de rutas.
// Uso: EXPO_PUBLIC_API_URL=http://IP_LAN:8080/api EXPO_PUBLIC_ALLOW_HTTP=true node scripts/build-apk-docker.mjs
// La URL es solo el valor inicial: la app permite cambiar el servidor antes de iniciar sesión.
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {createRequire} from 'node:module';
import { assertCleanMobile, gitAt, mobileTree, signingCertificateSha256, validateApk } from './apk-provenance.mjs';
import { apkBuildPlan } from './apk-build-plan.mjs';
import {assertApkBuildHealth} from './apk-maintenance-policy.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
assertCleanMobile(root);
const sourceTree = mobileTree(root);
const localTlsTrust=process.env.GREENALERT_LOCAL_TLS_TRUST==='true';
let localTlsCertificateSha256=null,localTlsCertificateFileSha256=null;
if(localTlsTrust){
  const bytes=readFileSync(path.join(root,'.local/tls/tls.crt'));
  const {validateLocalCertificate}=createRequire(import.meta.url)('../apps/mobile/config/local-tls.cjs');
  localTlsCertificateSha256=validateLocalCertificate(bytes);
  localTlsCertificateFileSha256=createHash('sha256').update(bytes).digest('hex');
  writeFileSync(path.join(root,'apps/mobile/local-tls.crt'),bytes);
}
const googleServicesPath=path.join(root,'apps/mobile/google-services.json');
const publicAndroidConfigSha256=existsSync(googleServicesPath)?createHash('sha256').update(readFileSync(googleServicesPath)).digest('hex'):null;
const commit = gitAt(root, ['rev-parse', 'HEAD']);
const api = process.env.EXPO_PUBLIC_API_URL;
if (!api) throw new Error('Define EXPO_PUBLIC_API_URL (URL accesible desde el teléfono).');
const allowHttp = process.env.EXPO_PUBLIC_ALLOW_HTTP === 'true' ? 'true' : 'false';
// La configuración pública tampoco puede incrustar credenciales o tokens.
const initialUrl = new URL(api);
if (!['https:','http:'].includes(initialUrl.protocol) || !initialUrl.hostname ||
    initialUrl.username || initialUrl.password || initialUrl.search || initialUrl.hash ||
    (initialUrl.protocol === 'http:' && allowHttp !== 'true'))
  throw Error('API pública inválida: exige HTTPS o perfil HTTP explícito, sin credenciales, query ni fragmento.');
const abis = process.env.GREENALERT_ANDROID_ABIS || 'arm64-v8a';
if (!/^(arm64-v8a|x86_64|armeabi-v7a|x86)(,(arm64-v8a|x86_64|armeabi-v7a|x86))*$/.test(abis)) throw new Error('Arquitecturas Android inválidas.');
// Hash SHA-256 del ZIP oficial commandlinetools-linux-15859902_latest.zip (comprobado al descargarlo).
const toolsSha = '4e4c464f145a7512b57d088ac6c278c03c9eea610886b35a5e0804e74eedf583';
const dest = '.local/apk';
// Reservar recursos con el stack completo ya operativo, no solo con las apps en reinicio.
const compose=['compose','-p','ga-android-20261125223033','--env-file','.env.integracion','-f','compose.datos.yml','-f','compose.apps.yml'];
const maintenance=assertApkBuildHealth(root,compose);
const probe='const fs=require("node:fs"),os=require("node:os");const m=fs.readFileSync("/proc/meminfo","utf8"),s=fs.readFileSync("/proc/self/status","utf8");console.log(JSON.stringify({availableMiB:Number(m.match(/MemAvailable:\\s+(\\d+)/)[1])/1024,cpuCount:os.cpus().length,cpusAllowed:s.match(/Cpus_allowed_list:\\s+([^\\n]+)/)[1].trim()}));';
const getResources=()=>JSON.parse(execFileSync('docker',[...compose,'exec','-T','backend-prod','node','-e',probe],{cwd:root,encoding:'utf8',windowsHide:true,timeout:15000}));
let resources=getResources();
let plan=apkBuildPlan({...resources,workers:Number(process.env.APK_CPU_WORKERS||2),memoryMiB:Number(process.env.APK_MEMORY_MIB||3072)});
const runId=`ga-apk-${sourceTree.slice(0,10)}-${Date.now()}`;
const staging=path.join(root,'.local/apk-staging',runId);mkdirSync(staging,{recursive:true});
const image=`greenalert-apk-prepare-local:${sourceTree.slice(0,16)}`;
const args = ['build', '-f', 'apps/mobile/docker/apk.Dockerfile', '--target', 'prepare', '--progress', 'plain',
  '--build-arg', `CMDLINE_TOOLS_SHA256=${toolsSha}`,
  '--build-arg', `EXPO_PUBLIC_API_URL=${api}`,
  '--build-arg', `EXPO_PUBLIC_ALLOW_HTTP=${allowHttp}`,
  '--build-arg', `GREENALERT_LOCAL_TLS_TRUST=${localTlsTrust}`,
  '--build-arg', `ANDROID_ABIS=${abis}`,
  '-t',image,'apps/mobile'];
const result = spawnSync('docker', args, { cwd: root, stdio: 'inherit', windowsHide: true });
if (result.status !== 0) process.exit(result.status ?? 1);
resources=getResources();plan=apkBuildPlan({...resources,workers:plan.workers,memoryMiB:plan.memoryMiB});
// Caché Linux independiente de datos productivos; nunca se elimina con limpiezas globales.
const nativeFiles=['package.json','package-lock.json','app.config.js','config/native-push.cjs','config/local-tls.cjs','docker/apk.Dockerfile','docker/compile-apk.sh',...readdirSync(path.join(root,'apps/mobile/plugins')).map(file=>'plugins/'+file),...(publicAndroidConfigSha256?['google-services.json']:[]),...(localTlsTrust?['local-tls.crt']:[])];
const nativeSettings = JSON.stringify({ api, allowHttp, localTlsTrust, abis });
const nativeKey = createHash('sha256')
  .update(nativeSettings)
  .update(Buffer.concat(nativeFiles.map(file => readFileSync(path.join(root, 'apps/mobile', file)))))
  .digest('hex').slice(0, 16);
const runArgs=['run','--name',runId,'--label','greenalert.apk.build=true','--init',...plan.args,
  '-e','ANDROID_ABIS='+abis,'-e','APK_NATIVE_JOBS='+plan.nativeJobs,'-e','CMAKE_BUILD_PARALLEL_LEVEL=1',
  '--mount','type=volume,source=greenalert_apk_gradle_v1,target=/gradle',
  '--mount',`type=volume,source=greenalert_apk_native_${nativeKey},target=/src/android`,image];
console.log(JSON.stringify({build:runId,limits:plan,availableBeforeMiB:resources.availableMiB}));
const native=spawnSync('docker',runArgs,{cwd:root,stdio:'inherit',windowsHide:true,timeout:45*60*1000});
if(native.error?.code==='ETIMEDOUT') spawnSync('docker',['stop','--time','20',runId],{cwd:root,windowsHide:true,timeout:30000});
const state=JSON.parse(execFileSync('docker',['inspect','--format','{{json .State}}',runId],{encoding:'utf8',windowsHide:true,timeout:15000}));
spawnSync('docker',['cp',runId+':/out/.',staging],{cwd:root,stdio:'inherit',windowsHide:true,timeout:30000});
const execution={runId,limits:plan,exitCode:state.ExitCode,oomKilled:state.OOMKilled,timedOut:native.error?.code==='ETIMEDOUT',finishedAt:new Date().toISOString()};
writeFileSync(path.join(staging,'execution.json'),JSON.stringify(execution,null,2));
if(native.status!==0 || state.OOMKilled) throw Error(`Compilación acotada fallida; exit=${state.ExitCode}, OOM=${state.OOMKilled}. Revisar execution.json sin tocar servicios/volúmenes.`);
assertCleanMobile(root);
if(mobileTree(root)!==sourceTree)throw Error('Las fuentes cambiaron durante la compilación; el artefacto queda en staging.');
// Conservar artefacto anterior y no reemplazarlo hasta terminar la compilación/procedencia.
if(existsSync(path.join(root,dest,'greenalert.apk'))){
  const previousHash=createHash('sha256').update(readFileSync(path.join(root,dest,'greenalert.apk'))).digest('hex');
  const backup=path.join(root,'.local/apk-previous',previousHash.slice(0,16));mkdirSync(backup,{recursive:true});
  for(const file of readdirSync(path.join(root,dest))) if(/^(greenalert\.apk(?:\.sha256)?|apk\.json|firma\.txt|contenido\.txt)$/.test(file)) copyFileSync(path.join(root,dest,file),path.join(backup,file));
}
mkdirSync(path.join(root,dest),{recursive:true});
for(const file of ['greenalert.apk','firma.txt','contenido.txt'])copyFileSync(path.join(staging,file),path.join(root,dest,file));
const apk = new URL(`../${dest}/greenalert.apk`, import.meta.url);
if (!existsSync(apk)) throw new Error('La compilación terminó sin APK.');
const sha256 = createHash('sha256').update(readFileSync(apk)).digest('hex');
// Sidecar relativo para que sha256sum -c funcione también en la carpeta de entrega.
writeFileSync(new URL(`../${dest}/greenalert.apk.sha256`, import.meta.url), `${sha256}  greenalert.apk\n`);
const inspection = readFileSync(new URL(`../${dest}/contenido.txt`, import.meta.url), 'utf8');
const nativeAbis = [...(inspection.match(/^native-code: (.+)$/m)?.[1] || '').matchAll(/'([^']+)'/g)].map(x => x[1]);
if (nativeAbis.sort().join(',') !== abis.split(',').sort().join(','))
  throw new Error('Las ABI de la APK no coinciden con las solicitadas.');
const signature = readFileSync(new URL(`../${dest}/firma.txt`, import.meta.url), 'utf8');
assertCleanMobile(root);
if (mobileTree(root) !== sourceTree) throw new Error('Las fuentes cambiaron durante la compilación.');
const evidence = {
  maintenance,localTlsTrust,localTlsCertificateSha256,localTlsCertificateFileSha256,
  publicAndroidConfigSha256,
  exists: true, path: `${dest}/greenalert.apk`, sha256, commit, mobileSourcesDirty: false,
  mobileSourceTree: sourceTree,
  bytes: readFileSync(apk).length, nativeAbis,
  certificateSha256: signingCertificateSha256(signature),
  abis, initialApiUrl: api, allowHttp: allowHttp === 'true', builtAt: new Date().toISOString(),
  signing: 'debug (solo evaluación; no es distribución de producción)', builder: 'apps/mobile/docker/apk.Dockerfile (Linux)',
  distribution:'evaluacion-debug',productionReady:false,execution,
};
validateApk(root, evidence);
const manifest = JSON.stringify(evidence, null, 2) + '\n';
writeFileSync(new URL(`../${dest}/apk.json`, import.meta.url), manifest);
// Manifiesto que consumen build-academic.mjs y package-delivery.mjs (verifican el hash antes de copiar).
mkdirSync(new URL('../.local/integracion/', import.meta.url), { recursive: true });
writeFileSync(new URL('../.local/integracion/apk.json', import.meta.url), manifest);
console.log(`APK: ${dest}/greenalert.apk\nSHA-256: ${sha256}`);
