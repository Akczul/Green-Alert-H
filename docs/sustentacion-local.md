# Sustentación local de GreenAlert

Actualización: 30 de noviembre de 2026. Este registro sustituye las limitaciones Android anteriores solo en los recorridos comprobados aquí. La versión académica y sus informes se conservan como historia; no se publican estos cambios.

## Organización de carpetas

La única copia activa es `D:\Green Alerts`, rama local `feat/cierre-definitivo`, vinculada a este chat. Los tres backends, el frontend web, Android, Compose y sus dependencias están integrados en este árbol. El Git local independiente conserva los historiales y no tiene remotos configurados.

La inspección de los doce worktrees confirmó que todos sus commits anteriores son ancestros de la copia activa y que las copias antiguas no contienen modificaciones pendientes de código seguido. No fue necesario mezclar sus archivos otra vez. Las ramas `analytics`, `events`, `mobile` y `security` se trasladaron con `git worktree move` a `D:\SUSTENTACION-GREENALERT\archivo\worktrees`; se conservaron también los archivos ignorados. Dos carpetas de compilaciones anteriores quedaron en `archivo\compilaciones`.

Las cinco copias numéricas de Codex y la integración anterior se archivaron en `D:\SUSTENTACION-GREENALERT\archivo\worktrees`. Se verificó el SHA-256 de cada archivo antes de retirar las ubicaciones originales; los SDK, cachés y evidencias ignorados se conservaron. La copia original y su historial compartido están en `archivo\repositorio-original`, con referencias reparadas y comprobación de conectividad Git correcta. El árbol activo usa sus propios metadatos en `config\historial-git` y no depende del checkout original.

Quedan dos residuos externos sin uso de desarrollo: `C:\Users\Akczul\.codex\worktrees\ga-cierre\cache-retirada`, tras el retiro incompleto por rutas largas, y la antigua carpeta `D:\Juan Diego\7. Septimo Semestre\GreenAlert3.0`, parcialmente vaciada y bloqueada por otro proceso. Esta última contiene un aviso que dirige a `D:\Green Alerts`. No se forzaron permisos ni se terminó ningún proceso ajeno. La revisión automática rechazó operaciones de eliminación; no se reintentaron mediante otro mecanismo. El proyecto diferente `Arquitectura de Software\Green_Alert` se conserva como trabajo independiente, fuera del código activo.

`D:\SUSTENTACION-GREENALERT\LEEME-ORGANIZACION.md` explica la estructura y `ABRIR-PROYECTO-ACTIVO.cmd` abre la copia correcta. Las herramientas ADB se copiaron con hash verificado a `tools\adb`, evitando depender del SDK de un chat anterior. El proyecto distinto de Arquitectura de Software identificado en `procedencia.md` no se incorpora a GreenAlert 3.0.

## Android comprobado en hardware

Samsung SM-A055M, Android 15/API 35, arm64-v8a. APK release con bundle incorporado, sin Metro ni Expo Go; firma V2 de evaluación, no firma de publicación.

APK actual: `D:\SUSTENTACION-GREENALERT\apk\greenalert.apk`, 31 508 563 bytes. SHA-256: `c558a6ad015bcd089bae2c0551b736bd78db876d65c049c58afa5a07bb745d71`. Fuentes móviles del commit local `3739d44d8ba515a9cc1853f0dedb6b244c77ffc0`; manifiesto y firma en esa misma carpeta. Los commits posteriores que solo cambien otras aplicaciones o documentación no modifican ese árbol móvil.

| Recorrido real | Resultado observado |
| --- | --- |
| API LAN, login y consultas | Acceso a la API de laboratorio, perfil sintético, listado propio y detalle reales |
| Galería y persistencia | Logotipo comprobado visualmente antes del envío; reporte 5, evidencia 2, PNG en Cloudinary, HTTP 200, 267 502 bytes y hash idéntico al de MySQL |
| Cámara y persistencia | Captura real devuelta al formulario; reporte 6, evidencia 3, JPEG en Cloudinary, HTTP 200, 277 288 bytes y hash idéntico al de MySQL |
| Visualización remota | La APK actual descargó y mostró la fotografía del reporte 6 en su detalle |
| GPS | Coordenadas reales obtenidas y retiradas antes del envío; MySQL confirma ausencia de coordenadas en el reporte 6 |
| Permisos denegados | Revocación temporal de cámara y ubicación: avisos con alternativas de galería/dirección, sin capturas ni coordenadas inventadas |
| Restauración | Reinicio del proceso recuperó el perfil desde SecureStore y API real |
| Rotación | JWT de 90 segundos solo en el sandbox; antes de logout había 43 renovaciones emitidas, 42 revocadas y una activa |
| Caída y recuperación de API | Logout informó error y conservó la sesión; al recuperar el backend, el reintento volvió al acceso |
| Revocación | Después de logout: 43 renovaciones revocadas y cero activas; reiniciar mantuvo el acceso sin sesión |

Los permisos, la orientación y el ajuste de pantalla se restauraron tras las pruebas. El PIN no se modificó. La primera selección de galería de esta sesión fue incorrecta: su prueba se retiró, se eliminó el objeto remoto recién creado y se marcaron eliminados lógicamente su evidencia y reporte. No acredita una imagen sintética. Las pruebas válidas son las de los reportes 5 y 6; el registro conserva explícitamente el intento retirado.

## Correcciones y validación

El formulario utiliza `File` de Expo para multipart: el descriptor URI heredado no transportaba el archivo con el fetch de Expo 58. El detalle incorpora carga, fallo y reintento, y cancela la visualización pendiente a los 45 segundos para evitar un panel vacío indefinido. Un config plugin fija plazos de conexión/lectura/escritura en el cliente Android, conservando la validación TLS y las direcciones proporcionadas por DNS. La red del teléfono respondió a IPv4 y no al sondeo IPv6; es una explicación probable de la espera, no una captura que demuestre el trayecto TCP exacto.

Lint y revisión de tipos móviles pasaron; Jest aprobó 62 pruebas en seis suites, incluida la recuperación de imágenes fallidas y sin respuesta. Prebuild limpio e incremental pasaron; el plugin se aplicó una sola vez. La compilación Linux/Docker ejecutó 567 tareas, 42 nuevas y 525 reutilizadas. La receta incremental de `D:\SUSTENTACION-GREENALERT\build` aplica prebuild con `--no-clean`, conserva las dependencias nativas de la imagen local y verifica firma, ABI y bundle. El Dockerfile normal del repositorio sigue permitiendo una compilación completa.

La comprobación de versiones de Expo señala actualizaciones menores disponibles en cinco dependencias. No equivale a lint/tipos/Jest: queda pendiente reconciliar esas versiones y recompilar/aceptar de nuevo los componentes nativos antes de darlas por actualizadas.

El 30 de noviembre se contrastaron `expo-file-system`, `expo-location`, `expo-router` y `jest-expo` con el manifiesto incluido en el SDK instalado: sus versiones coinciden. `expo install --check` sin red respondió «Dependencies are up to date», pero advirtió expresamente que su validación offline no es fiable. Se conserva esa advertencia y no se usa como sustituto de las recomendaciones en línea anteriores. No se cambiaron dependencias ni se recompiló la APK ya aceptada.

## Recuperación de eventos e integración

El contacto Cassandra conserva ahora el nombre DNS mediante `InetSocketAddress.createUnresolved`. La prueba real del sandbox cambió su IP de `172.18.0.9` a `172.18.0.16`: el historial del reporte 6 volvió a responder HTTP 200 con los mismos identificadores de evento, sin cambiar el contenedor ni la fecha de inicio del proceso events. Maven aprobó sus seis pruebas. Evidencia: `D:\SUSTENTACION-GREENALERT\evidencias\reconexion-events.json` y su runner local en `build`.

La primera repetición integral aprobó 15 de 16 comprobaciones, incluyendo FastAPI/Mongo, Cassandra/Druid, Redis, recuperación del outbox, persistencia tras reinicios, permisos, revocación, auditoría e inactividad. La comprobación inicial falló por tratar el inicializador CQL terminado con código 0 como un servicio que debía permanecer ejecutándose. El runner ahora exige explícitamente que ese trabajo termine con código 0 y que todos los servicios persistentes estén saludables; no elimina comprobaciones. Además admite `GREENALERT_INTEGRATION_OUTPUT` y `GREENALERT_COMPOSE_OVERRIDE` para conservar proveedores locales y escribir evidencias en la carpeta de sustentación.

La segunda repetición aprobó el arranque corregido y fue interrumpida por solicitud del usuario para continuar mañana. **No constituye una ejecución completa 16/16.** Se conserva el resultado completo anterior en `archivo\pruebas-previas\integracion-15-16-inicializador.json`. El JWT de 90 segundos usado en la aceptación Android se retiró del override: el backend recuperó su configuración normal de expiración.

El 30 de noviembre se retomó desde el punto guardado y la ejecución completa aprobó **16/16, sin fallos**. Se verificaron el arranque y CQL, HTTPS/HSTS/proxy, registro concurrente, persistencia MySQL/outbox, FastAPI/MongoDB, Spring/Cassandra, reconciliación Druid, caché y recuperación Redis, permisos, caída/recuperación de Spring, reinicios de los motores, concurrencia, revocación, auditoría e inactividad/duración máxima. Resultado: `D:\SUSTENTACION-GREENALERT\evidencias\integracion-2026-11-30\resultado.json`. Esta ejecución acredita esos recorridos de servicios; la aceptación Android permanece registrada por separado.

## Catálogo UTF-8 y arranque único

Se comprobó mediante valores hexadecimales que los textos históricos del catálogo estaban doblemente codificados. El cliente `mysql` del contenedor usa `latin1` por defecto, mientras que el bootstrap contiene UTF-8. El esquema declara ahora `SET NAMES utf8mb4` antes de sus inserciones. Esto protege bases nuevas; no convierte datos existentes ni autoriza volver a ejecutar el esquema sobre ellas.

La regresión se reprodujo con el cliente SQL real y una tabla temporal de conexión: sin la declaración apareció el error; con ella las siete categorías de referencia conservaron exactamente nombres, descripciones y emojis. En el sandbox identificado expresamente como sintético se corrigieron 12 textos y siete iconos que coincidían byte por byte con la codificación incorrecta de las semillas. Las transacciones comprobaron que IDs, códigos, colores, prioridades, estados y los demás valores permanecían iguales; los valores personalizados no coincidentes se conservaron. Auditoría reversible por valores hexadecimales: `evidencias\catalogo-utf8-textos.json` y `evidencias\catalogo-utf8.json`. La API devuelve ahora «Contaminación de Agua», «Deforestación» y los iconos Unicode correctos. No se ejecutó el esquema completo sobre la base existente.

`D:\SUSTENTACION-GREENALERT\INICIAR-SUSTENTACION.cmd` arranca exclusivamente el sandbox conservado, sin compilar ni descargar imágenes. Comprueba salud de los servicios, salida CQL y conexión API/MySQL; el arranque fue ejecutado con éxito. `DETENER-SUSTENTACION.cmd` detiene ese proyecto sin borrar volúmenes. La web local está en `https://localhost:8443`; la API LAN conserva `http://192.168.18.11:8080/api`. Se comprobó que la IP Wi-Fi sigue siendo la misma. Estos auxiliares evitan iniciar por accidente otro proyecto Compose histórico.

## Separación y límites

No se contactó ni modificó el repositorio remoto. Los siete archivos de `D:\ENTREGA-GREENALERT` conservan exactamente los SHA-256 y tamaños de la línea base. No ejecutar los empaquetadores históricos para actualizar la sustentación.

Las credenciales Cloudinary permanecen en `D:\SUSTENTACION-GREENALERT\config\cloudinary.env`, fuera de Git. No compartir esa carpeta ni incluirla en paquetes. Las evidencias nuevas están en `evidencias` y `build\aceptacion-fisica.json`; las capturas contienen únicamente pantallas pertinentes a las pruebas. No hay `.env` privados ni claves privadas seguidos por Git en la comprobación actual.

HTTP es exclusivo de esta LAN de laboratorio; producción requiere HTTPS confiable. La aceptación real de SMTP, Google/Microsoft OIDC, FCM, TalkBack y otros dispositivos sigue siendo independiente. Esta matriz acredita los recorridos descritos; no declara terminado todo el proyecto ni elimina los límites de integración documentados previamente.

## Revisión desde la carpeta unificada

La integración completa volvió a aprobar 16/16 desde `D:\Green Alerts`; evidencia: `evidencias\integracion-unificada\resultado.json`. La revisión adicional y sus límites se detallan en [revisión local vigente](revision-local-2026-11-30.md). Las matrices antiguas conservan sus fechas y cifras históricas; no deben leerse como el estado de esta revisión.

La [guía de credenciales](credenciales-servicios.md) identifica los nombres exactos que consume cada servicio. Cloudinary está configurado; faltan Firebase propio, Google/Microsoft y SMTP real. Se añadió `firebase-admin`, se eliminó la configuración Firebase fija heredada del service worker y se generó su configuración pública desde el mismo build web. El navegador reasocia el token FCM al iniciar sesión y solicita su retirada por propietario antes de logout, con espera del registro en vuelo y reintento cuando falla la API. Las pruebas con dobles y HTTP/MySQL no sustituyen el envío push real.
