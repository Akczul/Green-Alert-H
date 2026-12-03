import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,writeFile,unlink,rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
test('validador Google no imprime el secreto ni su prefijo en diagnósticos',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'ga-validator-')),file=path.join(dir,'sintetico.env');
  const secret='GOCSPX-'+randomBytes(30).toString('base64url');
  try{
    await writeFile(file,'GOOGLE_CLIENT_ID=sintetico.apps.googleusercontent.com\nGOOGLE_CLIENT_SECRET='+secret+'\nGOOGLE_CALLBACK_URL=https://localhost:8443/api/auth/google/callback\n');
    const env={...process.env};delete env.GOOGLE_CLIENT_ID;delete env.GOOGLE_CLIENT_SECRET;delete env.GOOGLE_CALLBACK_URL;
    const stdout=execFileSync(process.execPath,[fileURLToPath(new URL('../../validate-google-credentials.js',import.meta.url)),file],{encoding:'utf8',env,windowsHide:true});
    assert.ok(!stdout.includes(secret));assert.ok(!stdout.includes(secret.slice(0,20)));assert.match(stdout,/valor privado omitido/);
  }finally{await unlink(file).catch(()=>{});await rmdir(dir);}
});
