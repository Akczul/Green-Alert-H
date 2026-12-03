import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {createMemoryTransactions,createOidcClient} from '../../src/modules/identidad-federada/adapters/outbound/oidc-client.js';
import {federatedSubject} from '../../src/modules/identidad-federada/adapters/outbound/mysql-cuentas-federadas.js';
const tenant='11111111-2222-3333-4444-555555555555',personal='9188040d-6c67-4c5b-b112-36a304b66dad';
const template='https://login.microsoftonline.com/{tenantid}/v2.0',issuer=t=>template.replace('{tenantid}',t);
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const baseKey={...publicKey.export({format:'jwk'}),kid:'k1',alg:'RS256',use:'sig',issuer:template};
const now=1800000000;
function setup({key={},keys,claims={},metadata={},fetcher}={}){
 const requests=[];
 const fake=async(url,init={})=>{
  requests.push({url,init});
  return{ok:true,json:async()=>url.endsWith('openid-configuration')?{issuer:template,authorization_endpoint:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token_endpoint:'https://login.microsoftonline.com/common/oauth2/v2.0/token',jwks_uri:'https://login.microsoftonline.com/common/discovery/v2.0/keys',...metadata}:{keys:keys??[{...baseKey,...key}]}};
 };
 const client=createOidcClient({issuer:'https://login.microsoftonline.com/common/v2.0',clientId:'client',clientSecret:'synthetic-secret',redirectUri:'https://localhost:8443/api/auth/microsoft/callback',microsoft:true,now:()=>now*1000,fetcher:fetcher??fake});
 const payload={iss:issuer(tenant),tid:tenant,aud:'client',sub:'same-sub',nonce:'nonce',iat:now,exp:now+300,...claims};
 if(claims.iat===null)delete payload.iat;
 const token=jwt.sign(payload,privateKey,{algorithm:'RS256',keyid:'k1',noTimestamp:claims.iat===null});
 return{client,token,requests};
}
test('Microsoft common valida organización y cuenta personal con sus emisores y JWKS',async()=>{
 for(const t of [tenant,personal]){
  const {client,token}=setup({claims:{tid:t,iss:issuer(t)}});
  assert.equal((await client.verifyIdToken(token,'nonce')).iss,issuer(t));
 }
 const {client,token}=setup({key:{issuer:issuer(personal)},claims:{tid:personal,iss:issuer(personal)}});
 assert.equal((await client.verifyIdToken(token,'nonce')).tid,personal);
});
test('Microsoft rechaza tenant inválido, issuer ajeno, issuer de clave incompatible y clave no RS256',async()=>{
 for(const options of [
  {claims:{tid:'common'}},{claims:{iss:issuer(personal)}},
  {key:{issuer:issuer(personal)}},{key:{issuer:undefined}},
  {key:{use:'enc'}},{key:{alg:'RS512'}},{key:{kid:'otra-clave'}},
  {metadata:{issuer:'https://evil.test/{tenantid}/v2.0'}},
 ]){
  const {client,token}=setup(options);await assert.rejects(client.verifyIdToken(token,'nonce'),e=>e.statusCode===401);
 }
});
test('Microsoft verifica expiración, nbf, iat, audiencia múltiple y nonce sin aceptar repeticiones',async()=>{
 for(const claims of [{exp:now-121},{nbf:now+121},{iat:now+121},{iat:null},{aud:['client','otra'],azp:'otra'},{aud:'otra'},{nonce:'otra'}]){
  const {client,token}=setup({claims});await assert.rejects(client.verifyIdToken(token,'nonce'),e=>e.statusCode===401);
 }
 const {client,token}=setup({claims:{exp:now-119}});assert.ok(await client.verifyIdToken(token,'nonce'));
});
test('identidad persistida distingue emisores y sub sensibles a mayúsculas sin ambigüedad',()=>{
 const a=federatedSubject(issuer(tenant),'Same-sub');
 assert.match(a,/^oidc-sha256:[a-f0-9]{64}$/);
 assert.notEqual(a,federatedSubject(issuer(personal),'Same-sub'));
 assert.notEqual(a,federatedSubject(issuer(tenant),'same-sub'));
 assert.throws(()=>federatedSubject(undefined,'sub'),e=>e.statusCode===401);
});
test('Microsoft impide publicar secreto/verifier/offline_access y rechaza endpoints fuera del proveedor',async()=>{
 const {client,requests}=setup();
 const url=new URL(await client.authorizationUrl({state:'state',nonce:'nonce',codeChallenge:'challenge'}));
 assert.equal(url.searchParams.get('scope'),'openid email profile');
 assert.equal(url.searchParams.get('client_secret'),null);assert.equal(url.searchParams.get('code_verifier'),null);
 assert.equal(url.searchParams.get('response_type'),'code');assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 await client.exchangeCode({code:'code',codeVerifier:'verifier'}).catch(e=>assert.equal(e.statusCode,502));
 const post=requests.find(r=>r.init.method==='POST');
 assert.equal(post.init.body.get('code_verifier'),'verifier');assert.equal(post.init.body.get('client_secret'),'synthetic-secret');
 assert.equal(post.init.redirect,'error');
 for(const field of ['authorization_endpoint','token_endpoint','jwks_uri']){
  const {client:c,token}=setup({metadata:{[field]:'https://evil.test/endpoint'}});
  await assert.rejects(field==='authorization_endpoint'?c.authorizationUrl({}):field==='token_endpoint'?c.exchangeCode({code:'code'}):c.verifyIdToken(token,'nonce'),e=>e.statusCode===502);
 }
});
test('OIDC oculta errores de red sin reflejar secretos ni detalles remotos',async()=>{
 const {client}=setup({fetcher:async()=>{throw Error('synthetic-secret detalle remoto');}});
 await assert.rejects(client.authorizationUrl({}),e=>e.statusCode===502&&!e.message.includes('synthetic-secret'));
});
test('state caduca a los diez minutos y consumirlo con otro proveedor lo invalida',async()=>{
 let clock=0;const tx=createMemoryTransactions({now:()=>clock});
 const a=await tx.crear('microsoft');clock=600000;assert.equal(await tx.consumir('microsoft',a.state),null);
 const b=await tx.crear('microsoft');assert.equal(await tx.consumir('google',b.state),null);assert.equal(await tx.consumir('microsoft',b.state),null);
});
