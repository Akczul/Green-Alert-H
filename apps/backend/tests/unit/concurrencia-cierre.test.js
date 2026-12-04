import test from 'node:test';
import assert from 'node:assert/strict';
import { createOutbox } from '../../src/modules/integracion/adapters/outbound/outbox.js';
import { createChatProviders } from '../../src/modules/chatbot/adapters/outbound/providers.js';

test('outbox devuelve conexión incluso si RELEASE_LOCK falla', async () => {
  let released=0;
  const failure=Error('conexión interrumpida');
  const connection={query:async sql=>{if(sql.includes('RELEASE_LOCK'))throw failure;return [[{acquired:1}]];},execute:async()=>[[]],release:()=>released++};
  const outbox=createOutbox({pool:{getConnection:async()=>connection},publish:assert.fail});
  await assert.rejects(outbox.drain(),e=>e===failure);
  assert.equal(released,1);
});
test('proveedor chatbot satura sin cola, impone timeout y libera cupo ante rechazo', async t => {
  const old=process.env.GROQ_API_KEY;process.env.GROQ_API_KEY='synthetic-test-only';
  t.after(()=>{if(old===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=old;});
  let reject,calls=0,signal;
  const provider=createChatProviders({limit:1,fetchImpl:async(_,options)=>{calls++;signal=options.signal;await new Promise((_,r)=>{reject=r;});}});
  const first=provider({mensaje:'demo',contexto:{}});
  await Promise.resolve();
  assert.equal(await provider({mensaje:'otro',contexto:{}}),null);assert.equal(calls,1);assert.ok(signal instanceof AbortSignal);
  reject(Error('fallo sintético'));assert.equal(await first,null);
  const third=provider({mensaje:'nuevo',contexto:{}});await Promise.resolve();assert.equal(calls,2);reject(Error('fallo sintético'));assert.equal(await third,null);
  assert.throws(()=>createChatProviders({limit:100}),/Concurrencia/);
});
