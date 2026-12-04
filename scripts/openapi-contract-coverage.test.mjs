import test from 'node:test';
import assert from 'node:assert/strict';
import {contractIssues} from './openapi-contract-coverage.mjs';
const fixture=()=>({paths:{'/items/{id}':{get:{security:[],parameters:[{name:'id',in:'path',required:true,schema:{type:'integer'}}],responses:{200:{description:'ok',content:{'application/json':{schema:{type:'object',properties:{data:{type:'array',items:{type:'integer'}}}}}}}}}}}});
test('contratos detecta eliminar esquema, tipo del payload, seguridad o parámetro requerido',()=>{
  assert.deepEqual(contractIssues(fixture()),[]);
  const a=fixture();delete a.paths['/items/{id}'].get.responses[200].content['application/json'].schema;assert.match(contractIssues(a).join(),/sin esquema/);
  const b=fixture();b.paths['/items/{id}'].get.responses[200].content['application/json'].schema.properties.data={};assert.match(contractIssues(b).join(),/data sin tipo/);
  const c=fixture();delete c.paths['/items/{id}'].get.security;assert.match(contractIssues(c).join(),/seguridad/);
  const d=fixture();d.paths['/items/{id}'].get.parameters[0].required=false;assert.match(contractIssues(d).join(),/parámetro/);
});
