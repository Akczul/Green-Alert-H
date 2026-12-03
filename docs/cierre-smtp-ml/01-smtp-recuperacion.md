# SMTP y recuperación segura

El servicio conserva Nodemailer y las variables existentes: `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`, `EMAIL_TRANSPORT`. La configuración privada está en `.env.integracion`; no hay equivalentes `VITE_*` para secretos SMTP. `FRONTEND_URL` conserva `https://localhost:8443`.

Gmail usa `smtp.gmail.com:587`, `secure=false`, **STARTTLS obligatorio**, certificado verificado y TLS mínimo 1.2. El remitente visible es **GreenAlert**; el servidor autentica con cuenta Gmail y contraseña de aplicación. Timeouts acotados, depuración desactivada y errores saneados. Las plantillas HTML incluyen una alternativa de texto y no cargan archivos remotos.

## Diagnóstico y corrección de conectividad

Se comprobaron por separado IPv4 e IPv6 desde Windows y Docker, tanto STARTTLS 587 como TLS implícito 465. Windows completó TLS 1.3 por IPv6; IPv4 agotó el tiempo. El contenedor original carecía de ruta IPv6 y devolvía `ENETUNREACH`. No era un bloqueo general de SMTP ni una prohibición del entorno Codex: el mismo proceso Node de diagnóstico pudo negociar TLS desde Windows.

Se añadió **`mail-egress`**, una red IPv6 administrada por Compose y conectada únicamente a Express. La red interna original se conserva. Docker asigna subred ULA dinámica por proyecto; no se fijan direcciones IP de Gmail ni se cambian firewall, antivirus o validación TLS. Nodemailer 10.6.2 resuelve las familias soportadas y utiliza su selección de direcciones; la nueva interfaz/ruta permite elegir IPv6. La integración operativa mantiene **587 STARTTLS**. El puerto 465 se probó para diagnóstico TLS, no sustituyó la configuración solicitada.

La asignación IPv6 dinámica está documentada por [Docker](https://docs.docker.com/engine/daemon/ipv6/#dynamic-ipv6-subnet-allocation). Los cuatro casos por superficie y el envío autenticado se conservan en las evidencias locales, sin valores de credenciales.

## Recorrido de recuperación

`POST /api/auth/forgot-password` valida el formato y devuelve un mensaje uniforme. Una cola volátil de capacidad 20 y un trabajador realiza la búsqueda y el envío. No espera SMTP para responder ni diferencia públicamente si existe el usuario o falla el proveedor. Las cuentas exclusivamente federadas no se convierten en locales mediante este flujo.

El token contiene 32 bytes aleatorios; MySQL guarda únicamente SHA-256 y expiración de 30 minutos. Un nuevo token sustituye al anterior. El enlace nuevo usa `/reset-password#token=...`: el fragmento no se envía en el GET ni queda en el access log HTTP. React lo conserva en memoria y lo retira de la barra; sigue aceptando enlaces previos con query.

`POST /api/auth/reset-password` aplica la política de contraseña. Una transacción SQL consume el hash esperado si no venció, cambia la contraseña, borra el token, incrementa `auth_version` y revoca los refresh tokens. Solo una solicitud concurrente puede ganar. Los roles y factores MFA permanecen intactos. Las solicitudes tienen limitador de cinco intentos por hora en la configuración predeterminada.

## Qué acredita cada evidencia

El 2 de diciembre el usuario confirmó la recepción del mensaje, el cambio personal de contraseña y el nuevo inicio de sesión. El contraste posterior verificó token consumido, `auth_version` incrementada, refresh previo revocado y sesión nueva persistida con rol ciudadano. La contraseña y el enlace nunca se solicitaron al usuario. Ver `evidencias/aceptacion-smtp.json`.

La prueba usa una cuenta local independiente con alias Gmail `+greenalert-prueba`. Recibe mensajes en el mismo buzón, pero GreenAlert identifica el alias completo como una cuenta diferente; así no se cambia ni vincula automáticamente la cuenta Google existente. El destinatario y el cambio del único usuario de prueba fueron autorizados personalmente. No se publican sus direcciones.

Por solicitud del usuario, las contraseñas nuevas requieren **ocho puntos de código Unicode** como mínimo, conservando bloqueo de contraseñas comunes y scrypt. Tras un cambio válido, React precarga en el login el correo exacto de la cuenta recuperada. MFA permanece obligatoria en el servidor para administradores: el formulario TOTP se muestra después de verificar las credenciales primarias, sin consultar públicamente el rol de un correo. Los ciudadanos no ven ese campo.

- `verify()` autenticado: conexión, TLS y autenticación SMTP.
- `sendMail()` con destinatario aceptado: el servidor SMTP aceptó el mensaje. No acredita recepción.
- Confirmación del usuario: recepción en el buzón correcto.
- Cambio personal y contraste SQL/HTTP: recuperación completa, token consumido y sesiones previas rechazadas.

La cola es **volátil**, sin garantía de entrega ante caída del proceso. Un timeout SMTP no certifica que el proveedor no aceptó el mensaje. No se afirma una transacción atómica entre MySQL y Gmail. Consultar el estado real en [verificación](04-verificacion.md).

Código: `apps/backend/src/services/email.service.js`, `src/services/bounded-mail-queue.js`, `src/controllers/auth.controller.js`, `src/modules/identidad/adapters/outbound/password-reset-store.js` y `apps/frontend/src/pages/ResetPassword.jsx`. Pruebas: `smtp-reset-security.test.js`, `password-refresh-revocation.test.js`, `ResetPassword.test.jsx` y `scripts/validate-closure-sql.mjs`.
