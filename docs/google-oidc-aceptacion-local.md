# Google OIDC: configuración y aceptación local

Continuación vigente: [Google y MFA administrativa](auditoria-final-local/12-google-mfa.md). La cuenta Google conserva superadministración y el factor/QR original. Google → TOTP introducido personalmente → recarga → panel global → logout revocado ya aprobaron realmente; también se verificó una nueva cuenta Google ciudadana. La primera vinculación con una cuenta local previa y la cancelación personal siguen pendientes. Los resultados siguientes corresponden al corte anterior.

Corte: 30/11/2026 (America/Bogota), desde el commit `10c2f4cc7ce15b5a1000dfed462479b6e4464a75`. Solo se intervino Google. Firebase, Cloudinary, Microsoft y los demás valores del entorno se conservaron sin cambios. No se contactó GitHub ni se modificó la entrega original.

**Estado vigente:** aceptación real aprobada para alta ciudadana con Google, sesión tras recarga, logout con revocación y segundo acceso sin duplicado. Vinculación de una cuenta local previa y MFA administrativa con Google real siguen pendientes de cuentas de prueba adecuadas. Las pruebas automatizadas de ambos casos ya aprobaron; no se presentan como aceptación real.

## Configuración privada

La ruta propuesta `D:\GreenAlert-Credenciales\google-oauth.json` no existía. Se identificó un solo JSON de cliente OAuth web en la carpeta previamente indicada, `D:\Credenciales Green Alert`, y se validaron tipo, origen y callback antes de leer las credenciales. El original no se modificó.

Se completaron exclusivamente `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` y `VITE_GOOGLE_CLIENT_ID` en `D:\Green Alerts\.env.integracion`, ignorado por Git. El ID público coincide en backend/frontend; el secreto se inyecta solo al backend mediante Compose. El callback es `https://localhost:8443/api/auth/google/callback`. Se conservó una copia privada anterior en `.local/google-aceptacion/env.antes`, fuera de seguimiento y de los artefactos públicos. No compartir ese respaldo.

Se reconstruyeron únicamente `backend-prod` y `frontend` del proyecto sintético existente `ga-android-20261125223033`; se recrearon con `--no-deps --no-build --pull never`. No se migraron bases ni se modificaron volúmenes. Las variables Vite requieren reconstrucción, no solo reinicio.

## Cambio acotado del flujo

Se conserva Authorization Code/OIDC, state temporal de un uso, nonce, cookie Secure/HttpOnly/SameSite=Lax acotada al callback y validación del ID token. Se añadió PKCE S256: verificador aleatorio exclusivamente en la transacción del servidor, challenge público en autorización y verificador en el intercambio por tokens. Reiniciar el backend invalida intentos previos; iniciar de nuevo desde la pantalla de acceso.

Se retiraron `access_type=offline` y `prompt=consent`: GreenAlert no utiliza refresh tokens de Google ni llama a sus APIs en segundo plano. Sus sesiones renovables son propias. Google puede seguir mostrando consentimiento cuando corresponda; no se solicita `prompt=none`. Se mantienen los scopes `openid email profile` y los endpoints heredados existentes.

Se añadió respuesta genérica ante cancelación del proveedor, sin reflejar detalles remotos. Una cuenta desactivada se rechaza antes de modificar su vínculo Google. El rol sigue siendo local; las cuentas nuevas se crean como ciudadano. La MFA administrativa continúa siendo un paso posterior a Google, antes de crear la sesión.

Referencias: [Google, flujo de servidor y acceso offline](https://developers.google.com/identity/protocols/oauth2/web-server), [OpenID Connect y consentimiento](https://developers.google.com/identity/openid-connect/openid-connect). El SDK instalado admite `codeVerifier` en `getToken`.

## Resultados automatizados

| Prueba | Resultado | Alcance real |
| --- | --- | --- |
| Backend | 435/435 aprobadas | Incluye altas/vinculación, conservación de los cuatro roles, conflictos, cuenta desactivada, correo no verificado, PKCE, cancelación, replay, sesión/logout y MFA. Google/SQL son dobles en estas pruebas unitarias. |
| Frontend | 51/51 aprobadas | Pruebas automatizadas; sin consentimiento real de Google. |
| Sintaxis | 211 archivos JavaScript válidos | No es compilación ni disponibilidad remota. |
| Build Docker | Backend y frontend aprobados | Solo esos dos servicios reconstruidos. |
| HTTPS/Nginx/API | Aprobado usando certificado local como CA explícita | Parámetros OAuth/scopes/callback, cookie protegida, cancelación, state faltante y replay rechazados. |
| Separación de secretos | Aprobada | Se inspeccionaron 74 archivos públicos JS/HTML/CSS/JSON/map del contenedor y su entorno; el secreto Google no aparece. Solo el ID público está en el bundle. |
| MySQL del sandbox sintético | Cuatro comprobaciones aprobadas | Alta ciudadana y sesión persistidas; logout revoca JWT; vínculo sin duplicado conserva moderador; admin sin TOTP no crea sesión y con TOTP real cifrado sí. El proveedor Google se sustituyó por un doble en un proceso separado; no se cambió el proceso HTTP activo. |

Las cuentas sintéticas de MySQL quedaron desactivadas, con rol ciudadano y sesiones revocadas; se conservaron sus rastros. El primer intento SQL falló por omitir `avatar_url:null` en el fixture directo y se corrigió el fixture, sin alterar el contrato del modelo. No se cuenta ese intento como aprobado. Las evidencias no contienen contraseñas, JWT, refresh tokens, verificadores PKCE, TOTP ni datos de cuentas Google reales.

Resultados: `.local/google-aceptacion/configuracion.json`, `docker.json`, `mysql.log`. Los logs de pruebas/build se conservan en `D:\SUSTENTACION-GREENALERT\auditoria-final-local\google-backend-tests.*` y `google-build.*`.

## Historial del bloqueo inicial

Al abrir inicialmente la URL en Brave, se observó `ERR_CERT_AUTHORITY_INVALID` y el título «Error de privacidad». El certificado estaba vigente, pero ausente de los almacenes de confianza. El usuario autorizó explícitamente importar el certificado revisado; se verificó su huella antes de importarlo a `Cert:\CurrentUser\Root`. No se importó al almacén de la máquina, no se regeneró TLS ni se desactivó la validación del navegador.

Certificado `CN=localhost`, huella `DB004514920F11A048C21DE67088A673E02A1739`, vigente del 25/11/2026 al 25/11/2027. Tras la importación autorizada, una pestaña nueva abrió el login sin advertencia y alcanzó el selector de cuentas de Google para GreenAlert. La confianza afecta a las aplicaciones que usan el almacén del usuario y debe conservarse solo mientras se necesite este laboratorio.

## Aceptación real observada

El usuario completó personalmente la autenticación Google y confirmó el regreso. Después se observaron los siguientes resultados, sin sustituir al proveedor:

| Caso | Resultado observado | Evidencia y límite |
| --- | --- | --- |
| Autorización/callback reales | Regreso a `https://localhost:8443/dashboard` | Google real, sin doble del SDK ni cambios en el proceso HTTP. El intercambio con PKCE y la validación OIDC configurados produjeron una sesión local utilizable. |
| Alta | Usuario OAuth reciente, activo, con correo verificado y rol ciudadano | MySQL real, sin imprimir correo, nombre, Google sub, hashes de contraseña ni tokens. |
| Persistencia de sesión | Dashboard autenticado después de recargar | Rol ciudadano visible; una sesión activa en MySQL antes de logout. |
| Logout | Retorno a la web pública y sesión previa revocada en MySQL | Intentar `/dashboard` después redirigió a `/login`. No se reutilizó ni exportó el JWT del navegador. |
| Segundo acceso | Regreso al dashboard con la misma cuenta Google ya autorizada | Mismo registro local, una sola cuenta por identidad Google, rol ciudadano y una nueva sesión activa. No volvió a mostrarse consentimiento forzado. |
| Estado final | Dashboard autenticado disponible para el usuario | No se creó ni modificó ningún reporte ni se elevaron roles. |

La identificación de la cuenta para la comprobación SQL exigió una única cuenta Google real reciente en el sandbox; los fixtures sintéticos quedaron excluidos. Los identificadores internos temporales usados para relacionar la sesión antes/después no se incluyen en las evidencias públicas. No se conservaron capturas con nombre/correo ni valores de cookies, JWT, refresh tokens o TOTP.

Evidencias sanitizadas: `D:\SUSTENTACION-GREENALERT\auditoria-final-local\google-oidc\aceptacion-real.json` y `confianza-tls.json`. Este corte sustituye el indicador histórico `realGoogleAcceptance=false` del resultado anterior; no modifica las evidencias del intento inicial.

## Casos reales pendientes: intervención del usuario

Para completar los casos adicionales se necesitan identidades/cuentas adecuadas y participación personal. No se debe convertir la cuenta ciudadana recién creada en administrador como atajo de aceptación.

1. Vinculación: usar una cuenta Google cuyo correo coincida con una cuenta local activa sin otro Google vinculado. Confirmar que se conserva el usuario y su rol. No compartir contraseñas ni elevar roles para preparar esta prueba.
2. MFA: usar un administrador ya autorizado y enrolado, completar Google y comprobar que la aplicación exige TOTP antes de acceder. Introducir personalmente el código del autenticador. Si no hay administrador de prueba enrolado, ese caso queda pendiente.
3. Cancelación real: cancelar una autorización en Google y comprobar error controlado y posibilidad de iniciar otro intento. El callback de cancelación ya se comprobó mediante HTTPS con parámetros sintéticos; no se confunde con un rechazo real del proveedor.

Solo se registrará aceptación real con resultados observados, sin correos, nombres personales, tokens ni capturas de contraseñas. La APK conserva su autenticación propia; esta tarea no incorpora Google nativo en Android ni configura Microsoft Entra ID.
