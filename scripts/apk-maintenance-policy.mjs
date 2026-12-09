import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
export const idleBuildServices=Object.freeze(['analytics','coordinator','middlemanager']);
export const extendedBuildServices=Object.freeze([...idleBuildServices,'broker']);
export function allowedBuildServices(services) {
 const expected = services?.includes('broker') ? extendedBuildServices : idleBuildServices;
 assert.deepEqual(services, expected);
 return expected;
}
export function validateMaintenance(lease,rows,{pid,root,now=Date.now()}){
 assert.equal(lease.phase,'stopped');assert.equal(lease.pid,pid);assert.equal(lease.root,root);assert.equal(lease.project,'ga-android-20261125223033');
 assert.ok(now-lease.at>=0&&now-lease.at<300000,'La autorización local de mantenimiento expiró.');
 const allowed=allowedBuildServices(lease.services);
 const services=rows.filter(row=>row.Service!=='schema');assert.equal(services.length,14);
 for(const row of services){if(allowed.includes(row.Service))assert.equal(row.State,'exited');else{assert.equal(row.State,'running');assert.equal(row.Health,'healthy');}}
}
export function assertApkBuildHealth(root,compose){
 if(!process.env.GREENALERT_APK_MAINTENANCE){execFileSync(process.execPath,['scripts/verificar-salud.mjs'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:20000});return false;}
 const lease=JSON.parse(readFileSync(path.join(root,'.local/apk-maintenance/current.json'),'utf8'));
 assert.equal(lease.nonce,process.env.GREENALERT_APK_MAINTENANCE);
 const raw=execFileSync('docker',[...compose,'ps','--all','--format','json'],{cwd:root,windowsHide:true,encoding:'utf8',timeout:15000});
 validateMaintenance(lease,raw.trim().split(/\r?\n/).filter(Boolean).map(JSON.parse),{pid:process.ppid,root});return true;
}
