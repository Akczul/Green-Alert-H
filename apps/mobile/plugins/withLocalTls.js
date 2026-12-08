const fs=require('node:fs'),path=require('node:path');
const {withAndroidManifest,withDangerousMod}=require('expo/config-plugins');
const {read,networkConfig}=require('../config/local-tls.cjs');
// Perfil local explícito: conserva validación TLS y limita la confianza adicional a localhost.
module.exports=function withLocalTls(config,{enabled=false,allowHttp=false}={}){
 if(!enabled)return config;
 config=withAndroidManifest(config,result=>{result.modResults.manifest.application[0].$['android:networkSecurityConfig']='@xml/greenalert_network_security';return result;});
 return withDangerousMod(config,['android',async result=>{
  const cert=read(path.join(result.modRequest.projectRoot,'local-tls.crt'));
  const res=path.join(result.modRequest.platformProjectRoot,'app/src/main/res');
  for(const dir of ['raw','xml'])fs.mkdirSync(path.join(res,dir),{recursive:true});
  fs.writeFileSync(path.join(res,'raw/greenalert_local_ca.crt'),cert);
  fs.writeFileSync(path.join(res,'xml/greenalert_network_security.xml'),networkConfig(allowHttp));
  return result;
 }]);
};
