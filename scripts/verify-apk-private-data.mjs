// Comprueba el bundle descomprimido contra secretos locales sin enviarlos al contenedor ni imprimirlos.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import path from 'node:path';
import {validateApk} from './apk-provenance.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(new URL('../apps/backend/package.json',import.meta.url));
const dotenv=require('dotenv');
const manifest=JSON.parse(readFileSync(path.join(root,'.local/apk/apk.json'),'utf8'));
validateApk(root,manifest);
const id=manifest.execution?.runId;if(!/^ga-apk-[a-f0-9]{10}-\d+$/.test(id||''))throw Error('Falta el contenedor de compilación verificado');
const info=JSON.parse(execFileSync('docker',['inspect',id],{encoding:'utf8',windowsHide:true}))[0];
if(info.Config.Labels?.['greenalert.apk.build']!=='true')throw Error('Contenedor ajeno');
const listing=readFileSync(path.join(root,'.local/apk/contenido.txt'),'utf8');
if(/\s(?:[^\r\n]*\/)?(?:\.env(?:\.[^\s]*)?|[^\s]+\.(?:jks|keystore|p12|pfx)|mfa-admin\.json|credenciales\.json|[^\s]*service-account[^\s]*)\s*$/im.test(listing))throw Error('Archivo privado dentro de APK');
const bundle=execFileSync('docker',['run','--rm','--pull','never','--network','none','--cpus','0.25','--memory','128m',
  '--mount',`type=bind,source=${path.join(root,'.local/apk')},target=/artifact,readonly`,
  '--entrypoint','unzip',info.Image,'-p','/artifact/greenalert.apk','assets/index.android.bundle'],{windowsHide:true,maxBuffer:128*1024*1024,timeout:60000});
const secrets=[];
for(const file of ['.env.integracion','apps/backend/.env']){
  let env;try{env=dotenv.parse(readFileSync(path.join(root,file)));}catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const [name,value]of Object.entries(env))if(/PASS|SECRET|TOKEN|ENCRYPTION|PRIVATE_KEY|SERVICE_ACCOUNT/.test(name)&&value.length>=16){
    secrets.push([name,value]);
    if(name==='FIREBASE_SERVICE_ACCOUNT_JSON'){const key=JSON.parse(value).private_key;secrets.push(['FIREBASE_PEM',key],['FIREBASE_PEM_ESCAPED',key.replaceAll('\n','\\n')]);}
  }
}
const findings=secrets.filter(([,value])=>bundle.includes(Buffer.from(value))).map(([name])=>name);
const result={checkedAt:new Date().toISOString(),apkSha256:manifest.sha256,bundleBytes:bundle.length,checkedConfiguredValues:secrets.length,
  findings,privateArtifactNamesAbsent:true,scope:'Bundle extraído, valores secretos configurados y tipos de archivo privados; no prueba ausencia de cualquier secreto hipotético.'};
writeFileSync(path.join(root,'.local/apk/secret-check.json'),JSON.stringify(result,null,2));
if(findings.length)throw Error('Se detectó un secreto configurado; no publicar la APK');
console.log(JSON.stringify(result));
