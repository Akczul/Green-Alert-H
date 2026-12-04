import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createSeguridad} from '../../src/modules/identidad/application/seguridad.js';
import {createPasswordPolicyQueries} from '../../src/modules/identidad/application/password-policy.js';
import {PasswordPolicyError} from '../../src/modules/identidad/domain/seguridad.js';
import {createPasswordBlocklist} from '../../src/modules/identidad/adapters/outbound/passwords.js';
const make=(guaranteed)=>createSeguridad({passwords:{...createPasswordBlocklist(),mfaGuaranteed:async()=>guaranteed}});
test('Quince por defecto; ocho solo con garantía del servidor y administrador persistido',async()=>{
  const short='rUv9@kP2';
  await assert.rejects(make(false).validarNuevaPassword(short,{rol:'admin'}),PasswordPolicyError);
  await assert.rejects(make(true).validarNuevaPassword(short,{rol:'ciudadano',mfaGuaranteed:true}),PasswordPolicyError);
  await assert.rejects(make(false).validarNuevaPassword(short,{rol:'admin',mfaGuaranteed:true}),PasswordPolicyError);
  assert.equal((await make(true).validarNuevaPassword(short,{rol:'admin'})).minLength,8);
  await assert.rejects(make(true).validarNuevaPassword('rUv9@kP',{rol:'admin'}),PasswordPolicyError);
  await make(false).validarNuevaPassword('Árboles y caminos '.repeat(8));
});
test('La consulta de reset exige token aleatorio vigente y no permite consultar correos',async()=>{
  let calls=0;
  const service=createPasswordPolicyQueries({users:{findByResetToken:async()=>{calls++;return {activo:1,rol:'admin',token_reset_exp:new Date(2000)};}},
    tokens:{hash:v=>'hash:'+v},policies:make(true),clock:{now:()=>1000}});
  await assert.rejects(service.forReset('admin@example.test'),/Token/);assert.equal(calls,0);
  assert.equal((await service.forReset('a'.repeat(64))).minLength,8);
  const expired=createPasswordPolicyQueries({users:{findByResetToken:async()=>({activo:1,token_reset_exp:new Date(500)})},
    tokens:{hash:v=>v},policies:make(true),clock:{now:()=>1000}});
  await assert.rejects(expired.forReset('a'.repeat(64)),/expirado/);
});
test('Corpus SHA-256 local, variantes leet/contextuales y repetición; sin consultas remotas',()=>{
  const compromised='Clave sintética que representa un hash ya comprometido';
  const block=createPasswordBlocklist({compromisedHashes:[crypto.createHash('sha256').update(compromised).digest('hex')]});
  assert.equal(block.isBlocked(compromised.toLowerCase(),compromised),true);
  for(const value of ['p@ssw0rd2026!!!','greenalert20262026!','abcdabcdabcdabcd'])assert.equal(block.isBlocked(value),true,value);
  assert.equal(block.isBlocked('una frase distinta de nueve palabras junto al rio'),false);
  assert.throws(()=>createPasswordBlocklist({compromisedHashes:['no-es-hash']}),/inválido/);
});
