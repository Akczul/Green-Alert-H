// Reutiliza contratos históricos independientes, no genera respuestas desde la implementación nueva.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(new URL('../apps/backend/package.json',import.meta.url));
const YAML=require('yaml'),Ajv=require('ajv');
const spec=YAML.parse(readFileSync(new URL('../apps/backend/docs/openapi.yaml',import.meta.url),'utf8'));
const ajv=new Ajv({strict:false,validateFormats:false,allErrors:true});
const resolve=node=>node?.$ref ? node.$ref.slice(2).split('/').reduce((o,k)=>o[k],spec) : node;
let count=0;const failures=[];
for(const name of ['reportes-lectura','reportes-creacion']){
 const fixtures=JSON.parse(readFileSync(new URL('../apps/backend/tests/fixtures/'+name+'/contrato.json',import.meta.url),'utf8'));
 for(const c of fixtures.cases){
  let route=name==='reportes-creacion'?'/reportes':c.url.split('?')[0].replace(/\/\d+$/,'/{id}');
  if(!spec.paths[route]&&route.startsWith('/reportes/'))route='/reportes/{id}';
  const op=spec.paths[route]?.[name==='reportes-creacion'?'post':'get'];
  const response=resolve(op?.responses[c.status] ?? op?.responses.default);
  const schema=response?.content?.['application/json']?.schema;
  if(!schema){failures.push({name:c.name,route,status:c.status,error:'Respuesta no documentada'});continue;}
  const validate=ajv.compile({...schema,components:spec.components});
  if(!validate(c.body))failures.push({name:c.name,route,status:c.status,errors:validate.errors?.map(e=>({path:e.instancePath,message:e.message}))});
  count++;
 }
}
console.log(JSON.stringify({independentHistoricalContracts:count,failures}));
if(failures.length)process.exitCode=1;
