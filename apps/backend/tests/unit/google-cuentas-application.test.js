import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createResolverCuentaGoogle } from '../../src/modules/identidad-federada/application/resolver-cuenta-google.js';
test('aplicación Google rechaza desactivación normalizada y borrado lógico antes de vincular',async()=>{
  for(const state of [{activo:'0'},{activo:1,deleted_at:new Date()}]){
    const resolver=createResolverCuentaGoogle({cuentas:{porGoogle:async()=>null,porCorreo:async()=>({id_usuario:7,...state}),vincularSiDisponible:async()=>assert.fail()}});
    await assert.rejects(resolver({googleId:'g',email:'x@example.test'}),{statusCode:403});
  }
});
test('aplicación Google envía solo campos de perfil a crearCiudadano y nunca acepta privilegios del proveedor',async()=>{
  const resolver=createResolverCuentaGoogle({cuentas:{porGoogle:async()=>null,porCorreo:async()=>null,crearCiudadano:async data=>{assert.equal('rol'in data,false);assert.equal('nivel_admin'in data,false);return 7;},porId:async()=>({id_usuario:7,rol:'ciudadano',activo:1})}});
  assert.equal((await resolver({googleId:'g',email:'x@example.test',rol:'admin',nivel_admin:'global'})).rol,'ciudadano');
});
test('caso de uso Google permanece independiente de modelos, SDK, Express y entorno',async()=>{
  const src=await readFile(new URL('../../src/modules/identidad-federada/application/resolver-cuenta-google.js',import.meta.url),'utf8');
  assert.doesNotMatch(src,/models\/|process\.env|from ['"](?:express|mysql2|google-auth-library|.*bootstrap)/);
});
