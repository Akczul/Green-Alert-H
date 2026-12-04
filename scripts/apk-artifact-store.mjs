// Publica el artefacto LOCAL solo después de validar staging; la firma es de evaluación.
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {assertCleanMobile,mobileTree,signingCertificateSha256,validateApk} from './apk-provenance.mjs';
export function storeApkArtifacts(root,staging,metadata) {
  assertCleanMobile(root);
  if(mobileTree(root)!==metadata.mobileSourceTree)throw Error('El artefacto no corresponde al árbol móvil actual');
  const bytes=readFileSync(path.join(staging,'greenalert.apk'));
  const sha256=createHash('sha256').update(bytes).digest('hex');
  const inspection=readFileSync(path.join(staging,'contenido.txt'),'utf8');
  const signature=readFileSync(path.join(staging,'firma.txt'),'utf8');
  const nativeAbis=[...(inspection.match(/^native-code: (.+)$/m)?.[1]||'').matchAll(/'([^']+)'/g)].map(x=>x[1]);
  if(nativeAbis.sort().join(',')!==metadata.abis.split(',').sort().join(','))throw Error('ABI inesperada');
  if(!signingCertificateSha256(signature)||!inspection.includes('assets/index.android.bundle')||!inspection.includes("package: name='co.greenalert.mobile'"))throw Error('APK sin firma/paquete/bundle acreditados');
  const dest=path.join(root,'.local/apk');mkdirSync(dest,{recursive:true});
  if(existsSync(path.join(dest,'greenalert.apk'))){
    const old=createHash('sha256').update(readFileSync(path.join(dest,'greenalert.apk'))).digest('hex');
    const backup=path.join(root,'.local/apk-previous',old.slice(0,16));mkdirSync(backup,{recursive:true});
    for(const file of readdirSync(dest))if(/^(greenalert\.apk(?:\.sha256)?|apk\.json|firma\.txt|contenido\.txt)$/.test(file))copyFileSync(path.join(dest,file),path.join(backup,file));
  }
  for(const file of ['greenalert.apk','firma.txt','contenido.txt'])copyFileSync(path.join(staging,file),path.join(dest,file));
  writeFileSync(path.join(dest,'greenalert.apk.sha256'),`${sha256}  greenalert.apk\n`);
  const evidence={...metadata,exists:true,path:'.local/apk/greenalert.apk',sha256,bytes:bytes.length,nativeAbis,
    mobileSourcesDirty:false,certificateSha256:signingCertificateSha256(signature),builtAt:new Date().toISOString(),
    signing:'debug (evaluación; no producción)',distribution:'evaluacion-debug',productionReady:false,
    builder:'apps/mobile/docker/apk.Dockerfile; docker run acotado'};
  validateApk(root,evidence);
  const text=JSON.stringify(evidence,null,2)+'\n';writeFileSync(path.join(dest,'apk.json'),text);
  mkdirSync(path.join(root,'.local/integracion'),{recursive:true});writeFileSync(path.join(root,'.local/integracion/apk.json'),text);
  return evidence;
}
