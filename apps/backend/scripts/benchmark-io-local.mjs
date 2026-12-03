// Referencia E/S Express/MySQL: no es paralelismo CPU ni un benchmark del modelo.
import assert from 'node:assert/strict';
const repetitions=[];
async function read(){const response=await fetch('http://backend-prod:3000/api/health',{signal:AbortSignal.timeout(8000)});
  const body=await response.json();assert.equal(response.status,200);assert.equal(body.database,'conectada');return body.status;}
async function measure(concurrent){const started=performance.now(),cpu=process.cpuUsage();let values;
  if(!concurrent){values=[];for(let i=0;i<20;i++)values.push(await read());}
  else{values=[];for(let i=0;i<20;i+=4)values.push(...await Promise.all(Array.from({length:4},read)));}
  const used=process.cpuUsage(cpu);return{values,wallMs:performance.now()-started,clientCpuMs:(used.user+used.system)/1000};}
await read();
for(let i=0;i<3;i++){let sequential,concurrent;if(i%2){concurrent=await measure(true);sequential=await measure(false);}else{sequential=await measure(false);concurrent=await measure(true);}
  assert.deepEqual(sequential.values,concurrent.values);repetitions.push({order:i%2?'concurrent-first':'sequential-first',sequentialMs:sequential.wallMs,concurrentMs:concurrent.wallMs,clientCpuMs:{sequential:sequential.clientCpuMs,concurrent:concurrent.clientCpuMs}});}
const median=values=>values.sort((a,b)=>a-b)[1];const seq=median(repetitions.map(r=>r.sequentialMs)),par=median(repetitions.map(r=>r.concurrentMs));
console.log(JSON.stringify({backend:'Express',operation:'health con SELECT 1 MySQL real',requestsPerMode:20,maxClientConcurrency:4,repetitions,
  sequentialMedianMs:seq,concurrentMedianMs:par,ratio:seq/par,equivalent:true,
  limitations:'Muestra pequeña de E/S y cliente HTTP en red Docker; no mide paralelismo CPU ni capacidad sostenida. Timestamps se excluyen de equivalencia; estado y disponibilidad SQL deben coincidir.'}));
