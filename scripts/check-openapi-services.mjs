// Contraste de las tres APIs, sin ejecutar cálculos ni mutaciones.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';import {contractIssues} from './openapi-contract-coverage.mjs';
const require=createRequire(new URL('../apps/backend/package.json',import.meta.url));const parser=require('@apidevtools/swagger-parser'),Ajv=require('ajv/dist/2020.js');
execFileSync(process.execPath,['scripts/check-openapi-local.mjs'],{stdio:'inherit'});
const rows=[];
for(const app of ['analytics','events']){
 const spec=JSON.parse(fs.readFileSync('apps/'+app+'/evidence/openapi.json'));await parser.validate(structuredClone(spec),{resolve:{external:false}});assert.deepEqual(contractIssues(spec),[]);
 const source=fs.readFileSync(app==='analytics'?'apps/analytics/greenalert_analytics/main.py':'apps/events/src/main/java/org/greenalert/events/api/EventController.java','utf8');
 const implemented=app==='analytics'?[...source.matchAll(/@app\.(get|post)\("([^"]+)"/g)].map(m=>m[1]+' '+m[2]):[...source.matchAll(/@(Get|Post)Mapping\("([^"]+)"/g)].map(m=>m[1].toLowerCase()+' /api/v1'+m[2]);
 const operations=Object.entries(spec.paths).flatMap(([p,item])=>Object.entries(item).filter(([,op])=>op.responses).map(([m])=>m+' '+p));assert.deepEqual(operations.sort(),implemented.sort());
 const ajv=new Ajv({strict:false,validateFormats:false});ajv.addSchema({$id:'urn:greenalert:'+app,components:spec.components});let examples=0;
 const validateMedia=media=>{if(!media||!('example'in media))return;const schema=JSON.parse(JSON.stringify(media.schema).replaceAll('#/components/','urn:greenalert:'+app+'#/components/'));const v=ajv.compile(schema);assert.ok(v(media.example),JSON.stringify(v.errors));examples++;};
 for(const [path,item]of Object.entries(spec.paths))for(const op of Object.values(item))if(op.responses){
  if(app==='events')assert.deepEqual(op.security,[{[path.includes('/reconciliation/')?'reconciliation':'service']:[]}]);
  else if(path!=='/health/live')assert.deepEqual(op.security,[{HTTPBearer:[]}]);
  Object.values(op.requestBody?.content||{}).forEach(validateMedia);for(const r of Object.values(op.responses))Object.values(r.content||{}).forEach(validateMedia);
 }
 rows.push({app,operations:operations.length,examplesValidated:examples,parity:true,schemasValidated:true});
}
const prior=fs.existsSync('docs/evidencias/fase3-openapi.json')?JSON.parse(fs.readFileSync('docs/evidencias/fase3-openapi.json')):{};
const result={...prior,checkedAt:new Date().toISOString(),expressOperations:98,services:rows,limit:'Contraste estructural, ejemplos sintéticos y rutas reales; no ejecuta entrenamiento ni prueba recepción SMTP.'};fs.mkdirSync('docs/evidencias',{recursive:true});fs.writeFileSync('docs/evidencias/fase3-openapi.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
