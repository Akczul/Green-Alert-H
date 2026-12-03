// Lote real sobre los mismos cuatro hechos sintéticos existentes; no crea eventos adicionales.
import assert from 'node:assert/strict';
const report=process.argv[2];assert.match(report,/^[0-9a-f-]{36}$/i);
async function request(path,body){const response=await fetch(new URL(path,process.env.EVENTS_URL),{method:body?'POST':'GET',
  headers:{Authorization:`Bearer ${process.env.EVENTS_SERVICE_TOKEN}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(35000)});
  assert.equal(response.status,200);return(await response.json()).data;}
const events=await request(`/api/v1/reports/${report}/events?from=2000-01-08T00:00:00Z&to=2000-01-09T00:00:00Z&limit=100`);
assert.equal(events.length,4);assert.equal(events.every(e=>e.category==='cierre_sintetico'),true);
async function measure(mode){const start=performance.now();const result=await request('/api/v1/events/batches?mode='+mode,{events});
  assert.equal(result.every(r=>!r.created),true);return{ms:performance.now()-start,result};}
await measure('sequential');await measure('concurrent');const repetitions=[];
for(let i=0;i<3;i++){let seq,par;if(i%2){par=await measure('concurrent');seq=await measure('sequential');}else{seq=await measure('sequential');par=await measure('concurrent');}
  assert.deepEqual(seq.result,par.result);repetitions.push({order:i%2?'concurrent-first':'sequential-first',sequentialMs:seq.ms,concurrentMs:par.ms});}
const median=xs=>xs.sort((a,b)=>a-b)[1];const seq=median(repetitions.map(r=>r.sequentialMs)),par=median(repetitions.map(r=>r.concurrentMs));
console.log(JSON.stringify({backend:'Spring Boot',operation:'Replay Cassandra LWT + lectura canónica + logged batch de proyecciones',eventsPerBatch:4,
  newEventsCreated:0,repetitions,sequentialMedianMs:seq,concurrentMedianMs:par,ratio:seq/par,equivalent:true,
  limits:'Muestra pequeña y caliente del mismo lote; incluye HTTP. Es concurrencia de E/S con cuatro workers configurados, no un benchmark CPU ni garantía de rendimiento sostenido.'}));
