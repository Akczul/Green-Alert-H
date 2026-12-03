// Aceptación real del adaptador con un logo público; crea y elimina solo su propio activo sintético.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import dotenv from '../apps/backend/node_modules/dotenv/lib/main.js';
const vars = dotenv.parse(await readFile(new URL('../.env.integracion', import.meta.url)));
for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
  assert.ok(vars[key], `Falta ${key}`); process.env[key] = vars[key];
}
const output = process.env.GREENALERT_CLOUDINARY_OUTPUT; assert.ok(output, 'Indicar salida de evidencia');
await mkdir(output, { recursive: true });
const { uploadFileBuffer, deleteFileByPublicId } = await import('../apps/backend/src/services/cloudinary.service.js');
const buffer = await readFile(new URL('../apps/mobile/assets/logo.png', import.meta.url));
const sha = data => createHash('sha256').update(data).digest('hex');
const result = { checkedAt: new Date().toISOString(), realProvider: true, syntheticPublicLogo: true, uploaded: false, downloadedMatches: false, cleanup: 'no_iniciada' };
let asset;
try {
  asset = await uploadFileBuffer({ buffer, originalname: 'logo-sintetico.png', mimetype: 'image/png', size: buffer.length, folder: 'green-alert/auditoria-final-local', publicId: 'validacion-' + randomBytes(8).toString('hex') });
  result.uploaded = Boolean(asset.public_id && asset.secure_url);
  const response = await fetch(asset.secure_url, { signal: AbortSignal.timeout(30000) }); assert.equal(response.status, 200);
  const remote = Buffer.from(await response.arrayBuffer());
  result.downloadedMatches = sha(buffer) === sha(remote); result.contentSha256 = sha(remote); assert.equal(result.downloadedMatches, true);
} catch { result.failure = 'No se completó la aceptación de subida/descarga. Revisar el proveedor sin imprimir credenciales.'; process.exitCode = 1; }
finally {
  if (asset?.public_id) {
    try { result.cleanup = (await deleteFileByPublicId(asset.public_id, { resourceType: 'image' })).result; }
    catch { result.cleanup = 'pendiente'; process.exitCode = 1; }
  }
  await writeFile(output + '/resultado.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
}
