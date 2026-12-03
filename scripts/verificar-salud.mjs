import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const args=['compose','-p','ga-android-20261125223033','--env-file','.env.integracion','-f','compose.datos.yml','-f','compose.apps.yml','ps','--format','json'];
const raw=execFileSync('docker',args,{encoding:'utf8',windowsHide:true});
const services=raw.trim().split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line)).filter(row=>row.Service!=='schema')
  .map(row=>({service:row.Service,state:row.State,health:row.Health}));
console.log(JSON.stringify({persistentServices:services.length,services}));
assert.equal(services.length,14,'Deben estar los 14 servicios persistentes');
assert.equal(services.every(row=>row.state==='running'&&row.health==='healthy'),true,'Servicio pendiente o no saludable');
