// Integración continua LOCAL: verifica fuentes y stack existente. No inicia ni elimina bases/volúmenes.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const compose = ['compose', '-p', 'ga-android-20261125223033', '--env-file', '.env.integracion', '-f', 'compose.datos.yml', '-f', 'compose.apps.yml'];
const steps = [
  { name: 'sintaxis-express', command: process.execPath, args: ['scripts/check-backend.mjs'] },
  { name: 'express', command: process.execPath, args: ['--test', 'apps/backend/tests/unit/*.test.js'] },
  { name: 'frontend-lint', cwd: 'apps/frontend', command: process.execPath, args: ['node_modules/eslint/bin/eslint.js', 'src', '--max-warnings', '0'] },
  { name: 'frontend', cwd: 'apps/frontend', command: process.execPath, args: ['node_modules/vitest/vitest.mjs', 'run'] },
  { name: 'mobile', cwd: 'apps/mobile', command: process.execPath, args: ['node_modules/jest/bin/jest.js', '--runInBand'] },
  { name: 'analytics', command: 'docker', args: [...compose, 'run', '--rm', '--no-deps', '-e', 'ANALYTICS_TEST_URL=http://analytics:8000',
    '-v', `${path.join(root, 'apps/analytics/tests')}:/app/tests:ro`, '-v', `${path.join(root, 'apps/backend/tests/fixtures/zonas-riesgo')}:/fixtures:ro`,
    '--entrypoint', 'python', 'analytics', '-m', 'pytest', '-p', 'no:cacheprovider', 'tests', '-q'] },
  { name: 'spring', command: 'docker', args: ['run', '--rm', '--pull', 'never', '--network', 'none', '--cpus', '2', '--memory', '1g',
    '-v', `${path.join(root, 'apps/events/src')}:/build/src:ro`, '--entrypoint', 'mvn', 'greenalert-events-check-local', '-o', '-B', '-ntp', 'test'] },
  { name: 'salud', command: process.execPath, args: ['scripts/verificar-salud.mjs'] },
];
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
const selected = only ? steps.filter(step => step.name === only) : steps;
if (!selected.length) throw new Error('Paso desconocido; use --plan para consultar nombres');
if (process.argv.includes('--plan')) { console.log(JSON.stringify(selected, null, 2)); process.exit(0); }
const folder = path.join('D:/SUSTENTACION-GREENALERT/preparacion-sustentacion', `verificacion-local-${new Date().toISOString().replace(/[:.]/g, '-')}`);
await mkdir(folder, { recursive: true });
const results = [];
for (const step of selected) {
  const started = Date.now(); let log = '';
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(step.command, step.args, { cwd: path.join(root, step.cwd || ''), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', data => { log += data; }); child.stderr.on('data', data => { log += data; });
    child.on('error', reject); child.on('close', resolve);
  });
  await writeFile(path.join(folder, step.name + '.log'), log);
  results.push({ name: step.name, exitCode, elapsedMs: Date.now() - started });
  console.log(JSON.stringify(results.at(-1)));
  if (exitCode) break;
}
await writeFile(path.join(folder, 'resultado.json'), JSON.stringify({ scope: 'Pruebas automatizadas; SMTP/inbox/aceptación física y benchmark separados', results }, null, 2));
process.exitCode = results.some(result => result.exitCode !== 0) ? 1 : 0;
