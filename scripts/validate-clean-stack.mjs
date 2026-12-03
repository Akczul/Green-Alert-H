// Ensayo desde volúmenes nuevos. Solo detiene temporalmente el sandbox marcado y retira recursos creados aquí.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import dotenv from '../apps/backend/node_modules/dotenv/lib/main.js';
const root = new URL('../', import.meta.url);
const vars = dotenv.parse(await readFile(new URL('.env.integracion', root)));
const marker = JSON.parse(await readFile(new URL('.local/integracion/sandbox.json', root), 'utf8'));
assert.equal(marker.synthetic, true); assert.equal(marker.project, vars.COMPOSE_PROJECT_NAME);
const output = process.env.GREENALERT_CLEAN_OUTPUT; assert.ok(output, 'Indicar salida local de evidencia');
await mkdir(output, { recursive: true });
const files = ['--env-file', '.env.integracion', '-f', 'compose.datos.yml', '-f', 'compose.apps.yml'];
const run = async (command, args, env = process.env) => {
  const child = spawn(command, args, { cwd: root, env, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
  let out = '', err = ''; child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { err += d; });
  const [code] = await once(child, 'exit');
  if (code !== 0) throw new Error(`${command} ${args[0]} terminó con código ${code}; revisar el estado local.`);
  return out;
};
const result = { startedAt: new Date().toISOString(), originalProject: marker.project, synthetic: true, originalRestored: false, cleanResourcesRemoved: false };
let fresh;
try {
  const labels = JSON.parse(await run('docker', ['inspect', '--format', '{{json .Config.Labels}}', `${marker.project}-backend-prod-1`]));
  assert.equal(labels['com.docker.compose.project'], marker.project);
  await run('docker', ['compose', ...files, 'stop']);
  await run(process.execPath, ['scripts/validate-integration.mjs'], { ...process.env, GREENALERT_INTEGRATION_OUTPUT: output });
  fresh = JSON.parse(await readFile(output + '/resultado.json', 'utf8'));
  assert.match(fresh.project, /^ga-final-test-[a-f0-9]{10}$/);
  assert.notEqual(fresh.project, marker.project);
  result.cleanProject = fresh.project;
  assert.equal(fresh.checks.length, 16); assert.ok(fresh.checks.every(c => c.status === 'passed'));
  result.cleanAcceptance = '16/16';
} catch (error) { result.failure = error.message; process.exitCode = 1; }
finally {
  // El runner escribe resultado incluso si falla; el nombre aleatorio se valida antes de retirar nada.
  try { fresh ??= JSON.parse(await readFile(output + '/resultado.json', 'utf8')); } catch {}
  if (fresh?.project && /^ga-final-test-[a-f0-9]{10}$/.test(fresh.project) && fresh.project !== marker.project) {
    const env = { ...process.env, ...vars, COMPOSE_PROJECT_NAME: fresh.project, GREENALERT_DATA_PROJECT: fresh.project, GREENALERT_NETWORK: fresh.project };
    try {
      const config = JSON.parse(await run('docker', ['compose', ...files, 'config', '--format', 'json'], env));
      for (const volume of Object.values(config.volumes)) assert.ok(volume.name.startsWith(fresh.project + '_'), 'Volumen fuera del ensayo propio');
      await run('docker', ['compose', ...files, 'down', '--volumes', '--remove-orphans'], env);
      await run('docker', ['network', 'rm', fresh.project]); result.cleanResourcesRemoved = true;
    } catch { result.cleanupFailure = 'No se retiraron todos los recursos propios; no se forzó la eliminación.'; process.exitCode = 1; }
  }
  try {
    await run('docker', ['compose', ...files, 'up', '-d']);
    const until = Date.now() + 300000;
    while (Date.now() < until) {
      try {
        const response = await fetch(`http://127.0.0.1:${vars.FRONTEND_PORT || 8080}/api/health`, { signal: AbortSignal.timeout(2000) });
        if (response.ok) { result.originalRestored = true; break; }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    assert.equal(result.originalRestored, true);
  } catch { result.restoreFailure = 'El sandbox original requiere revisión de disponibilidad; sus volúmenes se conservaron.'; process.exitCode = 1; }
  result.finishedAt = new Date().toISOString();
  await writeFile(output + '/aislamiento.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
}
