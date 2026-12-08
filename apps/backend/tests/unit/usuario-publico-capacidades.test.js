import test from 'node:test';
import assert from 'node:assert/strict';
import {toPublicUser} from '../../src/modules/identidad/domain/usuario-publico.js';
test('capacidad local y cuenta Microsoft se publican sin hash ni secretos',()=>{
 const base={rol:'ciudadano'};
 assert.equal(toPublicUser({...base,es_oauth:1,has_local_password:0}).es_oauth,true);
 assert.equal(toPublicUser({...base,es_oauth:1,has_local_password:0}).has_local_password,false);
 const linked=toPublicUser({...base,google_id:'synthetic',password_hash:'a'.repeat(32)+':'+ 'b'.repeat(128)});
 assert.equal(linked.es_oauth,true);assert.equal(linked.has_local_password,true);
 assert.equal('password_hash' in linked,false);assert.equal('google_id' in linked,false);
 assert.equal(toPublicUser({...base,password_hash:'oauth:microsoft:synthetic'}).has_local_password,false);
});
