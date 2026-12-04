import test from 'node:test';
import assert from 'node:assert/strict';
import { apkBuildPlan } from './apk-build-plan.mjs';
test('No admite una compilación que quite la reserva al entorno operativo', () => {
  assert.throws(() => apkBuildPlan({availableMiB:4000,cpuCount:8}), /reserva/);
  assert.throws(() => apkBuildPlan({availableMiB:7000,cpuCount:2}), /CPU/);
  assert.throws(() => apkBuildPlan({availableMiB:7000,cpuCount:8,workers:8}), /trabajadores/);
  assert.throws(() => apkBuildPlan({availableMiB:7000,cpuCount:8,memoryMiB:8192}), /memoria/);
});
test('Respeta afinidad no contigua, sin swap adicional ni workers nativos ilimitados', () => {
  const p=apkBuildPlan({availableMiB:6000,cpuCount:8,cpusAllowed:'2-3,6,9-10'});
  assert.equal(p.cpuset,'2,3');assert.equal(p.nativeJobs,1);
  assert.equal(p.args[p.args.indexOf('--memory')+1],p.args[p.args.indexOf('--memory-swap')+1]);
  assert.throws(()=>apkBuildPlan({availableMiB:6000,cpuCount:8,cpusAllowed:'4-2'}),/Afinidad/);
  assert.throws(()=>apkBuildPlan({availableMiB:6000,cpuCount:8,cpusAllowed:'4,5'}),/reserva/);
});
