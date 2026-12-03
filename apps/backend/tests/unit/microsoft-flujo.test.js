import test from 'node:test';import assert from 'node:assert/strict';import jwt from 'jsonwebtoken';
process.env.ADMIN_MFA_REQUIRED='true';process.env.MFA_ENCRYPTION_KEY='ab'.repeat(32);process.env.JWT_SECRET='secreto-sintetico-microsoft';
const {microsoftCallback,exchangeOAuthCallbackCode,logout}=await import('../../src/controllers/auth.controller.js');
const {inicioFederado}=await import('../../src/bootstrap/identidad-federada.js');
const {seguridad}=await import('../../src/bootstrap/seguridad.js');
const {adminMfa}=await import('../../src/bootstrap/admin-mfa.js');
const {UsuarioModel}=await import('../../src/models/usuario.model.js');
const {peekOAuthCallbackCode,clearOAuthCallbackCodes}=await import('../../src/services/oauth-callback-code.service.js');
const res=()=>({status(c){this.code=c;return this;},json(b){this.body=b;return this;},set(){},clearCookie(){},redirect(c,url){this.code=c;this.url=url;return this;}});
const req=body=>({body,headers:{},ip:'127.0.0.1',get:()=> 'test'}),next=e=>{throw e||Error('next inesperado');};
let user;
test.beforeEach(t=>{
 clearOAuthCallbackCodes();user={id_usuario:17,uuid:'synthetic',rol:'ciudadano',activo:1};
 t.mock.method(inicioFederado,'completar',async()=>user);
 t.mock.method(UsuarioModel,'findById',async()=>user);
 t.mock.method(seguridad,'iniciarSesion',async()=>({sid:'synthetic-sid',rol:user.rol,ver:0}));
 t.mock.method(adminMfa,'verify',async(u,code)=>{if(u.rol==='admin'&&code!=='123456')throw Object.assign(Error('MFA requerida'),{statusCode:403});});
});
async function callback(){const r=res();await microsoftCallback({...req({}),query:{state:'state',code:'code'},headers:{cookie:'ga_microsoft_state=state'}},r,next);assert.equal(r.code,303);return new URLSearchParams(new URL(r.url).hash.slice(1)).get('oauth_code');}
test('Microsoft ciudadano obtiene sesión local, canje único y logout revocable',async t=>{
 const code=await callback(),r=res();await exchangeOAuthCallbackCode(req({code}),r,next);
 assert.equal(r.code,200);assert.equal(jwt.verify(r.body.data.token,process.env.JWT_SECRET).rol,'ciudadano');
 const revoke=t.mock.method(seguridad,'revocarSesion',async hash=>assert.match(hash,/^[a-f0-9]{64}$/));
 const out=res();await logout(req({refreshToken:r.body.data.refreshToken}),out,next);assert.equal(out.code,200);assert.equal(revoke.mock.callCount(),1);
 const replay=res();await exchangeOAuthCallbackCode(req({code}),replay,next);assert.equal(replay.code,400);
});
test('Microsoft para administrador ya vinculado exige MFA antes de emitir sesión y conserva rol',async()=>{
 user.rol='admin';user.nivel_admin='global';const code=await callback();
 assert.deepEqual(peekOAuthCallbackCode(code),{mfaPendingUserId:17});assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
 for(const totp of [undefined,'000000'])await assert.rejects(exchangeOAuthCallbackCode(req({code,totp}),res(),next),{statusCode:403});
 assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
 const r=res();await exchangeOAuthCallbackCode(req({code,totp:'123456'}),r,next);
 assert.equal(r.code,200);assert.equal(seguridad.iniciarSesion.mock.callCount(),1);assert.equal(jwt.verify(r.body.data.token,process.env.JWT_SECRET).rol,'admin');
});
test('conflicto de identidad Microsoft termina sin crear sesión ni código de canje',async t=>{
 t.mock.method(inicioFederado,'completar',async()=>{throw Object.assign(Error('Correo existente'),{statusCode:409});});
 const r=res();await microsoftCallback({...req({}),query:{state:'state',code:'code'},headers:{cookie:'ga_microsoft_state=state'}},r,next);
 assert.equal(r.code,409);assert.equal(r.url,undefined);assert.equal(seguridad.iniciarSesion.mock.callCount(),0);
});
