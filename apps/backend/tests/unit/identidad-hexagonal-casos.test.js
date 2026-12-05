import test from 'node:test';
import assert from 'node:assert/strict';
import {createAutenticacionSesion} from '../../src/modules/identidad/application/autenticar-sesion.js';
import {createGestionAvatar} from '../../src/modules/identidad/application/gestionar-avatar.js';
import {createMensajesCuenta} from '../../src/modules/identidad/application/mensajes-cuenta.js';
import {createAccesoLocal} from '../../src/modules/identidad/application/acceso-local.js';

const user={id_usuario:7,rol:'admin',email:'demo@example.test',activo:1};
test('MFA fallida impide consumir callback, generar refresh o persistir sesión',async()=>{
 const effects=[],error=Object.assign(new Error('MFA'),{statusCode:403});
 const session=createAutenticacionSesion({usuarios:{porId:async()=>user},mfa:{habilitada:()=>true,verificar:async()=>{effects.push('mfa');throw error;}},tokens:{crearRefresh:()=>effects.push('refresh')},sesiones:{iniciar:async()=>effects.push('sesion')},callbacks:{peek:()=>({mfaPendingUserId:7}),claim:()=>true,consume:()=>effects.push('consumo'),recordFailure:()=>effects.push('intento'),release:()=>effects.push('liberado')}});
 await assert.rejects(session.intercambiar({code:'demo',totp:'incorrecto'}),e=>e===error);
 assert.deepEqual(effects,['mfa','intento','liberado']);
 assert.deepEqual(await session.completarFederado(user,{}),{mfaPendingUserId:7});
});
test('sesión respeta orden MFA → consumo de callback → estado vigente → emisión',async()=>{
 const order=[];
 const s=createAutenticacionSesion({mfa:{habilitada:()=>true,verificar:async()=>order.push('mfa')},tokens:{crearRefresh:()=>({rawToken:'refresh-sintetico',tokenHash:'hash',expiresAt:'fecha'}),emitirAcceso:()=>{order.push('emitir');return 'jwt-sintetico';}},sesiones:{iniciar:async(_,metadata,options)=>{order.push('persistir');assert.equal(metadata.user_agent,'prueba');assert.equal(options.expectedRole,'admin');return {sid:'sintetico',ver:3,rol:'admin'};}}});
 const result=await s.emitir(user,{totp:'sintetico',metadata:{userAgent:'prueba'}},()=>order.push('consumir'));
 assert.deepEqual(order,['mfa','consumir','persistir','emitir']);assert.equal(result.user.rol,'admin');assert.equal(result.refreshToken,'refresh-sintetico');
});
test('refresh fuera del límite revoca sin rotar ni emitir nuevos tokens',async()=>{
 const effects=[];
 const s=createAutenticacionSesion({tokens:{hash:()=> 'hash'},sesiones:{leerRefresh:async()=>({session_id:'id',session_auth_version:2,auth_version:2,id_usuario:7,activo:1}),comprobarLimites:async()=>false,revocar:async()=>effects.push('revocado'),rotar:assert.fail}});
 await assert.rejects(s.renovar({refreshToken:'r'.repeat(64)}),e=>e.kind==='unauthenticated');assert.deepEqual(effects,['revocado']);
});
test('avatar conserva error SQL y compensa solo el objeto que acaba de subir',async()=>{
 const sql=Error('SQL sintético'),removed=[];
 const change=createGestionAvatar({usuarios:{actualizarAvatar:async()=>{throw sql;}},archivos:{subir:async()=>({public_id:'solo-este',secure_url:'https://example.test/avatar'}),eliminar:async x=>removed.push(x.public_id)}});
 await assert.rejects(change({actor:{sub:7},file:{}}),e=>e===sql);assert.deepEqual(removed,['solo-este']);
 await assert.rejects(change({actor:null,file:{}}),e=>e.kind==='unauthenticated');assert.equal(removed.length,1);
});
test('recuperación no enumera y persiste hash/expiración antes de entregar correo',async()=>{
 const queued=[],effects=[],at=100000;
 const c=createMensajesCuenta({usuarios:{porCorreo:async()=>({...user,password_hash:'a'.repeat(32)+':'+ 'b'.repeat(128)}),guardarReset:async(_,hash,date)=>effects.push(['persistir',hash,date.getTime()])},tokens:{reset:()=>({rawToken:'opaco-sintetico',tokenHash:'solo-hash'})},clock:{now:()=>at},correo:{recuperacion:async(_,token,minutes)=>effects.push(['entregar',token,minutes])},cola:{enqueue:fn=>{queued.push(fn);return true;}},logger:{saturacion:assert.fail}});
 const result=await c.recuperar({email:'DEMO@example.test'});assert.equal(result.data,null);assert.equal(effects.length,0);
 await queued[0]();assert.deepEqual(effects,[['persistir','solo-hash',at+1800000],['entregar','opaco-sintetico',30]]);
});
test('registro local ignora rol/nivel enviados y conserva frases largas',async()=>{
 let saved;
 const c=createAccesoLocal({users:{findByEmail:async()=>null,create:async data=>{saved=data;return 1;},findById:async()=>({rol:'ciudadano'})},policy:{validarNuevaPassword:async value=>assert.equal(value.length,90)},passwords:{hash:async()=> 'hash-sintetico'}});
 await c.registrar({nombre:'Persona',apellido:'Prueba',email:'demo@example.test',password:'x'.repeat(90),rol:'admin',nivel_admin:'global'});
 assert.equal(saved.rol,'ciudadano');assert.equal('nivel_admin' in saved,false);
});
