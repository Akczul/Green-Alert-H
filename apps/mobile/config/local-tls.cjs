const fs=require('node:fs'),{X509Certificate}=require('node:crypto');
function validateLocalCertificate(bytes,Certificate=X509Certificate,now=Date.now()){
 const text=bytes.toString('utf8');
 if(bytes.length>32768||text.includes('PRIVATE KEY')||(text.match(/BEGIN CERTIFICATE/g)||[]).length!==1)throw Error('Se admite exclusivamente un certificado público de laboratorio.');
 let cert;try{cert=new Certificate(bytes);}catch{throw Error('Certificado público de laboratorio inválido.');}
 if(!cert.ca||!cert.verify(cert.publicKey)||cert.checkHost('localhost')!=='localhost'||Date.parse(cert.validFrom)>now||Date.parse(cert.validTo)<=now)throw Error('Se requiere la CA local vigente, autofirmada y válida para localhost.');
 return cert.fingerprint256.replaceAll(':','').toLowerCase();
}
function localLanIp(apiUrl) {
 if (!apiUrl) return null;
 const { protocol, hostname } = new URL(apiUrl);
 if (protocol !== 'https:') return null;
 const parts = hostname.split('.');
 if (parts.length !== 4 || parts.some(part => !/^\d{1,3}$/.test(part))) return null;
 const [first, second] = parts.map(Number);
 return first === 10 || (first === 172 && second >= 16 && second <= 31) ||
  (first === 192 && second === 168) ? hostname : null;
}
function networkConfig(allowHttp=false,apiUrl){const lan=localLanIp(apiUrl);return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
 <base-config cleartextTrafficPermitted="${allowHttp}"><trust-anchors><certificates src="system" /></trust-anchors></base-config>
 <domain-config cleartextTrafficPermitted="false">
  <domain includeSubdomains="false">localhost</domain>
  ${lan ? `<domain includeSubdomains="false">${lan}</domain>` : ''}
  <trust-anchors><certificates src="system" /><certificates src="@raw/greenalert_local_ca" /></trust-anchors>
 </domain-config>
</network-security-config>
`;}
module.exports={validateLocalCertificate,networkConfig,read:filename=>{const bytes=fs.readFileSync(filename);validateLocalCertificate(bytes);return bytes;}};
