import test from 'node:test';import assert from 'node:assert/strict';
import {validateMaintenance,idleBuildServices} from './apk-maintenance-policy.mjs';
const services=['analytics','coordinator','middlemanager','mysql','mongo','redis','cassandra','metadata','zookeeper','broker','historical','events','backend-prod','frontend'];
const fixture=()=>({lease:{phase:'stopped',pid:42,root:'test',project:'ga-android-20261125223033',at:1,services:[...idleBuildServices]},rows:services.map(Service=>({Service,State:idleBuildServices.includes(Service)?'exited':'running',Health:'healthy'})),options:{pid:42,root:'test',now:2}});
test('solo admite los tres servicios ociosos y exige los otros once saludables',()=>{const f=fixture();validateMaintenance(f.lease,f.rows,f.options);for(const name of ['mysql','mongo','redis','cassandra','backend-prod']){const bad=f.rows.map(row=>({...row,State:row.Service===name?'exited':row.State}));assert.throws(()=>validateMaintenance(f.lease,bad,f.options));}});
test('rechaza autorización caducada, otro padre, otra ruta o lista de servicios',()=>{const f=fixture();for(const patch of [{at:-300000},{pid:1},{root:'otra'},{services:['mysql']},{phase:'restored'}])assert.throws(()=>validateMaintenance({...f.lease,...patch},f.rows,f.options));});

test('el perfil extendido permite pausar solo el broker adicional', () => {
 const { lease, rows, options } = fixture();
 const extended = { ...lease, services: [...lease.services, 'broker'] };
 const paused = rows.map(row => row.Service === 'broker' ? { ...row, State: 'exited' } : row);
 validateMaintenance(extended, paused, options);
 assert.throws(() => validateMaintenance({ ...extended, services: [...extended.services, 'mysql'] }, paused, options));
});
