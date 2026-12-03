import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, access } from 'node:fs/promises';
import { resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../src/modules/', import.meta.url));
async function archivos(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(e => e.isDirectory() ? archivos(resolve(dir, e.name)) : [resolve(dir, e.name)]))).flat();
}
// Verifica recursivamente todos los núcleos existentes y futuros, no solo los siete originales.
for (const file of (await archivos(root)).filter(p => /\.(m?js)$/.test(p) && /[/\\](domain|application)[/\\]/.test(p))) {
  test(`arquitectura: ${relative(root, file)}`, async () => {
    const source = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    assert.doesNotMatch(source, /\bprocess\b|\b(?:require|import)\s*\(|\b(?:fetch|XMLHttpRequest)\s*\(/, 'El núcleo no lee entorno ni carga infraestructura o red directamente');
    const layer = relative(root, file).split(sep)[1];
    for (const match of source.matchAll(/\b(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?['"]([^'"]+)['"]/g)) {
      assert.ok(match[1].startsWith('.'), `Dependencia externa: ${match[1]}`);
      const target = relative(root, resolve(dirname(file), match[1])).split(sep);
      assert.ok(target.length >= 3 && !target.includes('..'), `Fuera del núcleo: ${match[1]}`);
      assert.ok(target[1] === 'domain' || (layer === 'application' && target[1] === 'application'), `Inversión de dependencia: ${match[1]}`);
      await access(resolve(dirname(file), match[1]));
    }
  });
}
