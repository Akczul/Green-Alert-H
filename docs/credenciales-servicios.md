# Credenciales y configuración de servicios externos

La configuración privada para Docker está en `D:\Green Alerts\.env.integracion`. El ejemplo público es `config/servicios.env.example`. No escribas claves en este documento, en archivos `VITE_*` del servidor ni en el chat.

Ejecuta desde `D:\Green Alerts`:

```powershell
npm.cmd run services:prepare   # añade solo campos faltantes; conserva los valores existentes
npm.cmd run services:check     # muestra nombres faltantes y estados, nunca valores
```

## Qué hace falta realmente

| Servicio | Datos que utiliza el proyecto | Estado comprobado / finalidad |
| --- | --- | --- |
| Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Ya configurado localmente y autenticado; persistencia real de imágenes comprobada. No necesitas volver a dar esas claves. Los campos `CLOUDINARY_FOLDER` y `CLOUDINARY_AVATAR_FOLDER` son carpetas, no credenciales. |
| Firebase Admin, servidor | `FIREBASE_SERVICE_ACCOUNT_JSON` **o** `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` | Falta una cuenta de servicio propia. El SDK `firebase-admin` ya se incluye en las dependencias. Permite enviar push desde la API. |
| Firebase web | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | Configuración pública de una aplicación web del mismo proyecto Firebase que el servidor. Hay que confirmar el proyecto propio; la configuración fija heredada del service worker se retiró. |
| Firebase Web Push | `VITE_FIREBASE_VAPID_KEY` | Clave **pública** de certificados Web Push. Falta; es distinta de la clave privada de la cuenta de servicio. Se necesitan ambas partes para comprobar notificaciones reales. |
| Google OpenID Connect | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`; `VITE_GOOGLE_CLIENT_ID` con el mismo ID público | Cliente web configurado; alta ciudadana y Google → MFA personal → panel global → logout aceptados realmente. Callback: `https://localhost:8443/api/auth/google/callback`. Origen: `https://localhost:8443`. Ver aceptación local de Google para límites pendientes de vinculación. |
| Microsoft OpenID Connect | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT`, `MICROSOFT_REDIRECT_URI` | Configurado en `.env.integracion`. Tenant `common`, Web. Callback: `https://localhost:8443/api/auth/microsoft/callback`. El usuario confirmó posteriormente login real; la identidad Microsoft permanece persistida. Se conserva transporte IPv4 y rechazo de coincidencia de correo sin vinculación explícita. No se repitió consentimiento en el cierre SMTP/ML. |
| Correo SMTP | `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`; `EMAIL_TRANSPORT=smtp` | Gmail `smtp.gmail.com:587`, STARTTLS obligatorio, autenticación y envío reales. Recepción, cambio personal y nuevo login confirmados el 2 de diciembre; SQL/HTTP contrastados. Credenciales privadas en `.env.integracion`. Las variables `SMTP_*` del ejemplo histórico no son leídas por este servicio. Ver `cierre-smtp-ml/04-verificacion.md`. |
| Clasificación visual opcional | `HF_API_KEY`, `HF_IMAGE_MODEL` | Token de Hugging Face con acceso al proveedor/modelo seleccionado. Es independiente del análisis local FastAPI y no es necesario para iniciar los cinco motores. |
| Chatbot externo opcional | `GROQ_API_KEY` y `GROQ_MODEL`, o `GEMINI_API_KEY` y `GEMINI_MODEL` | Se puede configurar uno de los proveedores; no necesitas contratar ambos. Los modelos deben estar disponibles para la cuenta. |
| Facebook heredado, opcional | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `FACEBOOK_CALLBACK_URL` | Ruta heredada adicional. No sustituye a Google/Microsoft para acreditar dos proveedores **OpenID Connect**. |

Leaflet/OpenStreetMap no necesita una clave Google Maps ni Mapbox en la implementación activa. Las contraseñas de MySQL/MongoDB/Redis, tokens internos, `JWT_SECRET` y `MFA_ENCRYPTION_KEY` ya se generan localmente; no se obtienen de Firebase ni Cloudinary.

## Dónde obtener los datos

**Cloudinary:** Console → Settings → API Keys: cloud name, API key y API secret. Ya se conservaron en el archivo privado. [Configuración oficial](https://cloudinary.com/documentation/node_integration).

**Firebase web:** Firebase Console → Configuración del proyecto → General → Tus aplicaciones → aplicación web. Copiar el objeto de configuración a los seis campos `VITE_FIREBASE_*` correspondientes. Estos valores identifican el cliente y son públicos; la cuenta de servicio no lo es.

**Firebase Admin:** Configuración del proyecto → Cuentas de servicio → SDK Admin. La cuenta debe pertenecer al mismo proyecto que la web. Puedes indicar únicamente la ruta local al JSON descargado para que se configure sin pegar su contenido en el chat. Para la alternativa JSON en `.env.integracion`, usar una sola línea entre comillas simples, conservando los `\n` internos de la clave. No poner ese JSON en una variable `VITE_*`. [SDK Admin oficial](https://firebase.google.com/docs/admin/setup/).

**VAPID:** Configuración del proyecto → Cloud Messaging → configuración web / certificados Web Push. Copiar la clave pública en `VITE_FIREBASE_VAPID_KEY`. [Guía oficial](https://firebase.google.com/docs/cloud-messaging/web/get-started).

**Google:** Google Cloud / Google Auth Platform → clientes OAuth → aplicación web. Configurar pantalla de consentimiento, usuarios de prueba cuando corresponda, origen y callback exactos indicados arriba. No hace falta habilitar la antigua Google+ API. [OpenID Connect oficial](https://developers.google.com/identity/openid-connect/openid-connect).

Actualización Google del 30/11: cliente web configurado en el archivo privado, flujo con PKCE S256 y sin acceso offline/consentimiento forzado. Ver [resultados automatizados, aceptación real y casos pendientes](google-oidc-aceptacion-local.md).

**Microsoft:** Entra → Registros de aplicaciones → aplicación → Información general (Client ID y tenant), Autenticación (plataforma Web y callback) y Certificados y secretos (valor del secreto). No confundir plataforma Web con SPA para este callback de servidor. [Registro oficial](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app).

Actualización Microsoft del 01/12: se configuraron las cuatro variables existentes desde el archivo privado. Solo se reconstruyó/recreó `backend-prod`; el secreto no existe en el frontend y no se requieren variables `VITE_MICROSOFT_*`. El documento [Microsoft](microsoft-oidc-aceptacion-local.md) conserva intentos históricos. El 02/12 el usuario confirmó que ambos proveedores permiten login real; ver el contraste de identidad conservada en [cierre](cierre-smtp-ml/04-verificacion.md). Google, Firebase y Cloudinary no se reconfiguraron.

**SMTP:** el proveedor debe suministrar host, puerto y credencial de envío; no se puede deducir la contraseña del correo. Para servicios con verificación en dos pasos puede ser necesaria una contraseña de aplicación o una credencial SMTP específica. No enviar correos de prueba a personas sin definir primero el destinatario autorizado.

Actualización SMTP del 02/12: se leyó el archivo privado `D:\Credenciales Green Alert\smtp.txt` sin mostrar sus valores. Express conserva sus variables `EMAIL_*`. La red Compose `mail-egress` aporta ruta IPv6 porque en esta conexión IPv4 agotaba el tiempo. No se fijaron IP de Gmail ni se desactivó TLS. Una cuenta local ciudadana con alias autorizado permitió probar recuperación sin modificar la cuenta Google del mismo buzón. Aceptación completa confirmada; no volver a enviar mensajes ni regenerar secretos sin una necesidad concreta.

## Aplicar y comprobar

1. Completar únicamente el archivo privado `.env.integracion` y ejecutar `npm.cmd run services:check`.
2. Reconstruir los servicios afectados desde esta carpeta, manteniendo el sandbox: `docker compose -p ga-android-20261125223033 --env-file .env.integracion -f compose.datos.yml -f compose.apps.yml up -d --build backend-prod frontend`.
3. Las variables `VITE_*` se incorporan al **build**: reiniciar un frontend antiguo no cambia su configuración. El service worker ahora toma la misma configuración pública y versión SDK que la web.
4. Verificar login real con consentimiento en cada proveedor, correo recibido por un destinatario autorizado y push en primer/segundo plano y al cambiar de cuenta. La presencia de campos no acredita esos recorridos.

Firebase se utiliza actualmente para push web/API. La APK Android se autentica contra la API propia y almacena su sesión en SecureStore; no se debe incrustar la cuenta Admin en ella. El push nativo Android no está implementado ni acreditado por configurar la web.

Al cerrar sesión web se retira primero el token FCM propio mediante una petición autenticada con CSRF; si la API falla, la sesión se conserva para reintentar. La referencia del dispositivo se conserva para poder retirarla también después de recargar; no es un JWT ni un refresh token. La baja no puede desactivar tokens pertenecientes a otra cuenta. Verificación local: `evidencias/fcm-http-mysql.json` en la carpeta de sustentación; falta comprobar la recepción real con Firebase.

GitHub y `D:\ENTREGA-GREENALERT` permanecen intactos. No compartir `.env.integracion`, `config` privado de sustentación, certificados ni JSON de cuentas de servicio en el ZIP del código.

## Protección de contraseñas (fase 2)

`PASSWORD_BREACH_CHECK_ENABLED=true` habilita Pwned Passwords sin clave de API. Solo se consulta un prefijo SHA-1 de cinco caracteres, con relleno; ver [privacidad, fallos y pruebas](seguridad-permisos-concurrencia.md). El corpus offline opcional usa `PASSWORD_COMPROMISED_SHA256_FILE` y `PASSWORD_COMPROMISED_SHA256_DIGEST`; guardarlo exclusivamente en `.local/password-security/`, montado de solo lectura. Ninguno de estos cambios modifica OAuth, SMTP, Firebase o Cloudinary.
