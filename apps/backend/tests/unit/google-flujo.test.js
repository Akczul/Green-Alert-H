import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
process.env.ADMIN_MFA_REQUIRED = 'true';
process.env.MFA_ENCRYPTION_KEY = 'ab'.repeat(32);
process.env.JWT_SECRET = 'secreto-exclusivamente-sintetico';
process.env.GOOGLE_CLIENT_ID = 'google-sintetico';
process.env.GOOGLE_CLIENT_SECRET = 'secreto-google-sintetico';
const { googleCallback, exchangeOAuthCallbackCode, logout } = await import('../../src/controllers/auth.controller.js');
const { getOAuthClient } = await import('../../src/services/google-oauth.service.js');
const { createOAuthState, clearOAuthStates } = await import('../../src/services/oauth-state.service.js');
const { peekOAuthCallbackCode, clearOAuthCallbackCodes } = await import('../../src/services/oauth-callback-code.service.js');
const { UsuarioModel } = await import('../../src/models/usuario.model.js');
const { seguridad } = await import('../../src/bootstrap/seguridad.js');
const { adminMfa } = await import('../../src/bootstrap/admin-mfa.js');
const response = () => ({ status(c) { this.code=c; return this; }, json(b) { this.body=b; return this; }, set() {}, clearCookie() {}, redirect(c,u) { this.code=c;this.url=u;return this; } });
const request = body => ({ body, headers:{}, get:()=> 'prueba', ip:'127.0.0.1' });
const next = e => { throw e || new Error('next inesperado'); };
let user;
test.beforeEach(t => {
  clearOAuthStates();clearOAuthCallbackCodes();
  user={id_usuario:7,uuid:'uuid-sintetico',email:'cuenta@example.test',rol:'ciudadano',activo:1};
  t.mock.method(UsuarioModel,'findByGoogleId',async()=>null);
  t.mock.method(UsuarioModel,'findByEmail',async()=>null);
  t.mock.method(UsuarioModel,'findById',async()=>user);
  t.mock.method(UsuarioModel,'createFromGoogle',async data=>{assert.equal('rol' in data,false);return 7;});
  t.mock.method(UsuarioModel,'updateGoogleId',async()=>true);
  t.mock.method(UsuarioModel,'updateUltimoAcceso',async()=>true);
  t.mock.method(seguridad,'iniciarSesion',async()=>({sid:'sid-sintetico',ver:0,rol:user.rol,id_entidad:null}));
  t.mock.method(adminMfa,'verify',async(u,code)=>{if(u.rol==='admin'&&code!=='123456')throw Object.assign(new Error('MFA requerida'),{statusCode:403});});
  t.mock.method(getOAuthClient(),'getToken',async({codeVerifier})=>{assert.equal(codeVerifier,'verificador');return {tokens:{id_token:'token-doble'}};});
  t.mock.method(getOAuthClient(),'verifyIdToken',async()=>({getPayload:()=>({sub:'google-sintetico',email:user.email,email_verified:true,nonce:'nonce'})}));
});
async function callback() {
  const state=createOAuthState('google',{nonce:'nonce',codeVerifier:'verificador'}),res=response();
  await googleCallback({...request({rol:'admin'}),query:{code:'codigo',state},headers:{cookie:'ga_google_state='+state}},res,next);
  return res;
}
const localCode=res=>new URLSearchParams(new URL(res.url).hash.slice(1)).get('oauth_code');

test('alta Google crea ciudadano y código local de un uso; sesión y logout preservan sus contratos',async t=>{
  const res=await callback();assert.equal(res.code,303);
  assert.equal(UsuarioModel.createFromGoogle.mock.callCount(),1);
  const exchange=response(),code=localCode(res);
  await exchangeOAuthCallbackCode(request({code}),exchange,next);
  const claims=jwt.verify(exchange.body.data.token,process.env.JWT_SECRET);
  assert.equal(claims.rol,'ciudadano');assert.equal(claims.sid,'sid-sintetico');
  assert.equal(res.url.includes(exchange.body.data.token),false);
  const revoked=t.mock.method(seguridad,'revocarSesion',async hash=>assert.match(hash,/^[a-f0-9]{64}$/));
  const out=response();await logout(request({refreshToken:exchange.body.data.refreshToken}),out,next);assert.equal(out.code,200);assert.equal(revoked.mock.callCount(),1);
  const replay=response();await exchangeOAuthCallbackCode(request({code}),replay,next);assert.equal(replay.code,400);
});
for(const role of ['ciudadano','moderador','entidad','admin'])test('vinculación verificada conserva rol local '+role,async t=>{
  user.rol=role;t.mock.method(UsuarioModel,'findByEmail',async()=>user);
  const res=await callback();assert.equal(res.code,303);
  assert.equal(UsuarioModel.updateGoogleId.mock.callCount(),1);assert.equal(UsuarioModel.createFromGoogle.mock.callCount(),0);assert.equal(user.rol,role);
  const payload=peekOAuthCallbackCode(localCode(res));
  if(role==='admin'){assert.deepEqual(payload,{mfaPendingUserId:7});assert.equal(seguridad.iniciarSesion.mock.callCount(),0);}
  else assert.equal(jwt.verify(payload.token,process.env.JWT_SECRET).rol,role);
});
test('otra identidad Google ya vinculada no se sustituye',async t=>{
  t.mock.method(UsuarioModel,'findByEmail',async()=>({...user,google_id:'otra-identidad'}));
  const res=await callback();assert.equal(res.code,409);assert.equal(UsuarioModel.updateGoogleId.mock.callCount(),0);assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
});
test('si otra petición cambió el vínculo Google, la sesión se rechaza sin sobrescribirlo',async t=>{
  t.mock.method(UsuarioModel,'findByEmail',async()=>user);
  t.mock.method(UsuarioModel,'updateGoogleId',async()=>false);
  const res=await callback();assert.equal(res.code,409);assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
});
test('cuenta desactivada no se vincula ni crea sesión',async t=>{
  user.activo=0;t.mock.method(UsuarioModel,'findByEmail',async()=>user);
  const res=await callback();assert.equal(res.code,403);assert.equal(UsuarioModel.updateGoogleId.mock.callCount(),0);assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
});
test('correo sin verificar se rechaza antes de buscar/vincular una cuenta',async t=>{
  t.mock.method(getOAuthClient(),'verifyIdToken',async()=>({getPayload:()=>({sub:'s',email:user.email,email_verified:false,nonce:'nonce'})}));
  const res=await callback();assert.equal(res.code,401);assert.equal(UsuarioModel.findByEmail.mock.callCount(),0);
});
test('MFA administrativa no emite sesión con TOTP ausente/incorrecto y consume código solo al aprobar',async t=>{
  user.rol='admin';t.mock.method(UsuarioModel,'findByGoogleId',async()=>user);
  const res=await callback(),code=localCode(res);
  for(const totp of [undefined,'000000'])await assert.rejects(exchangeOAuthCallbackCode(request({code,totp}),response(),next),{statusCode:403});
  assert.equal(seguridad.iniciarSesion.mock.callCount(),0);assert.ok(peekOAuthCallbackCode(code));
  const approved=response();await exchangeOAuthCallbackCode(request({code,totp:'123456'}),approved,next);
  assert.equal(approved.code,200);assert.equal(seguridad.iniciarSesion.mock.callCount(),1);assert.equal(peekOAuthCallbackCode(code),null);
});

test('dos canjes concurrentes del mismo código MFA no crean dos sesiones',async t=>{
  user.rol='admin';t.mock.method(UsuarioModel,'findByGoogleId',async()=>user);
  t.mock.method(adminMfa,'verify',async()=>{await new Promise(resolve=>setTimeout(resolve,10));});
  const code=localCode(await callback()),a=response(),b=response();
  await Promise.all([exchangeOAuthCallbackCode(request({code,totp:'123456'}),a,next),exchangeOAuthCallbackCode(request({code,totp:'123457'}),b,next)]);
  assert.deepEqual([a.code,b.code].sort(),[200,400]);
  assert.equal(seguridad.iniciarSesion.mock.callCount(),1);
});

test('el código que caduca durante MFA no crea sesión',async t=>{
  user.rol='admin';t.mock.method(UsuarioModel,'findByGoogleId',async()=>user);
  const code=localCode(await callback()),clock=Date.now();
  t.mock.method(adminMfa,'verify',async()=>{t.mock.method(Date,'now',()=>clock+121000);});
  await assert.rejects(exchangeOAuthCallbackCode(request({code,totp:'123456'}),response(),next),e=>e.statusCode===400);
  assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
});

test('cinco fallos MFA invalidan el intento y el TOTP correcto posterior no crea sesión',async t=>{
  user.rol='admin';t.mock.method(UsuarioModel,'findByGoogleId',async()=>user);
  const code=localCode(await callback());
  for(let n=0;n<5;n++)await assert.rejects(exchangeOAuthCallbackCode(request({code,totp:'000000'}),response(),next),{statusCode:403});
  const res=response();await exchangeOAuthCallbackCode(request({code,totp:'123456'}),res,next);
  assert.equal(res.code,400);assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
});
