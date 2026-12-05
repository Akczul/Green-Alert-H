// Solo presentación y entrega; elegibilidad, expiración, persistencia y cuotas están en el caso de uso.
export function createCorreosCuenta({enviarCorreo,enviarCorreoBienvenida,generarTemplateBaseCorreo,settings}) {
const OTP_MINUTES=10;
const buildOtpEmailHtml = ({ user, otpCode }) => generarTemplateBaseCorreo({
  title: 'Verifica tu correo',
  subtitle: 'Codigo de seguridad de GreenAlert',
  previewText: 'Usa este codigo de 6 digitos para activar tu cuenta.',
  content: `
    <div class="message">
      Hola ${user.nombre}, usa este codigo para verificar tu correo electronico en GreenAlert.
    </div>
    <div style="text-align:center;margin:28px 0;">
      <div style="display:inline-block;background:#ecfdf5;border:1px solid #10b981;border-radius:12px;padding:18px 24px;">
        <p style="margin:0 0 8px;color:#047857;font-size:13px;font-weight:600;">Codigo de verificacion</p>
        <p style="margin:0;color:#064e3b;font-size:36px;letter-spacing:8px;font-weight:800;">${otpCode}</p>
      </div>
    </div>
    <div class="panel">
      <h3>Seguridad</h3>
      <p>Este codigo expira en ${OTP_MINUTES} minutos. Si no creaste esta cuenta, ignora este correo.</p>
    </div>
  `,
});

const buildResetLink = (token) => {
  const baseUrl = settings.frontend() || 'http://localhost:5173';
  const link = new URL('/reset-password', baseUrl);
  if (settings.production() && link.protocol !== 'https:') throw new Error('Recuperación requiere FRONTEND_URL HTTPS');
  link.hash = new URLSearchParams({ token }).toString();
  return link.toString();
};

return {
 bienvenida:(...args)=>enviarCorreoBienvenida(...args),
 verificacion:(user,otpCode)=>enviarCorreo(user.email,'Codigo de verificacion - GreenAlert',buildOtpEmailHtml({user,otpCode})),
 async recuperacion(user,rawToken,RESET_TOKEN_MINUTES) {
 const resetLink=buildResetLink(rawToken);
 const html = generarTemplateBaseCorreo({
        title: 'Recupera tu contrasena',
        subtitle: 'Solicitud de restablecimiento',
        previewText: 'Usa este enlace para crear una nueva contrasena.',
        actionUrl: resetLink,
        actionText: 'Restablecer contrasena',
        content: `
          <div class="message">
            Se recibio una solicitud para recuperar tu contrasena.
            Haz clic en el boton para crear una nueva contrasena.
          </div>
          <div class="panel">
            <h3>Seguridad</h3>
            <p>Este enlace expira en ${RESET_TOKEN_MINUTES} minutos. Si no solicitaste este cambio, ignora este correo.</p>
          </div>
        `,
      });
 await enviarCorreo(user.email,'GreenAlert · Recuperación de contraseña',html,
 `Recuperación de contraseña GreenAlert. Abra ${resetLink} en este equipo. El enlace vence en ${RESET_TOKEN_MINUTES} minutos y solo puede usarse una vez. Si no lo solicitó, ignore este mensaje. Nunca comparta este enlace.`);
 }
};
}
