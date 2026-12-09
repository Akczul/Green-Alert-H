const {validateLocalCertificate,networkConfig}=require('../config/local-tls.cjs');
const bytes=Buffer.from('-----BEGIN CERTIFICATE-----\nsynthetic\n-----END CERTIFICATE-----');
const Certificate=function(){return {ca:true,verify:()=>true,checkHost:()=> 'localhost',publicKey:{},validFrom:'2026-01-01',validTo:'2028-01-01',fingerprint256:'AA:BB'};};
test('certificado de evaluación exige validez, firma, CA y hostname sin admitir claves privadas',()=>{expect(validateLocalCertificate(bytes,Certificate,Date.parse('2027-01-01'))).toBe('aabb');expect(()=>validateLocalCertificate(Buffer.from('PRIVATE KEY'),Certificate)).toThrow();expect(()=>validateLocalCertificate(bytes,Certificate,Date.parse('2029-01-01'))).toThrow();for(const override of [{ca:false},{verify:()=>false},{checkHost:()=>undefined}])expect(()=>validateLocalCertificate(bytes,function(){return {...new Certificate(),...override};},Date.parse('2027-01-01'))).toThrow();});
test('confianza adicional limitada a localhost, sin user CAs globales ni subdominios',()=>{const xml=networkConfig(false);expect(xml).toContain('<domain includeSubdomains="false">localhost</domain>');expect(xml).toContain('src="@raw/greenalert_local_ca"');expect(xml).not.toContain('src="user"');expect(xml.match(/cleartextTrafficPermitted="false"/g)).toHaveLength(2);expect(networkConfig(true)).toContain('<base-config cleartextTrafficPermitted="true">');});

test('la CA local se añade solo a la IP privada HTTPS exacta del perfil', () => {
  const lan = networkConfig(false, 'https://192.168.137.1:8443/api');
  expect(lan).toContain('<domain includeSubdomains="false">192.168.137.1</domain>');
  expect(lan).toContain('<domain includeSubdomains="false">localhost</domain>');
  for (const url of ['http://192.168.137.1:8080/api', 'https://8.8.8.8/api', 'https://example.test/api']) {
    expect(networkConfig(false, url)).not.toContain(new URL(url).hostname);
  }
});
