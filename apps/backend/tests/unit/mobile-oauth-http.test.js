import test from'node:test';import assert from'node:assert/strict';
import{createAuthHttp}from'../../src/modules/identidad/adapters/inbound/http-auth.js';
import{FalloCaso}from'../../src/modules/comun/domain/fallo.js';
import { createMobileAuthHttp } from '../../src/modules/identidad-federada/adapters/inbound/http-mobile-oauth.js';
function response(){return {headers:{},set(v){Object.assign(this.headers,v);return this;},clearCookie(){},cookie(){},redirect(code,url){this.redirected={code,url};return this;},status(n){this.code=n;return this;},json(data){this.body=data;return this;}};}
function fixture(mobileId){let webSessions=0;const mobile={validateCallback:()=>true,complete:(id,provider,uid,state)=>{assert.equal(id,'mobile-id');assert.equal(uid,19);assert.equal(state,'provider-state');return 'co.greenalert.mobile://login#code=ONE_USE';},error:()=>null};const deps={local:{},mensajes:{},policies:{},settings:{apiPrefix:()=>'/api',development:()=>false},urls:{frontendCallback:()=> 'https://localhost:8443/auth/callback#oauth_code=WEB'},sesiones:{completarFederado:async()=>{webSessions++;return {}; }},proveedores:{googleCode:async()=>({id_usuario:19})},estado:{validate:()=>({valid:true,context:{nonce:'nonce',codeVerifier:'pkce',...(mobileId?{mobileTransactionId:mobileId}:{})}})},federado:{contexto:async()=>mobileId?{mobileTransactionId:mobileId}:null,completar:async()=>({id_usuario:19})},mobileFederation:mobile,logger:{microsoftFailure(){}}};return {http:createAuthHttp(deps),deps,mobile,webSessions:()=>webSessions};}
for(const provider of ['google','microsoft'])test('callback '+provider+' móvil no emite sesión ni usa el canje web',async()=>{const f=fixture('mobile-id'),res=response();await f.http[provider+'Callback']({query:{state:'provider-state',code:'upstream-code'},headers:{cookie:'ga_'+provider+'_state=provider-state'}},res,e=>{throw e;});assert.equal(res.redirected.url,'co.greenalert.mobile://login#code=ONE_USE');assert.equal(f.webSessions(),0);assert.equal(res.headers['Cache-Control'],'no-store');});
for(const provider of ['google','microsoft'])test('callback '+provider+' web conserva su ruta y contrato',async()=>{const f=fixture(),res=response();await f.http[provider+'Callback']({query:{state:'provider-state',code:'upstream-code'},headers:{cookie:'ga_'+provider+'_state=provider-state'}},res,e=>{throw e;});assert.equal(res.redirected.url,'https://localhost:8443/auth/callback#oauth_code=WEB');assert.equal(f.webSessions(),1);});
for(const provider of ['google','microsoft'])test('intento móvil '+provider+' expirado nunca cae al flujo web',async()=>{const f=fixture('mobile-id'),res=response();f.mobile.complete=()=>{throw new FalloCaso('validation','Intento móvil expirado.');};await f.http[provider+'Callback']({query:{state:'provider-state',code:'upstream-code'},headers:{cookie:'ga_'+provider+'_state=provider-state'}},res,e=>{throw e;});assert.equal(f.webSessions(),0);assert.equal(res.code,400);assert.equal(res.redirected,undefined);});
test('cookie del navegador equivocada impide el callback móvil',async()=>{const f=fixture('mobile-id'),res=response();await f.http.googleCallback({query:{state:'provider-state',code:'code'},headers:{cookie:'ga_google_state=otro'}},res,e=>{throw e;});assert.equal(res.code,400);assert.equal(f.webSessions(),0);assert.equal(res.redirected,undefined);});

test('un callback local guía al acceso por correo desde una IP privada sin abrir una transacción', async () => {
  let starts = 0;
  const mobile = { start: () => { starts++; return {}; } };
  const http = createMobileAuthHttp({ mobile, apiPrefix: '/api', origin: 'https://localhost:8443' });
  const next = error => { throw error; };
  for (const host of ['192.168.137.1', '10.0.0.20:8443', '172.20.0.1']) {
    const res = response();
    await http.start({ get: () => host }, res, next);
    assert.equal(res.code, 503);
    assert.match(res.body.message, /correo y contraseña/);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
  assert.equal(starts, 0);
  const local = response();
  await http.start({ get: () => 'localhost' }, local, next);
  assert.equal(local.code, 201);
  assert.equal(starts, 1);
  const deployed = createMobileAuthHttp({ mobile, apiPrefix: '/api', origin: 'https://greenalert.example' });
  const published = response();
  await deployed.start({ get: () => 'greenalert.example' }, published, next);
  assert.equal(published.code, 201);
  assert.equal(starts, 2);
});
