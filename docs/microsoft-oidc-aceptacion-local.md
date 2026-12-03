# Microsoft OIDC: configuración y aceptación local

Corte: 1 de diciembre de 2026, America/Bogota. Trabajo desde el HEAD local `e87b178`, exclusivamente en `D:\Green Alerts`. GitHub y la entrega original no se utilizan. Google, Firebase, Cloudinary, MFA, cuentas y volúmenes se conservan.

## Configuración privada

Registro existente **GreenAlert local**, plataforma **Web**, tipos de cuenta **cualquier directorio organizativo y cuentas personales Microsoft**. Autoridad `common`. Callback exacto: `https://localhost:8443/api/auth/microsoft/callback`. Scopes: `openid email profile`. No se solicita Microsoft Graph, `offline_access`, consentimiento forzado ni flujo implícito.

Se leyó el archivo privado realmente existente `D:\Credenciales Green Alert\microsoft-oauth.txt`; la ruta alternativa `D:\GreenAlert-Credenciales` no existe en este equipo. Se incorporaron únicamente `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT=common` y `MICROSOFT_REDIRECT_URI` a `.env.integracion`, ignorado por Git. El secreto permanece en el backend. No se requieren variables `VITE_MICROSOFT_*`. Copia privada anterior en `.local/microsoft-aceptacion`, con ACL para el usuario actual y SYSTEM.

Compose ya transmitía estas cuatro variables al backend. Nginx conserva `/api`, HTTPS y logs sin query strings. Solo se construye y recrea `backend-prod`, sin reconstruir frontend ni motores. La APK conserva su autenticación local; este registro Web no implementa OAuth nativo Android.

## Flujo y correcciones

1. `/api/auth/microsoft/url` obtiene descubrimiento OIDC y genera Authorization Code con PKCE S256, state y nonce aleatorios. El verifier permanece en el servidor; cookie de intento Secure/HttpOnly/SameSite=Lax restringida al callback.
2. El callback exige la cookie del mismo navegador y consume el state una sola vez, antes del intercambio. Los intentos caducan a los diez minutos. Cancelar consume el intento. Reiniciar el backend invalida intentos en curso: comenzar nuevamente desde `/login`.
3. Se canjea el code desde el backend con client secret y verifier. Se verifican firma RS256 y JWKS, audiencia/azp, nonce, exp, nbf, iat, tenant GUID y coincidencia exacta del emisor con metadata y con el emisor de la clave. Hay tolerancia de reloj de 120 segundos; no significa aceptar tokens indefinidamente.
4. La identidad persistida distingue **issuer + sub** mediante una huella SHA-256 versionada en la columna existente `subject`; evita confundir usuarios de dos tenants o sujetos que difieran por mayúsculas. Antes del cambio había cero vínculos Microsoft; no se reinterpreta ningún vínculo previo ni se migra el esquema.
5. **Un correo coincidente jamás vincula automáticamente**, aunque `email_verified=true`. Responde 409, conserva la cuenta y no emite sesión. La vinculación explícita de dos cuentas preexistentes no tiene todavía un recorrido implementado con acreditación de ambas identidades; se mantiene bloqueada. Iniciar con Google y MFA, por sí solo, no vincula Microsoft.
6. Un correo nuevo crea exclusivamente `ciudadano`. Usuario y vínculo se insertan en una transacción MySQL; conflictos y duplicados revierten el alta. Ningún claim `roles` del proveedor asigna permisos locales.
7. Un vínculo previamente establecido conserva el rol local y exige cuenta activa. Si posteriormente se le asigna administración por un mecanismo autorizado, Microsoft pasa por el mismo desafío MFA que Google: no se crea sesión antes del TOTP.
8. El código local de canje es temporal y de un uso; las sesiones propias continúan siendo revocables. Salir de GreenAlert revoca su sesión local; no cierra globalmente la cuenta Microsoft en otros servicios.

## Comprobaciones automatizadas y de infraestructura

- **475/475** pruebas backend, incluidas regresiones Google/MFA y 28 pruebas Microsoft/OIDC. Selección Microsoft más Google: **41/41**.
- **7/7** comprobaciones con MySQL Docker aislado: alta/vínculo, rollback por identidad duplicada, correo duplicado, concurrencia, emisor/sujeto, protección de cuenta administrativa y rol/desactivación. El proveedor de esas pruebas es sintético, con claves RSA de prueba; no acredita aceptación Microsoft real.
- **27/27** regresiones de seguridad con HTTP y MySQL Docker aislados: sesiones, refresh, revocación, jerarquía y permisos. Sintaxis backend correcta.
- Descubrimiento y JWKS públicos de Microsoft: HTTP 200, endpoints HTTPS de `login.microsoftonline.com`, `common`, RS256, scopes esperados y ocho claves públicas en el momento de consulta. Posteriormente un intento real alcanzó la resolución de cuenta después del canje y la validación del ID token; terminó con 409 por correo ya registrado, sin sesión local.

## Incidencias de los intentos personales

El primer intento observado terminó con `server_error` remitido por Microsoft, sin code ni descripción. El mensaje local agrupaba ese fallo con cancelación: se corrigió para explicar el error del proveedor y pedir un intento nuevo, conservando HTTP 400, consumo de state y ausencia de detalles privados. La notificación de consentimiento aportada por el usuario se registra separadamente del inicio local.

El segundo intento terminó con HTTP 409 y el mensaje de correo existente. Esa respuesta se produce después del canje y de verificar el ID token: acredita ese tramo real, pero no un inicio local. La cuenta coincidente es ciudadana con Google vinculado. No se vinculó Microsoft ni se modificó el rol. Se mantiene pendiente elegir un correo no registrado o preparar una vinculación explícita acreditando ambas identidades.

Otro intento devolvió un fallo de comunicación OIDC (HTTP 502). Se diagnosticó dentro del contenedor: la resolución predeterminada devolvía direcciones IPv6 sin ruta (`ENETUNREACH`); la consulta HTTPS por IPv4 respondió 200. Se añadió un transporte exclusivo para Microsoft con `family: 4`, DNS normal, TLS validado, timeout conservado, límite de respuesta y sin seguir redirecciones. No se cambian DNS global, Docker, Google, Firebase ni Cloudinary. Dos rondas de descubrimiento/JWKS desde el contenedor con el adaptador nuevo respondieron 200. La corrección de red requiere repetir posteriormente el recorrido personal; no se presenta como aceptación local completa.

Logs en `D:\SUSTENTACION-GREENALERT\auditoria-final-local\microsoft-*.log`. Resultados sanitizados en [13-microsoft-oidc.md](auditoria-final-local/13-microsoft-oidc.md) y `microsoft-resultados.json`.

## Aceptación real pendiente: otro correo Microsoft

1. Abrir `https://localhost:8443/login` y pulsar **Continuar con Microsoft**. Empezar desde ahí, sin reutilizar una URL de callback antigua.
2. Para probar un alta, elegir una cuenta Microsoft propia cuyo correo **aún no esté registrado en GreenAlert**. El correo ya usado corresponde a una cuenta ciudadana Google y devuelve 409 hasta contar con un recorrido explícito de vinculación; no se debe repetir esperando un alta distinta ni crear otra cuenta innecesaria. Escribir personalmente contraseña, passkey o segundo factor del proveedor; no compartirlos con Codex.
3. Revisar la pantalla de consentimiento de GreenAlert y aceptar los datos básicos solicitados. Si una política del directorio exige administrador o impide el consentimiento, dejar el error abierto; no conceder permisos adicionales ni cambiar políticas para esta prueba.
4. Al volver a GreenAlert, avisar. Se contrastará con SQL el alta ciudadana, un solo vínculo y una sesión; se comprobará que no haya acceso al panel administrativo.
5. Recargar, salir y avisar. Se verificará revocación. Repetir el acceso desde `/login` con la misma cuenta para comprobar que se reutilice el vínculo sin duplicar usuarios.

La MFA administrativa Microsoft está verificada con dobles y comparte la implementación ya aceptada realmente con Google. Para acreditarla realmente con Microsoft haría falta una identidad Microsoft vinculada a una cuenta administrativa mediante un mecanismo explícito autorizado; no se elevará esta cuenta ciudadana solo para completar una prueba. Tampoco se forzará una colisión real con el correo personal del superadministrador.

S02 y S03 permanecen parciales hasta observar y contrastar el login/consentimiento real del segundo proveedor. SMTP conserva `EMAIL_TRANSPORT=json`, con configuración `EMAIL_*` preparada y sin afirmar envío real.

## Referencia técnica

[Microsoft: validación multitenant de issuer y emisor de claves](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens#validate-the-issuer). [Microsoft: OpenID Connect](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc). Las verificaciones de seguridad se aplican al ID token de GreenAlert; no se aceptan tokens de acceso de Microsoft Graph como identidad de la aplicación.
