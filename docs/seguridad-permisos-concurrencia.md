# Fase 2: seguridad, permisos y concurrencia

Verificación del 5 de diciembre de 2026. Alcance: S07, S24, S30, S35 y D38. Fuentes de implementación: commit local `e06a8ccbc45a863e9f5a3b81410afd764b4bdecc`, publicado como `8ccb98c8128c6e3ce40f44167443d504a50666aa`. El mapa de funciones, líneas y resultados está en [la evidencia verificable](evidencias/fase2-seguridad-concurrencia.json). Las líneas corresponden a ese commit, no a futuras modificaciones.

## Cambios y garantías

| Criterio | Implementación y prueba | Resultado |
| --- | --- | --- |
| S07 | Lista común local versionada, variantes y corpus SHA-256 opcional con digest; comprobación de filtraciones en el adaptador `breached-passwords.js` | Cumple en la configuración desplegada |
| S24 | Gestión existente de usuarios y roles conservada; parámetros persistentes, control de revisión y auditoría atómicos | Cumple |
| S30 | 98 puertas por ruta/método, cuatro roles, 44 escenarios de propiedad/ámbito; sesiones, revocación, carreras y accesos horizontales con MySQL real aislado | Cumple en los casos y categorías de objetos acreditados |
| S35 | Identidades individuales, MFA administrativo y autoría de auditoría; sin modificar credenciales ni crear administradores adicionales | Parcial: custodia personal pendiente |
| D38 | Admisión y colas acotadas, deadlines, cancelación pertinente y recuperación de recursos en los tres backends | Cumple |

S30 combina pruebas de las puertas HTTP, reglas de objetos y persistencia. No significa una demostración formal de todas las intercalaciones posibles ni que cada combinación use una solicitud de negocio válida: los positivos se comprueban en sus casos funcionales y los rechazos en la matriz.

### Contraseñas comunes y filtradas

`PASSWORD_BREACH_CHECK_ENABLED=true` activa [Pwned Passwords](https://haveibeenpwned.com/API/v3#PwnedPasswords), gratuito y sin credencial adicional. El backend envía exclusivamente los primeros cinco caracteres SHA-1, pide `Add-Padding: true` y compara el sufijo localmente. No envía correo, contraseña, hash completo ni datos de cuenta. El proveedor puede observar el prefijo y la dirección de salida del servidor. No hay consultas mientras se escribe en el formulario ni búsquedas de correos.

Máximo cuatro rangos en curso, sin cola adicional; un mismo rango comparte llamada. Timeout de cuatro segundos, cuerpo máximo de 2 MiB, caché de 32 rangos durante diez minutos, sin persistir hashes de candidatos ni registrarlos en logs. Ante indisponibilidad o respuesta inválida, registro/cambio/restablecimiento responden 503 antes de guardar la contraseña. Login de cuentas existentes conserva scrypt y no consulta este servicio. SHA-1 se usa para identificar entradas del corpus, no para almacenar contraseñas.

El corpus offline adicional sigue siendo opcional: `PASSWORD_COMPROMISED_SHA256_FILE` contiene SHA-256 por línea y `PASSWORD_COMPROMISED_SHA256_DIGEST` permite fijar el SHA-256 del archivo. Admite BOM/CRLF y duplicados; rechaza archivo vacío, formato inválido, digest distinto y más de 32 MiB. Guardarlo en `.local/password-security/`, montado como `/run/password-security` de solo lectura. La lista común y su procedencia permanecen en `identidad/adapters/outbound/data/SOURCE.md`. Desactivar el servicio remoto limita la cobertura al corpus local; ninguna lista garantiza detectar toda filtración futura.

Se verificó la consulta real desde Windows y desde el contenedor usando únicamente una contraseña pública conocida. Las pruebas automatizadas usan respuestas sintéticas, no contraseñas de usuarios ni la red.

### Parámetros y cambios administrativos

En Gestión de Usuarios, el superadministrador dispone de Parámetros operativos. Solo se permiten `usuarios.pagina_por_defecto` y `auditoria.pagina_por_defecto`, enteros de 10 a 100. No incluyen secretos ni opciones para desactivar seguridad. Afectan consultas sin un límite explícito; la lista de usuarios toma el nuevo tamaño al actualizar la primera página.

`GET /api/admin/parametros` lista valores y revisiones; `PATCH /api/admin/parametros/:clave` recibe `{valor, revision}`. Una revisión obsoleta devuelve 409. El cambio y su entrada `cambiar_parametro` en `admin_audit` se confirman juntos. La bitácora conserva sus protecciones contra UPDATE/DELETE.

Los cambios de rol/estado vuelven a cargar y bloquear actor y destino dentro de la transacción. Comprueban versión de permisos, actividad, ámbito, estado anterior y conservación de un superadministrador activo. Una revocación o traslado de ámbito entre la lectura y la escritura no permite ejecutar un cambio con permisos anteriores. El orden de bloqueo administrativo es común.

Para instalaciones existentes, aplicar exclusivamente la migración aditiva 026, después de construir el backend actualizado:

```powershell
docker compose -p ga-android-20261125223033 --env-file .env.integracion -f compose.datos.yml -f compose.apps.yml exec -T backend-prod node scripts/migrar-parametros.mjs
```

Es idempotente y conserva valores y cuentas. No ejecutar el esquema completo sobre la base existente. Las bases nuevas reciben la tabla y los valores iniciales mediante el esquema/Compose. La migración se aplicó al entorno local y se repitió sin sobrescribir sus valores.

### Concurrencia y fallos

| Backend | Límites y comportamiento |
| --- | --- |
| Express | 128 conexiones HTTP; recepción 30 s, cabeceras 10 s, inactividad 300 s. MySQL: 10 conexiones, cola 50, conexión 5 s, SELECT 10 s y espera de bloqueos 10 s. Redis: 16 órdenes pendientes y espera del consumidor 600 ms; el cupo se mantiene hasta terminar la orden. Outbox: lotes de 1–128, cuatro publicaciones simultáneas, reintentos persistentes y liberación incluso si falla RELEASE_LOCK. |
| FastAPI | Pool CPU existente de 1–4 procesos y admisión acotada. Un timeout o cancelación del cliente conserva el cupo hasta terminar el hijo; no se afirma que una cancelación HTTP detenga un cálculo nativo. Rechazo 429 por saturación, 504 por deadline, 503 por pool roto/cerrado. Un pool roto requiere reiniciar el servicio; no se reejecuta silenciosamente un entrenamiento. Mongo conserva sus deadlines y pool acotado. |
| Spring Boot | Executor existente con trabajadores/cola configurables y acotados. Deadline total de lote 30 s; cancelación de futuros pendientes y purga de cola. Cassandra conserva timeout 5 s; Druid sus deadlines existentes. Una reconciliación a la vez. Tomcat: 32 hilos, 64 conexiones y cola de aceptación 32. Los lotes pueden ser parciales: reintentar IDs originales. |

Una espera máxima de recepción HTTP no equivale a un timeout del cálculo. Las escrituras MySQL usan límites del motor y transacciones; no se simula su cancelación mediante una carrera de promesas. Las recuperaciones verificadas incluyen saturación, errores, cancelación de consumidor, liberación de locks/conexiones y un deadline real de 30 segundos en Spring.

## Resultados y repetición

- Backend: **864/864** en la revisión inicial y **66/66** focalizadas tras el rechazo adicional de claves heredadas del prototipo; incluye guardas arquitectónicas, 98 pruebas por ruta/método y escenarios de propiedad/ámbito.
- Seguridad Express/MySQL aislados: **32/32** comprobaciones, con **64** rechazos anónimos y **98** rechazos por rol dentro de la matriz HTTP real.
- FastAPI: **10/10** específicas; Spring Boot: **15/15**, incluido timeout real del lote, autenticación interna y separación del token de reconciliación.
- React: **6/6** específicas y lint sin warnings. OpenAPI: **98/98** operaciones; **71/71** contratos históricos de respuestas.
- Compilación de las cuatro imágenes afectadas y **14/14** servicios persistentes saludables. No se recompiló la APK ni se reconfiguraron los proveedores existentes.
- HTTPS automatizado: administrador sin TOTP rechazado, factor existente aceptado, ciudadano sin reto administrativo, permisos y logout comprobados. Esto no es una aceptación humana nueva.

Comandos: `npm --prefix apps/backend test`; `node scripts/validate-security.mjs` (MySQL temporal propio); `npm --prefix apps/frontend test -- src/components/admin/ParametrosAdmin.test.jsx src/pages/AdminPanel.test.jsx src/services/api.security.test.js`; `npm --prefix apps/frontend run lint`; `node scripts/check-openapi-local.mjs`; `node scripts/validate-openapi-fixtures.mjs`; `node scripts/verificar-salud.mjs`. Las pruebas Python/Java se ejecutaron en sus imágenes locales, con fuentes de prueba montadas y red deshabilitada; sus invocaciones y resultados están en la evidencia JSON.

## Única intervención humana de estos criterios

Para completar S35, cada integrante que deba administrar necesita una identidad personal identificable y debe custodiar individualmente contraseña y autenticador. El superadministrador asigna explícitamente el rol y ámbito; cada titular realiza su propio enrolamiento MFA. Las cuentas demo se mantienen como demostración, no como credenciales compartidas del equipo. No se modificaron tus credenciales ni se inventaron integrantes.

La evidencia humana pendiente es la identificación del titular de cada cuenta administrativa, su declaración de custodia individual y una demostración de acceso propio y auditoría atribuible. Nunca entregar contraseñas, semillas, QR ni códigos MFA en informes o en el chat. Los scripts de respaldo pendientes se conservaron fuera de esta fase y fuera de la publicación.
