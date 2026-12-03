import test from 'node:test';import assert from 'node:assert/strict';import{EventEmitter}from'node:events';
import {createMicrosoftFetch}from'../../src/modules/identidad-federada/adapters/outbound/microsoft-http.js';
function transport({status=200,body='{"issuer":"synthetic"}',abort=false}={}){
 const calls=[];
 const request=(url,options,respond)=>{
  const req=new EventEmitter();
  req.destroy=e=>req.emit('error',e);
  req.end=payload=>{calls.push({url,options,payload});queueMicrotask(()=>{
   const res=new EventEmitter();res.statusCode=status;respond(res);
   if(abort){res.emit('aborted');return;}
   res.emit('data',Buffer.from(body));res.emit('end');
  });};return req;
 };return{fetcher:createMicrosoftFetch({request}),calls};
}
test('transporte Microsoft fuerza IPv4, conserva TLS y codifica el canje solo en el cuerpo',async()=>{
 const {fetcher,calls}=transport(),signal=AbortSignal.timeout(10000);
 const body=new URLSearchParams({grant_type:'authorization_code',client_secret:'synthetic-secret',code_verifier:'synthetic-verifier'});
 const r=await fetcher('https://login.microsoftonline.com/common/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},signal,body});
 assert.equal(r.status,200);assert.equal(r.ok,true);assert.equal((await r.json()).issuer,'synthetic');
 const c=calls[0];assert.equal(c.options.family,4);assert.equal(c.options.signal,signal);assert.notEqual(c.options.rejectUnauthorized,false);
 assert.equal(c.options.headers['Content-Length'],Buffer.byteLength(body.toString()));assert.equal(c.payload,body.toString());assert.equal(c.url.search,'');
});
test('transporte Microsoft no sigue redirecciones ni envía credenciales a otro origen',async()=>{
 const {fetcher,calls}=transport({status:302});const r=await fetcher('https://login.microsoftonline.com/common/oauth2/v2.0/token',{body:'synthetic-secret'});
 assert.equal(r.ok,false);assert.equal(r.status,302);assert.equal(calls.length,1);
 for(const url of ['http://login.microsoftonline.com/','https://evil.test/token','https://user:password@login.microsoftonline.com/'])await assert.rejects(fetcher(url));
 assert.equal(calls.length,1);
});
test('transporte Microsoft limita respuesta, detecta interrupción y rechaza JSON malformado',async()=>{
 const large=transport({body:'x'.repeat(2*1024*1024+1)});await assert.rejects(large.fetcher('https://login.microsoftonline.com/'),/demasiado grande/);
 const aborted=transport({abort:true});await assert.rejects(aborted.fetcher('https://login.microsoftonline.com/'),/interrumpida/);
 const invalid=transport({body:'no es JSON'});const r=await invalid.fetcher('https://login.microsoftonline.com/');await assert.rejects(r.json(),SyntaxError);
});
