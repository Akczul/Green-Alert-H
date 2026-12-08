# Android: flujos funcionales locales

Cambios del 5 y 6 de diciembre de 2026. Evaluación local; no es una nueva entrega ni una aceptación de proveedores o accesibilidad física.

## Preparación e instalación

APK y procedencia: `.local/apk/greenalert.apk`, `apk.json`, `firma.txt`, `secret-check.json`. El constructor conserva la APK anterior en `.local/apk-previous/<sha256>/`. Comparar siempre el hash y la firma antes de `adb install -r`; no desinstalar ni borrar datos. La versión vigente se identifica por su manifiesto, no por un nombre histórico de APK.

```powershell
& '.local/android-tools/platform-tools/adb.exe' get-state
& '.local/android-tools/platform-tools/adb.exe' reverse tcp:8080 tcp:8080
& '.local/android-tools/platform-tools/adb.exe' reverse tcp:8443 tcp:8443
& '.local/android-tools/platform-tools/adb.exe' install -r .local/apk/greenalert.apk
```

El túnel USB hace que `localhost` del teléfono alcance el PC **solo mientras esté conectado**. No abre el servicio a Internet. El perfil local conserva HTTP de laboratorio para la configuración anterior; Google/Microsoft exigen `https://localhost:8443/api` en «Cambiar servidor», con sesión cerrada.

La compilación local puede activar `GREENALERT_LOCAL_TLS_TRUST=true`. Copia **solo** `.local/tls/tls.crt` público, valida CA/firma/nombre/vigencia y registra su huella. El certificado y su clave no se versionan. La confianza adicional de Android se limita a `localhost`; los demás dominios conservan las CA del sistema. No se admiten certificados caducados, hostname incorrecto, TrustAll ni CA de usuario globales. Sin este perfil, la app usa únicamente la confianza normal del sistema.

Para el **navegador del sistema**, el propietario debe instalar personalmente el certificado público `.local/tls/tls.crt` como CA de laboratorio en Android (Ajustes → Seguridad → Más ajustes de seguridad → Instalar certificado → Certificado CA; los nombres dependen del fabricante). Comparar `Get-FileHash .local/tls/tls.crt -Algorithm SHA256` con `localTlsCertificateFileSha256` del manifiesto; `localTlsCertificateSha256` es la huella DER que muestra el visor de certificados, distinta del hash del archivo PEM. **Nunca** copiar `tls.key`. No continuar si el navegador muestra una advertencia TLS. Este paso no se automatiza ni se considera aceptado. Una instalación con dominio público y certificado confiable usa el perfil normal sin CA local.

## Google y Microsoft

Clientes web existentes, secretos exclusivamente backend; ningún secreto OAuth nuevo en Android. Los callbacks de las consolas permanecen:

- Google: `https://localhost:8443/api/auth/google/callback`.
- Microsoft: `https://localhost:8443/api/auth/microsoft/callback`, tenant `common`.

No registrar el esquema Android como callback del cliente web. El servidor, después de validar al proveedor, devuelve un código opaco al esquema `co.greenalert.mobile://login`. Endpoints aditivos `/api/auth/mobile/oauth/{start,authorize,exchange,cancel}`; origen opcional `MOBILE_OAUTH_PUBLIC_ORIGIN`, por defecto el HTTPS de `FRONTEND_URL`. El origen debe coincidir con ambos callbacks. Para otro dominio, registrar sus dos callbacks HTTPS antes de cambiar esa configuración; no hay un dominio público autorizado en esta intervención.

La app genera PKCE S256 y state; guarda la prueba en SecureStore, abre el navegador del sistema y verifica proveedor/intento/state al regresar. La transacción dura 5 minutos; el código, 2 minutos y un canje. Un callback móvil expirado no cae al flujo web. Las validaciones OIDC y la vinculación segura existentes se reutilizan; coincidir por correo no vincula cuentas ni concede privilegios. MFA administrativa se exige antes de emitir sesión; el código del autenticador se introduce personalmente. Las pruebas automatizadas no acreditan un consentimiento real en Android.

## Recorrido funcional

1. Acceso local o federado → Cuenta: rol comprensible, verificación de correo, perfil, avatar, preferencias y política de contraseña del servidor. Las cuentas exclusivamente federadas no muestran cambio de contraseña. El cambio local revoca las sesiones; la salida global requiere confirmación y JWT vigente.
2. «Olvidé mi contraseña»: respuesta neutra. Desde el correo, abrir el enlace **HTTPS** y completar el formulario web existente; después regresar a Android e iniciar sesión. La política se consulta al servidor y el token se retira de la barra de direcciones. No se transfiere el token de recuperación a un esquema Android: otra app podría registrar ese esquema. Un enlace personalizado antiguo solo muestra instrucciones, sin leer ni canjear credenciales. Al regresar, Android comprueba la sesión y el servidor rechaza las sesiones revocadas. No se enviaron correos reales adicionales en esta intervención.
3. Crear: dirección y categoría, GPS opcional, cámara/galería y vista previa. Las evidencias se validan por contenido/tamaño y se conservan en almacenamiento privado. La recuperación de ImagePicker exige un marcador cifrado vigente que coincida con servidor, usuario y finalidad «reporte»; no adjunta capturas de otra cuenta, de avatar o sin vínculo. Se drena el resultado pendiente antes de habilitar el formulario. La selección directa del avatar también comprueba que la sesión no cambió. La cancelación no borra el formulario. El borrador cifrado está separado por servidor/cuenta y expira a las 24 horas; el marcador del selector, a los 10 minutos.
4. Un envío lleva `Idempotency-Key` UUID v4 guardado con el borrador. MySQL reserva `(usuario, operación)` mediante clave primaria. Repetir contenido confirmado devuelve el mismo reporte; otra carga o un resultado incierto responde 409. No hay reintento automático de escrituras. Una operación fallida/incierta no se libera automáticamente: consultar Mis reportes antes de «Descartar borrador». Esto evita repetir Cloudinary; no convierte sus efectos en una transacción distribuida.
5. Mis reportes → detalle: editar contenido o eliminar un reporte propio pendiente, con autorización final del servidor y confirmación para eliminar. Historial mediante Express → Spring Boot → Cassandra. Moderación y administración avanzadas siguen disponibles en web. Una asignación no amplía los permisos del cliente Android.
6. Alertas: bandeja propietaria, paginación, lectura y reporte relacionado. El id de reporte se resuelve mediante unión por UUID; el endpoint de detalle aplica sus permisos. No se abren enlaces externos recibidos en notificaciones.

## Push Android pendiente de configuración pública

No existe `apps/mobile/google-services.json`; esta APK informa que push no está habilitado. La bandeja REST sí funciona. Para activarlo, descargar de Firebase la configuración **pública Android** del proyecto `greenalert-448a1`, paquete `co.greenalert.mobile`, y guardarla en esa ruta ignorada por Git. No usar una cuenta de servicio ni una clave privada. El validador rechaza secretos administrativos/proyecto/paquete incorrectos. Requiere una compilación posterior porque cambia recursos nativos.

El código preparado solicita permiso explícito, registra/rota el token FCM propietario, retira su registro antes del logout y evita que una tarea de otra sesión lo publique. Al expirar sesión descarta notificaciones locales y solicita invalidación nativa; los accesos a recursos siguen autorizándose en la API. No se acredita recepción foreground/background ni comportamiento tras revocación remota sin esta configuración y pruebas físicas.

## Verificaciones reproducibles

```powershell
npm --prefix apps/mobile test
npm --prefix apps/mobile run lint
npm --prefix apps/mobile run typecheck
$env:EXPO_OFFLINE='1'; npm --prefix apps/mobile run check
node scripts/test-mobile-report-idempotency.mjs
node scripts/validate-mysql.mjs
node scripts/check-openapi-local.mjs
node scripts/verificar-salud.mjs
```

La comprobación offline usa los manifiestos del SDK fijado en el lockfile; la consulta online anunció parches disponibles y no se hizo una actualización de SDK durante este cierre. El runner de idempotencia crea MySQL nativo temporal, puerto/base/credenciales propios y cuatro conexiones; nunca usa MySQL80 ni `.env`. La migración `027_report_idempotency.sql` es aditiva y debe aplicarse una vez a bases existentes; no ejecutar el esquema completo sobre ellas.

Construcción final, después de confirmar fuentes móviles y con los 14 servicios saludables:

```powershell
$env:EXPO_PUBLIC_API_URL='https://localhost:8443/api'
$env:EXPO_PUBLIC_ALLOW_HTTP='true' # compatibilidad con el túnel USB anterior
$env:GREENALERT_LOCAL_TLS_TRUST='true'
$env:APK_MEMORY_MIB='2048'; $env:APK_CPU_WORKERS='2'
npm run apk:docker
node scripts/verify-apk-private-data.mjs
```

El controlador conserva al menos 1 GiB libre, dos CPU y un trabajo nativo; no elimina recursos ni volúmenes. Si no alcanza la RAM, el comando opcional `npm run apk:docker:maintenance` comprueba que no hay entrenamientos ni tareas Druid, guarda los montajes y detiene temporalmente **solo** `analytics`, `coordinator` y `middlemanager`. Conserva activos las bases, Express, frontend, Spring Boot, broker e historical. La analítica y la ingestión/reconciliación tienen una ventana de mantenimiento. La reserva y los límites no se reducen; se vuelven a comprobar después de preparar la imagen. Un bloque `finally` restaura los tres servicios, verifica los 14 y compara montajes incluso si falla el compilador. Si se interrumpe el proceso padre, repetir ese comando recupera primero el estado de `.local/apk-maintenance/current.json`. Recuperación directa: `docker compose -p ga-android-20261125223033 --env-file .env.integracion -f compose.datos.yml -f compose.apps.yml start analytics coordinator middlemanager`, seguido de `node scripts/verificar-salud.mjs`.

La APK es de evaluación, no de distribución de producción. El script externo `D:\SUSTENTACION-GREENALERT\RENOMBRAR-A-GREEN-ALERT-H.ps1` queda preparado para ejecutarlo después de cerrar Codex; no se renombra el checkout activo.

Pendientes físicos: instalación de esta APK, CA del navegador, Google/Microsoft y MFA personales, recuperación mediante enlace en Android, captura **confirmada** con cámara, TalkBack (lectura/foco/recorrido táctil) y recorridos de roles que no fueron aceptados físicamente. La evidencia anterior de galería/GPS/acceso/reportes corresponde a la APK anterior y se conserva con esa distinción.

## Resultado técnico del 6 de diciembre

APK construida desde `bd2ee638b53b5c7aedc2009e4d16ef0e0d4ca2ea`: 32.101.919 bytes, arm64, minSdk 24, targetSdk 36, no depurable y firma de evaluación igual a la anterior. SHA-256 `235d904309c905b76ce1800dbc155e73a52ee38d9be94b5c8f630703465dff13`. La búsqueda de 22 valores privados configurados no encontró coincidencias en el bundle. Se conservó la APK anterior. El mantenimiento restauró los 14 servicios y verificó sus mismos volúmenes; no hubo muertes por OOM.

Validaciones: 140 pruebas móviles; suite Express de 904 y dos pruebas HTTP adicionales; cinco pruebas web de recuperación; 65 comprobaciones SQL; 38 contratos históricos de creación (37 equivalentes y un rechazo anticipado documentado por seguridad); 102 operaciones OpenAPI sin faltantes; cuatro pruebas de admisión/mantenimiento. La prueba aislada de idempotencia envió 24 solicitudes concurrentes y obtuvo un solo reporte. El broker desplegado preparó/canceló intentos Google y Microsoft por HTTPS con PKCE, nonce y cookie, sin seguir la autorización externa ni crear sesiones.

Después del mantenimiento se consultaron los cinco motores: lectura MySQL, historial Cassandra por identificador compartido con outbox entregado, agregados persistidos Druid, lectura de ejecuciones e índices MongoDB y escritura/lectura/TTL de una clave Redis propia retirada al finalizar. No se hicieron entrenamientos ni reconciliaciones nuevos. Los detalles y las referencias de funciones/líneas están en `.local/android-autonomo/` y en `D:\SUSTENTACION-GREENALERT\verificacion-funcional\android-autonomo-20261206\`. ADB no detectó un dispositivo al cerrar; la aceptación física de esta APK sigue pendiente.
