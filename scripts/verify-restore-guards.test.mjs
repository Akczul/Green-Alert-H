import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

for (const [script, args] of [
  ['verify-backup-restore.mjs', ['--only=production']],
  ['verify-backup-restore.mjs', ['--only=mysql', '--target=ga-android-20261125223033']],
  ['verify-druid-restore.mjs', ['--project=ga-android-20261125223033']],
]) test(`${script} rechaza destinos ajenos antes de invocar Docker: ${args.join(' ')}`, () => {
  const result = spawnSync(process.execPath, ['scripts/' + script, ...args], {
    encoding: 'utf8', windowsHide: true, env: { ...process.env, PATH: '' },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No se admiten|Se admite únicamente/);
  assert.doesNotMatch(result.stderr, /spawn docker|ENOENT/);
});

test('dos runners no pueden adquirir el mismo bloqueo, incluso sin contenedores activos', () => {
  const root = fs.mkdtempSync(path.join(process.cwd(), '.local', 'restore-lock-test-'));
  const moduleUrl = pathToFileURL(path.resolve('scripts/restore-lock.mjs')).href;
  const code = `import {acquireRestoreLock} from ${JSON.stringify(moduleUrl)}; acquireRestoreLock(${JSON.stringify(root)}); let blocked=false;try{acquireRestoreLock(${JSON.stringify(root)});}catch{blocked=true;}if(!blocked)process.exitCode=1;`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0);
  assert.equal(fs.existsSync(path.join(root, '.local', 'restore-tests', '.active.lock')), false);
});
