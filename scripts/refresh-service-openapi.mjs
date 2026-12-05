// Regenera documentación desde servicios locales; no lee filas ni cambia contratos.
import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const run=args=>execFileSync('docker',args,{encoding:'utf8',windowsHide:true,maxBuffer:10e6});
const analytics=JSON.parse(run(['exec','ga-android-20261125223033-analytics-1','python','-c','import json; from greenalert_analytics.main import create_app; print(json.dumps(create_app().openapi()))']));
const code="const r=await fetch('http://events:8080/v3/api-docs',{headers:{Authorization:'Bearer '+process.env.EVENTS_SERVICE_TOKEN},signal:AbortSignal.timeout(10000)});if(!r.ok)process.exit(1);console.log(JSON.stringify(await r.json()));";
const events=JSON.parse(run(['exec','ga-android-20261125223033-backend-prod-1','node','--input-type=module','-e',code]));
analytics.paths['/health/live'].get.security=[];
events.components.securitySchemes.reconciliation={type:'http',scheme:'bearer',description:'EVENTS_RECONCILE_TOKEN; distinto del token de servicio y de cualquier JWT de usuario.'};
events.components.securitySchemes.service.description='EVENTS_SERVICE_TOKEN; credencial interna, no JWT de usuario.';
events.components.schemas.ApiError={type:'object',required:['status','message'],properties:{status:{type:'string',enum:['error']},message:{type:'string'},correlationId:{type:'string'},taskId:{type:'string'},projectionState:{type:'string'}}};
for(const [path,item]of Object.entries(events.paths))for(const op of Object.values(item))if(op.responses){
 op.security=[{[path.includes('/reconciliation/')?'reconciliation':'service']:[]}];
 for(const status of [400,401,413,429,503,...(path==='/api/v1/events'||path==='/api/v1/events/batches'?[409]:[])])op.responses[status]={description:({409:'Mismo ID con contenido diferente',400:'Tipos, límites o rango UTC inválidos',401:'Credencial interna inválida',413:'Cuerpo mayor de 256 KiB',429:'Capacidad ocupada; Retry-After: 5',503:'Dependencia o timeout; resultado parcial posible'})[status],content:{'application/json':{schema:{$ref:'#/components/schemas/ApiError'},example:{status:'error',message:'Ejemplo sintético de error'}}}};
 op.description=(op.description||'')+' Validación adicional en EventService: UTC desde 2000 hasta ahora +5 minutos; milisegundos. Lotes parciales: reintentar IDs originales. Sin autorización basada en correo.';
}
events.components.schemas.EnvironmentalEvent.required.push('schemaVersion');
for(const key of ['category','severity','zone'])events.components.schemas.EnvironmentalEvent.properties[key]={anyOf:[events.components.schemas.EnvironmentalEvent.properties[key],{type:'null'}]};
events.components.schemas.JsonNode={oneOf:[{type:'array',items:{type:'object',additionalProperties:true}},{type:'object',additionalProperties:true}]};
const sample={eventId:'00000000-0000-4000-8000-000000000001',reportId:'00000000-0000-4000-8000-000000000002',schemaVersion:1,type:'REPORT_CREATED',occurredAt:'2026-12-01T00:00:00Z',sourceRevision:1,category:'agua',severity:3};
events.paths['/api/v1/events'].post.requestBody.content['application/json'].example=sample;
events.paths['/api/v1/events/batches'].post.requestBody.content['application/json'].example={events:[sample]};
analytics.paths['/health/live'].get.responses['200'].content['application/json'].example={status:'ok',service:'greenalert-analytics',version:'1.0.0'};
for(const item of Object.values(analytics.paths))for(const op of Object.values(item))if(op.responses){op.description=(op.description||'')+' Servicio interno: Bearer y X-Analytics-Scope derivados por Express; el cliente no elige ámbito. Los límites estructurales están en schemas y los temporales/semánticos en datasets/training. Datos sintéticos no acreditan precisión ambiental.';for(const [status,r]of Object.entries(op.responses))if(Number(status)>=400)r.content['application/json'].example={status:'error',message:'Ejemplo sintético',code:'SYNTHETIC_ERROR'};}
const training=JSON.parse(run(['exec','ga-android-20261125223033-analytics-1','python','-c',"import json; from greenalert_analytics.datasets import training_payload; p=training_payload(weeks=20,zones=1); p['run_id']='00000000-0000-4000-8000-000000000001'; print(json.dumps(p))"]));
for(const path of ['/internal/v1/training-runs','/internal/v1/training-jobs'])analytics.paths[path].post.requestBody.content['application/json'].example=training;
analytics.paths['/internal/v1/forecast-runs'].post.requestBody.content['application/json'].example={...training,model_id:training.run_id,horizon_weeks:1};
analytics.paths['/internal/v1/risk-runs'].post.requestBody.content['application/json'].example={run_id:training.run_id,source_revision:'synthetic-doc-v1',source_kind:'synthetic',period:{start:'2026-11-01T00:00:00Z',end:'2026-12-01T00:00:00Z'},reports:[]};
analytics.paths['/internal/v1/models/{model_id}/snapshot'].get.responses['200'].content['application/json'].example={status:'success',data:training};
for(const path of ['/internal/v1/training-jobs','/internal/v1/model-summary'])analytics.paths[path].get.responses['200'].content['application/json'].example={status:'success',data:[]};
for(const [app,spec]of Object.entries({analytics,events}))fs.writeFileSync('apps/'+app+'/evidence/openapi.json',JSON.stringify(spec,null,2)+'\n');
console.log('Especificaciones locales regeneradas y anotadas desde las políticas existentes.');
