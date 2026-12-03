// Consolida únicamente evidencias saneadas ya obtenidas; no ejecuta pruebas ni contacta proveedores.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const preparation = 'D:/SUSTENTACION-GREENALERT/preparacion-sustentacion';
const logs = 'D:/SUSTENTACION-GREENALERT/auditoria-final-local';
const output = path.join(root, 'docs/cierre-smtp-ml/evidencias');
await fs.mkdir(output, { recursive: true });
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const save = async (name, data) => fs.writeFile(path.join(output, name), JSON.stringify(data, null, 2) + '\n');
// Los logs pueden contener avisos Docker antes/después del objeto. Se extrae un JSON válido completo.
async function logJson(name) {
  const text = await fs.readFile(path.join(logs, name + '.log'), 'utf8');
  for (let start = 0; start < text.length; start++) {
    if (text[start] !== '{' || (start && text[start - 1] !== '\n')) continue;
    let quoted = false, escaped = false, depth = 0;
    for (let end = start; end < text.length; end++) {
      const c = text[end];
      if (quoted) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try { return JSON.parse(text.slice(start, end + 1)); } catch { break; }
      }
    }
  }
  throw Error('No se encontró resultado JSON: ' + name);
}
for (const [source, target] of [
  ['benchmark-ml-paralelo.json', 'benchmark-ml.json'],
  ['aceptacion-smtp-recuperacion.json', 'aceptacion-smtp.json'],
  ['integracion-ml-https.json', 'integracion-ml.json'],
  ['ml-react-navegador.json', 'react-navegador.json'],
  ['despliegue-verificado.json', 'despliegue-verificado.json'],
  ['mongo-pipeline-rendimiento.json', 'mongo-pipeline-rendimiento.json'],
]) await save(target, await read(path.join(preparation, source)));
await fs.copyFile(path.join(preparation, 'capturas/ml-react-modelo.jpg'), path.join(output, 'ml-react-modelo.jpg'));
for (const [source, target] of [
  ['cierre-express-io', 'benchmark-express.json'],
  ['cierre-spring-replay-benchmark', 'benchmark-spring.json'],
  ['cierre-outbox-visible-final', 'pipeline-sql.json'],
  ['cierre-pipeline-retoma', 'pipeline-eventos.json'],
]) await save(target, await logJson(source));
const identity = await read(path.join(preparation, 'estado-identidad-datos-smtp.json'));
await save('identidad-conservada.json', { superadmin: identity.superadmin, providers: identity.providers,
  eligibleReports: identity.history.reports, observedWeeks: identity.history.observed_weeks,
  localRecoveryAccount: identity.authorizedRecipient, email: identity.email,
  providerAcceptance: 'Confirmación del usuario al iniciar esta fase. No se repitió consentimiento Google/Microsoft en este cierre.' });
const health = JSON.parse(execFileSync(process.execPath, ['scripts/verificar-salud.mjs'], { cwd: root, encoding: 'utf8', windowsHide: true }));
await save('salud.json', health);
let apk = { built: false, physicalAcceptance: false };
try {
  const manifest = await read('D:/SUSTENTACION-GREENALERT/apk/apk.json');
  const tree = execFileSync('git', ['rev-parse', 'HEAD:apps/mobile'], { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
  apk = { built: manifest.mobileSourceTree === tree, physicalAcceptance: false, sha256: manifest.sha256,
    sourceCommit: manifest.commit, mobileSourceTree: manifest.mobileSourceTree, nativeAbis: manifest.nativeAbis,
    signing: manifest.signing, builtAt: manifest.builtAt,
    limit: 'Hash y árbol de fuentes; no equivale a instalación ni aceptación física nueva. URL inicial privada excluida.' };
} catch (error) { if (error.code !== 'ENOENT') throw error; }
await save('apk-procedencia.json', apk);
const apkAttempt = await read(path.join(logs, 'cierre-apk-password-8.json'));
apk.latestAttempt = { exitCode: apkAttempt.exitCode, elapsedMs: apkAttempt.elapsedMs, finishedAt: apkAttempt.finishedAt,
  outcome: apkAttempt.exitCode === 0 ? 'compiled' : 'interrupted',
  detail: apkAttempt.exitCode === 0 ? 'Verificación de firma/bundle y manifiesto por el builder existente.' : 'Build detenido cuando Docker/WSL dejó de responder durante CMake; no se acredita APK nueva. Artefacto anterior respaldado.' };
await save('apk-procedencia.json', apk);
const summary = { dateLocal: '2026-12-02', generatedAt: new Date().toISOString(),
  tests: { express: { passed: 486 }, react: { passed: 64, files: 14 }, mobile: { passed: 63, files: 6, typecheck: 'passed' },
    fastapi: { fullSuite: 46, subsequentRuntimeCases: 3, newRuntimeCases: 2, uniqueCases: 48 }, java: { passed: 11 },
    lint: 'passed', syntax: 'passed', compose: 'passed',
    scope: 'Suites afectadas ejecutadas por separado; no una corrida integral única. Logs y límites en 04-verificacion.md.' },
  smtp: await read(path.join(output, 'aceptacion-smtp.json')), health, apk,
  machineLearning: { algorithm: 'StandardScaler + Ridge', version: 'weekly-count-ridge-temporal-v2',
    workers: 2, cvFits: 12, syntheticDemonstration: true, environmentalValidation: false,
    observedRealWeeks: identity.history.observed_weeks, minimumWeeks: 20 },
  integrity: { githubContacted: true, authorizedTarget: 'Akczul/Green-Alert-H', protectedDelivery: 'D:/ENTREGA-GREENALERT; comprobación criptográfica final separada' },
  pending: [...(apk.built ? [] : ['Compilación actual de APK pendiente: el intento se interrumpió al dejar de responder Docker/WSL; artefacto anterior conservado']),
    'Aceptación física de la APK nueva', 'Historial real suficiente y validación ambiental antes de presentar el modelo como predictor validado'] };
await save('resumen.json', summary);
await fs.writeFile(path.join(preparation, 'RESUMEN-CIERRE-SMTP-ML.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ output, smtpRecovery: summary.smtp.passwordResetConfirmedByUser, services: health.persistentServices, apkBuilt: apk.built }));
