// Sincroniza contratos del ML vigente; no entrena, consulta datos ni cambia algoritmos.
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../apps/backend/package.json',import.meta.url));
const YAML=require('yaml');
const input=process.argv[2]||'.local/cierre-h/analytics-openapi.json';
const analytics=JSON.parse((await fs.readFile(input,'utf8')).replace(/^\uFEFF/,''));
const file=new URL('../apps/backend/docs/openapi.yaml',import.meta.url);
const document=YAML.parseDocument(await fs.readFile(file,'utf8'));
function compatible(value){
  if(Array.isArray(value))return value.map(compatible);
  if(!value||typeof value!=='object')return value;
  const out=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,compatible(v)]));
  if(out.$ref)out.$ref=out.$ref.replace('#/components/schemas/','#/components/schemas/Analytics');
  if('const'in out){out.enum=[out.const];delete out.const;}
  if(out.anyOf?.some(v=>v.type==='null')){
    const rest=out.anyOf.filter(v=>v.type!=='null');delete out.anyOf;
    if(rest.length===1)Object.assign(out,rest[0]);else out.anyOf=rest;
    out.nullable=true;
  }
  if(typeof out.exclusiveMinimum==='number'){out.minimum=out.exclusiveMinimum;out.exclusiveMinimum=true;}
  if(typeof out.exclusiveMaximum==='number'){out.maximum=out.exclusiveMaximum;out.exclusiveMaximum=true;}
  if(out.examples){out.example=out.examples[0];delete out.examples;}
  return out;
}
const imported=new Set();
function add(name){
  if(imported.has(name))return;
  const schema=analytics.components.schemas[name];if(!schema)throw Error('Schema analytics inexistente: '+name);
  imported.add(name);
  for(const match of JSON.stringify(schema).matchAll(/#\/components\/schemas\/([^"\\]+)/g))add(match[1]);
  document.setIn(['components','schemas','Analytics'+name],compatible(schema));
}
add('RunRecord');
const envelope=data=>({type:'object',required:['status','message','data'],properties:{status:{type:'string',enum:['success']},message:{type:'string'},data}});
const ref=name=>({$ref:'#/components/schemas/'+name});
const job={type:'object',required:['run_id','status','stage','source_kind','created_at','updated_at'],additionalProperties:false,
  properties:{run_id:{type:'string',format:'uuid'},status:{type:'string',enum:['queued','running','completed','failed']},stage:{type:'string'},
    source_kind:{type:'string',enum:['mysql','synthetic']},created_at:{type:'string',format:'date-time'},updated_at:{type:'string',format:'date-time'},
    model_id:{type:'string',format:'uuid'},error_code:{type:'string'}}};
document.setIn(['components','schemas','MlJob'],job);
document.setIn(['components','schemas','MlJobEnvelope'],envelope(ref('MlJob')));
document.setIn(['components','schemas','MlJobsEnvelope'],envelope({type:'array',maxItems:20,items:ref('MlJob')}));
document.setIn(['components','schemas','MlRunEnvelope'],envelope(ref('AnalyticsRunRecord')));
document.setIn(['components','schemas','MlSummaryEnvelope'],envelope({type:'array',maxItems:100,items:{type:'object',
  required:['source_kind','version','runs','mean_mae','mean_baseline_mae','latest_run_id','latest_at'],
  properties:{source_kind:{type:'string',enum:['mysql','synthetic']},version:{type:'string'},runs:{type:'integer',minimum:1},
    mean_mae:{type:'number',nullable:true},mean_baseline_mae:{type:'number',nullable:true},latest_run_id:{type:'string',format:'uuid'},latest_at:{type:'string',format:'date-time'}}}}));
function operation(summary,schema,code='200'){
  return {tags:['Analitica'],summary,security:[{bearerAuth:[]},{cookieAuth:[]}],
    description:'Admin o moderador; ámbito derivado de la sesión. MySQL global exige superadministrador. Nunca acepta scope, rol ni características del navegador.',
    responses:{[code]:{description:'Resultado en el ámbito de la sesión.',content:{'application/json':{schema:ref(schema)}}},
      '400':refResponse('BadRequest'),'403':refResponse('Forbidden'),'404':refResponse('NotFound'),
      '422':{description:'Dataset insuficiente o datos incompatibles con el modelo.'},'429':{description:'Capacidad de cálculo ocupada.'},'503':{description:'Dependencia no disponible.'}}};
}
function refResponse(name){return {$ref:'#/components/responses/'+name};}
const id={name:'id',in:'path',required:true,schema:{type:'string',format:'uuid'},description:'Identificador existente en el ámbito de sesión; UUID v1–v5.'};
const train=operation('Encola entrenamiento reproducible y devuelve un trabajo consultable.','MlJobEnvelope','202');
train.requestBody={required:true,content:{'application/json':{schema:{type:'object',required:['source'],additionalProperties:false,
  properties:{source:{type:'string',enum:['mysql','synthetic']}}},example:{source:'synthetic'}}}};
document.setIn(['paths','/integracion/ml/entrenamientos'],{post:train,get:operation('Lista hasta veinte trabajos propios.','MlJobsEnvelope')});
document.setIn(['paths','/integracion/ml/entrenamientos/{id}'],{get:{...operation('Consulta estado de un trabajo propio.','MlJobEnvelope'),parameters:[id]}});
document.setIn(['paths','/integracion/ml/modelos/{id}'],{get:{...operation('Consulta parámetros y métricas persistidos del modelo propio.','MlRunEnvelope'),parameters:[id]}});
const predict={...operation('Ejecuta inferencia de una a ocho semanas desde el modelo persistido.','MlRunEnvelope'),parameters:[id]};
predict.requestBody={required:false,content:{'application/json':{schema:{type:'object',additionalProperties:false,properties:{horizon_weeks:{type:'integer',minimum:1,maximum:8,default:1}}},example:{horizon_weeks:4}}}};
document.setIn(['paths','/integracion/ml/modelos/{id}/predecir'],{post:predict});
document.setIn(['paths','/integracion/ml/resumen'],{get:operation('Agrupa las cien ejecuciones de entrenamiento más recientes, separando origen y versión.','MlSummaryEnvelope')});
await fs.writeFile(file,document.toString({lineWidth:120}));
console.log(JSON.stringify({importedSchemas:imported.size,mlPaths:5,operations:6}));
