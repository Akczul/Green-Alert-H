// Inventario reproducible por AST; distingue sintaxis async de paralelismo CPU medido.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/, '');
const require = createRequire(new URL('../apps/frontend/package.json', import.meta.url));
const { parse } = require('@babel/parser');
const output = [];
const allFunctions = [];
async function files(directory) {
  const result = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await files(file)); else if (file.endsWith('.js')) result.push(file);
  }
  return result;
}
const isFunction = node => /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ObjectMethod|ClassMethod)$/.test(node?.type);
function children(node) { return Object.values(node).flatMap(value => Array.isArray(value) ? value.filter(x => x?.type) : value?.type ? [value] : []); }
function own(node) { return children(node).filter(n => !isFunction(n)).flatMap(n => [n, ...own(n)]); }
const indexedFiles=(await Promise.all(['apps/backend/src', 'apps/backend/routes', 'apps/backend/middlewares'].map(directory=>files(path.join(root,directory))))).flat();
indexedFiles.push(path.join(root,'apps/frontend/src/components/dashboard/MachineLearningPanel.jsx'),path.join(root,'apps/frontend/src/pages/ResetPassword.jsx'));
for (const file of indexedFiles) {
  const source = await fs.readFile(file, 'utf8');
  const tree = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  function visit(node, parent, scope = []) {
    let name;
    if (isFunction(node)) name = node.id?.name || node.key?.name || (parent?.type === 'VariableDeclarator' ? parent.id.name : parent?.type === 'ObjectProperty' ? parent.key.name : null);
    const next = name ? [...scope, name] : scope;
    if (name) {
      const nodes = own(node), calls = nodes.filter(n => n.type === 'CallExpression').map(n => source.slice(n.callee.start, n.callee.end));
      const mechanisms = [];
      if (node.async && nodes.some(n => n.type === 'AwaitExpression')) mechanisms.push('async_await');
      if (calls.some(c => /^Promise\.(all|allSettled)$/.test(c))) mechanisms.push('promesas_independientes');
      if (calls.some(c => /\.beginTransaction$/.test(c))) mechanisms.push('transaccion_sql');
      if (file.endsWith('passwords.js') && calls.includes('scrypt')) mechanisms.push('crypto_libuv');
      if (file.endsWith('outbox.js') && name === 'drain') mechanisms.push('bloqueo_mysql_y_lote_acotado');
      const row = { backend: file.includes(path.join('apps','frontend'))?'React':'Express', file: path.relative(root, file).replaceAll('\\', '/'),
        function: next.join('.'), start: node.loc.start.line, end: node.loc.end.line, mechanisms };
      allFunctions.push(row);
      if (mechanisms.length && row.backend==='Express') output.push(row);
    }
    for (const child of children(node)) visit(child, node, next);
  }
  visit(tree, null);
}
const docker = args => execFileSync('docker', args, { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 5e6, stdio: ['ignore', 'pipe', 'pipe'] });
allFunctions.push(...JSON.parse(docker(['run', '--rm', '--pull', 'never', '--network', 'none', '-v', `${root}/apps/analytics:/source:ro`, '--entrypoint', 'python', 'ga-android-20261125223033-analytics', '/source/scripts/inventory_concurrency.py', '/source/greenalert_analytics', '--all'])));
allFunctions.push(...JSON.parse(docker(['run', '--rm', '--pull', 'never', '--network', 'none', '-v', `${root}/apps/events:/source:ro`, '--entrypoint', 'java', 'greenalert-events-check-local', '/source/scripts/ConcurrencyInventory.java', '/source/src/main/java', '--all'])));
output.push(...allFunctions.filter(row => ['FastAPI','Spring Boot'].includes(row.backend) && row.mechanisms.length));
const counts = {};
for (const backend of ['Express', 'FastAPI', 'Spring Boot']) {
  const rows = output.filter(row => row.backend === backend);
  counts[backend] = { uniqueFunctions: rows.length, categories: Object.fromEntries([...new Set(rows.flatMap(r => r.mechanisms))].sort().map(tag => [tag, rows.filter(r => r.mechanisms.includes(tag)).length])) };
}
const folder = 'D:/SUSTENTACION-GREENALERT/preparacion-sustentacion';
await fs.mkdir(folder, { recursive: true });
await fs.writeFile(path.join(folder, 'inventario-concurrencia.json'), JSON.stringify({ generatedAt: new Date().toISOString(),
  codeCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  workingTreeModified: Boolean(execFileSync('git', ['status', '--porcelain', '--', 'apps/backend/src', 'apps/analytics/greenalert_analytics', 'apps/events/src/main', 'apps/frontend/src'], { cwd: root, encoding: 'utf8' }).trim()),
  scope: 'Funciones nombradas de producción; operaciones propias excluyen funciones anidadas y lambdas. Categorías se superponen: no sumarlas. async_await es sintaxis, no prueba individual de E/S o CPU paralela.', counts, methods: output }, null, 2));
await fs.writeFile(path.join(folder, 'indice-funciones.json'), JSON.stringify(allFunctions, null, 2));
console.log(JSON.stringify(counts));
