// Inspección local: nunca imprime credenciales ni contacta proveedores.
import { existsSync, readFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createPrivateKey } from 'node:crypto';
const require = createRequire(new URL('../apps/backend/package.json', import.meta.url));
const { parse } = require('dotenv');
const file = new URL('../.env.integracion', import.meta.url);
if (!existsSync(file)) throw new Error('Ejecuta npm run setup:integracion antes de configurar proveedores.');
if (process.argv.includes('--prepare')) {
  const current = parse(readFileSync(file));
  const example = readFileSync(new URL('../config/servicios.env.example', import.meta.url), 'utf8');
  const missing = example.split(/\r?\n/).filter(line => {
    const key = line.match(/^([A-Z_][A-Z0-9_]*)=/)?.[1];
    return key && !Object.hasOwn(current, key);
  });
  if (missing.length) appendFileSync(file, '\n# Servicios externos; configuración privada local.\n' + missing.join('\n') + '\n');
}
const env = parse(readFileSync(file));
const has = key => Boolean(env[key]?.trim());
const group = (name, keys) => ({ name, state: keys.every(has) ? 'configurado_sin_aceptacion_externa' : 'faltan_datos', missing: keys.filter(key => !has(key)) });
const groups = [
  group('Cloudinary', ['CLOUDINARY_CLOUD_NAME','CLOUDINARY_API_KEY','CLOUDINARY_API_SECRET']),
  group('Firebase web/push', ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_MESSAGING_SENDER_ID','VITE_FIREBASE_APP_ID','VITE_FIREBASE_VAPID_KEY']),
  group('Google OIDC', ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','VITE_GOOGLE_CLIENT_ID']),
  group('Microsoft OIDC', ['MICROSOFT_CLIENT_ID','MICROSOFT_CLIENT_SECRET','MICROSOFT_REDIRECT_URI']),
];
const errors = [];
let account;
if (has('FIREBASE_SERVICE_ACCOUNT_JSON')) {
  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    if (!account.project_id || !account.client_email || !account.private_key) throw new Error();
  } catch { errors.push('FIREBASE_SERVICE_ACCOUNT_JSON debe contener project_id, client_email y private_key válidos.'); }
} else if (['FIREBASE_PROJECT_ID','FIREBASE_CLIENT_EMAIL','FIREBASE_PRIVATE_KEY'].every(has)) {
  account = { project_id: env.FIREBASE_PROJECT_ID, client_email: env.FIREBASE_CLIENT_EMAIL, private_key: env.FIREBASE_PRIVATE_KEY };
}
if (account) {
  try { createPrivateKey(account.private_key.replace(/\\n/g, '\n')); }
  catch { errors.push('La clave privada de Firebase no es un PEM válido.'); }
  if (has('VITE_FIREBASE_PROJECT_ID') && account.project_id !== env.VITE_FIREBASE_PROJECT_ID) errors.push('Firebase web y Firebase Admin deben pertenecer al mismo proyecto.');
}
groups.push(account ? { name: 'Firebase Admin', state: 'configurado_sin_aceptacion_externa', missing: [] }
  : { name: 'Firebase Admin', state: 'faltan_datos', missing: ['FIREBASE_SERVICE_ACCOUNT_JSON o FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY'] });
const email = group('Correo SMTP', ['EMAIL_HOST','EMAIL_PORT','EMAIL_USER','EMAIL_PASS','EMAIL_FROM']);
if ((env.EMAIL_TRANSPORT || 'json') === 'json') email.state = 'laboratorio_sin_envio';
groups.push(email);
if (has('GOOGLE_CLIENT_ID') && has('VITE_GOOGLE_CLIENT_ID') && env.GOOGLE_CLIENT_ID !== env.VITE_GOOGLE_CLIENT_ID) errors.push('Los Client ID de Google del servidor y la web deben coincidir.');
for (const [name, keys] of [['Clasificación visual opcional',['HF_API_KEY']],['Chatbot externo opcional',['GROQ_API_KEY','GEMINI_API_KEY']]]) {
  groups.push({ name, state: keys.some(has) ? 'configurado_sin_aceptacion_externa' : 'opcional_sin_configurar', missing: keys.some(has) ? [] : keys });
}
const report = { file: '.env.integracion', valuesPrinted: false, groups, errors };
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
else { for (const item of groups) console.log(`${item.name}: ${item.state}${item.missing.length ? ' — '+item.missing.join(', ') : ''}`); for (const error of errors) console.error(error); }
if (errors.length) process.exitCode = 1;
