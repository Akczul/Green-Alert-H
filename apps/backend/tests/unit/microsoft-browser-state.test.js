import test from 'node:test';
import assert from 'node:assert/strict';
import { inicioFederado } from '../../src/bootstrap/identidad-federada.js';
import { getMicrosoftAuthUrl,microsoftCallback } from '../../src/controllers/auth.controller.js';
const response=()=>({cookie(name,value,options){this.bound={name,value,options};},clearCookie(name,options){this.cleared={name,options};},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
test('Microsoft vincula state a cookie Secure/HttpOnly/SameSite=Lax del callback',async t=>{
  t.mock.method(inicioFederado,'iniciar',async()=>({url:'https://login.example.test/authorize?state=intento'}));
  const res=response();await getMicrosoftAuthUrl({},res,()=>assert.fail());
  assert.equal(res.code,200);assert.equal(res.bound.name,'ga_microsoft_state');assert.equal(res.bound.value,'intento');
  assert.equal(res.bound.options.secure,true);assert.equal(res.bound.options.httpOnly,true);assert.equal(res.bound.options.sameSite,'lax');assert.match(res.bound.options.path,/\/auth\/microsoft\/callback$/);
});
test('state robado sin cookie o de otro navegador no llega al proveedor',async t=>{
  const complete=t.mock.method(inicioFederado,'completar',async()=>assert.fail());
  for(const cookie of ['', 'ga_microsoft_state=otro']){
    const res=response();await microsoftCallback({query:{code:'code',state:'intento'},headers:{cookie}},res,()=>assert.fail());assert.equal(res.code,400);
  }
  assert.equal(complete.mock.callCount(),0);
});
test('Microsoft consume cancelación vinculada sin exponer error_description',async t=>{
  const cancel=t.mock.method(inicioFederado,'cancelar',async(provider,state)=>{assert.equal(provider,'microsoft');assert.equal(state,'intento');});
  const res=response();await microsoftCallback({query:{state:'intento',error:'access_denied',error_description:'detalle remoto privado'},headers:{cookie:'ga_microsoft_state=intento'}},res,()=>assert.fail());
  assert.equal(res.code,400);assert.equal(cancel.mock.callCount(),1);assert.ok(res.cleared);assert.equal(res.body.message.includes('privado'),false);
});
test('cookie válida deja pasar la respuesta al caso de uso OIDC y se retira',async t=>{
  const complete=t.mock.method(inicioFederado,'completar',async()=>{throw Object.assign(new Error('Token rechazado'),{statusCode:401});});
  const res=response();await microsoftCallback({query:{state:'intento',code:'code'},headers:{cookie:'ga_microsoft_state=intento'}},res,()=>assert.fail());
  assert.equal(complete.mock.callCount(),1);assert.equal(res.code,401);assert.ok(res.cleared);
});
test('Microsoft distingue fallos del proveedor de una cancelación sin emitir sesión ni reflejar detalles',async t=>{
  const cancel=t.mock.method(inicioFederado,'cancelar',async(provider,state)=>{assert.equal(provider,'microsoft');assert.equal(state,'intento');});
  const complete=t.mock.method(inicioFederado,'completar',async()=>assert.fail('Un error del proveedor no es una identidad autenticada.'));
  const log=t.mock.method(console,'warn',()=>{});
  for(const error of ['server_error','temporarily_unavailable']){
    const res=response();
    await microsoftCallback({query:{state:'intento',error,error_description:'dato-privado-remoto',code:'codigo-privado'},headers:{cookie:'ga_microsoft_state=intento'}},res,()=>assert.fail());
    assert.equal(res.code,400);assert.match(res.body.message,/error del proveedor/);assert.match(res.body.message,/Iniciar sesión/);
    assert.doesNotMatch(JSON.stringify(res.body),/dato-privado|codigo-privado|canceló/);assert.ok(res.cleared);
  }
  assert.equal(cancel.mock.callCount(),2);assert.equal(complete.mock.callCount(),0);
  assert.equal(log.mock.callCount(),2);for(const call of log.mock.calls)assert.doesNotMatch(call.arguments.join(' '),/dato-privado|codigo-privado|intento/);
});
