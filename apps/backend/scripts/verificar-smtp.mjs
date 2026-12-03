// Verificación real opt-in: solo el destinatario autorizado del archivo privado montado.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { verificarConexionSmtp, enviarCorreo, generarTemplateBaseCorreo } from '../src/services/email.service.js';
assert.equal(process.env.EMAIL_TRANSPORT, 'smtp', 'El transporte JSON no acredita SMTP');
assert.equal(process.env.EMAIL_HOST, 'smtp.gmail.com');
assert.equal(Number(process.env.EMAIL_PORT), 587);
const { email } = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
assert.match(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
let stage = 'conexion_tls_autenticacion';
try {
await verificarConexionSmtp();
const html = generarTemplateBaseCorreo({ title: 'Prueba de entrega de GreenAlert', subtitle: 'Validación SMTP de sustentación',
  previewText: 'Este mensaje confirma el envío de prueba solicitado.',
  content: '<div class="message">Este es el mensaje de prueba autorizado para comprobar la entrega de correo de GreenAlert.</div><div class="panel">No contiene contraseñas ni códigos. Confirma su recepción en la aplicación donde estamos trabajando. La recuperación se comprobará con un enlace separado.</div>' });
stage = 'envio';
const info = await enviarCorreo(email, 'GreenAlert · Prueba de entrega SMTP', html,
  'Prueba de entrega GreenAlert solicitada para la sustentación. No contiene contraseñas ni códigos. Confirma que recibiste este mensaje. La recuperación de contraseña se comprobará con otro mensaje.');
assert.equal(info.accepted?.length, 1); assert.equal(info.rejected?.length, 0);
console.log(JSON.stringify({ smtpAuthenticated: true, starttlsRequired: true, smtpAccepted: 1, smtpRejected: 0,
  receptionConfirmed: false, passwordRecoveryCompleted: false, transport: 'Gmail SMTP 587', checkedAt: new Date().toISOString() }));
} catch (error) {
  console.log(JSON.stringify({ smtpAuthenticated: false, stage, code: /^[A-Z0-9_]{1,40}$/.test(error.code ?? '') ? error.code : 'SMTP_FAILED',
    receptionConfirmed: false, passwordRecoveryCompleted: false }));
  process.exitCode = 1;
}
