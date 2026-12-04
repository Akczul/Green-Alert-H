import test from 'node:test';
import assert from 'node:assert/strict';
import { createGestionReportes } from '../../src/modules/reportes-gestion/application/gestionar-reportes.js';
import { createChatbotMemory } from '../../src/modules/chatbot/adapters/outbound/memory.js';
import { createConversacion } from '../../src/modules/chatbot/application/conversar.js';

const report={id_reporte:9,id_usuario:7,estado:'pendiente',nivel_severidad:'medio'};
test('eliminación limita propietario/estado y no invalida caché si pierde la carrera', async () => {
  const writes=[],effects=[];
  const cases=createGestionReportes({reports:{findById:async()=>report,remove:async(...args)=>{writes.push(args);return false;}},effects:{invalidate:()=>effects.push(1)}});
  await assert.rejects(cases.deleteReporte({id:9,actor:{sub:7,rol:'ciudadano'}}),e=>e.kind==='conflict');
  assert.deepEqual(writes,[[9,{owner:7,state:'pendiente'}]]);assert.equal(effects.length,0);
  await assert.rejects(cases.deleteReporte({id:9,actor:{sub:8,rol:'ciudadano'}}),e=>e.kind==='forbidden');
  assert.equal(writes.length,1);
});
test('evidencia ajena nunca elimina objeto remoto ni fila', async () => {
  let deletes=0;
  const cases=createGestionReportes({reports:{findById:async()=>report},evidence:{findById:async()=>({id_reporte:10}),remove:async()=>deletes++},files:{remove:async()=>deletes++}});
  await assert.rejects(cases.deleteEvidenciaReporte({id:9,evidenceId:1,actor:{sub:7,rol:'ciudadano'}}),e=>e.kind==='missing');
  assert.equal(deletes,0);
});
test('fallo SQL después del upload ejecuta compensación una vez y conserva el fallo', async () => {
  const failure=Error('SQL simulado'),compensations=[];
  const cases=createGestionReportes({reports:{findById:async()=>report},evidence:{create:async()=>{throw failure;}},files:{validate:()=>null,score:async()=>({evidencias:[]}),upload:async()=>({uploadResult:{public_id:'demo'},evidencia:{}}),cleanup:async x=>compensations.push(x)}});
  await assert.rejects(cases.addEvidenciaReporte({id:9,actor:{sub:7},file:{}}),e=>e===failure);
  assert.deepEqual(compensations,[[{public_id:'demo'}]]);
});
test('caché y rate limit acotados, caducidad recupera capacidad sin evadir con sessionId', async () => {
  let time=0,calls=0;
  const memory=createChatbotMemory({now:()=>time,capacity:2,rateCapacity:1});
  for(let i=0;i<3;i++)memory.cache.set(String(i),i);
  assert.equal(memory.cache.size(),2);assert.equal(memory.cache.get('0'),null);
  const cases=createConversacion({limiter:memory.limiter,clock:{now:()=>time},responder:async()=>{calls++;return {};}});
  for(let i=0;i<20;i++)await cases.enviar({mensaje:'Hola',sessionId:String(i),ip:'127.0.0.1'});
  await assert.rejects(cases.enviar({mensaje:'Hola',sessionId:'nuevo',ip:'127.0.0.1'}),e=>e.kind==='saturated');
  assert.equal(calls,20);assert.equal(memory.limiter.take('otra IP'),false);
  time=60001;assert.equal(memory.cache.get('2'),null);assert.equal(memory.limiter.take('otra IP'),true);
});
