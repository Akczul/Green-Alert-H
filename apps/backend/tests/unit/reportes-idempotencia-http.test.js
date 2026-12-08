import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {createPostReporte} from '../../src/modules/reportes-creacion/adapters/inbound/express-controller.js';
import {ConflictoCreacion} from '../../src/modules/reportes-creacion/domain/validaciones.js';
test('cabecera idempotente HTTP se valida, normaliza y no cambia el contrato histórico',async()=>{
 let received;
 const app=express();app.use(express.json());app.post('/reportes',(req,res,next)=>{req.user={sub:42,rol:'ciudadano'};next();},createPostReporte({fingerprint:()=> 'a'.repeat(64),crearReporte:async input=>{received=input;return {reporte:{id_reporte:42}};}}));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 try{const url=`http://127.0.0.1:${server.address().port}/reportes`;
  const send=key=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify({titulo:'Sintético'})});
  const legacy=await send();assert.equal(legacy.status,201);assert.equal('operationKey' in received,false);assert.deepEqual(await legacy.json(),{status:'success',message:'Reporte creado correctamente.',data:{reporte:{id_reporte:42}}});
  const keyed=await send('ABCDEF00-0000-4000-8000-000000000042');assert.equal(keyed.status,201);assert.equal(received.operationKey,'abcdef00-0000-4000-8000-000000000042');assert.equal(received.requestHash,'a'.repeat(64));
  assert.equal((await send('no-es-un-uuid')).status,400);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
test('operación incierta se traduce a HTTP 409 con sobre de error y sin datos',async()=>{
 const handler=createPostReporte({crearReporte:async()=>{throw new ConflictoCreacion('Envío anterior sin confirmación.');}});
 const res={status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({body:{},user:{sub:42}},res,error=>{throw error;});
 assert.equal(res.code,409);assert.deepEqual(res.body,{status:'error',message:'Envío anterior sin confirmación.'});
});
