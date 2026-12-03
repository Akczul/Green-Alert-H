# Revisión local del 30 de noviembre de 2026

Proyecto activo: `D:\Green Alerts`. Artefactos: `D:\SUSTENTACION-GREENALERT`. No se contactó GitHub ni se modificó la entrega académica. El instructivo docente completo se consultó desde la copia preservada en `referencias`; su extracción está en `evidencias/instructivo-docente-extraido.txt`.

Esta tabla revisa los bloques del instructivo contra código y pruebas actuales. No atribuye un porcentaje de cumplimiento ni convierte pruebas unitarias en aceptación de proveedores externos. Los informes de la entrega se preservan como documentos históricos.

| Bloque | Evidencia vigente | Estado y alcance |
| --- | --- | --- |
| Módulos y arquitectura | Express, FastAPI y Spring; React; Android; módulos en `src/modules` y ensambles `src/bootstrap` | Tres tecnologías y módulos integrados. Hexagonal en los módulos declarados; el backend heredado completo no está extraído. |
| Cinco motores | MySQL, MongoDB, Cassandra, Redis y Druid | Operaciones reales de escritura, lectura, recuperación e integración aprobadas. Supabase/Aiven no son dependencias de este despliegue local. |
| Contratos y consistencia | Outbox MySQL, UUID, replay Cassandra, reconciliación Druid; inventario y OpenAPI | Integración 16/16. Consistencia eventual; no se promete transacción distribuida ni actualización instantánea de Druid. |
| Docker y operación | Dos archivos Compose independientes, red externa, healthchecks, inicializador CQL y scripts locales | Cada archivo se valida por separado. El sandbox conservado utiliza un mismo nombre de proyecto; no se presenta como prueba de dos proyectos de ejecución distintos. El volumen de uploads conserva su nombre histórico. |
| SQL y datos | `revision-sql/latest-docker.json` | 63 comprobaciones MySQL reales en instancia aislada. No se usa el servicio MySQL80 ni se reinicializa la base del usuario. |
| Compatibilidad de reportes | Logs de contratos de lectura y creación | Lectura 33/33; creación 37 equivalencias y un rechazo anticipado por seguridad, explícito. Fixtures originales sin regenerar. |
| Identidad local | Cookies HttpOnly/Secure/SameSite, CSRF, scrypt, diccionario local de contraseñas comunes, refresh y revocación | Seguridad real 11/11 y recorridos web. El diccionario local de 10 000 contraseñas no equivale a consultar todas las filtraciones conocidas. |
| Jerarquía y auditoría | `administracion/domain/jerarquia.js`, MySQL, migraciones 024/025 y pruebas | Comunidad u organización; rechazo por objeto y protección del último superadmin. Auditoría con triggers contra modificación/borrado en el ámbito probado. |
| Autenticación externa | Google OIDC, Microsoft OIDC con PKCE y MFA federada, botón Microsoft añadido a la web | Implementado y probado con dobles; falta aplicación propia y consentimiento real de ambos proveedores. Facebook heredado no cuenta como segundo OIDC. |
| Imágenes | Cloudinary y fotografías de Android/MySQL | Cámara, galería, descarga y hashes comprobados en hardware. El intento de selección incorrecta fue retirado y no acredita cumplimiento. |
| Notificaciones | SDK Admin instalado; configuración web/SW consistente, VAPID, reasociación y retirada de token | Preparado y con pruebas. Falta proyecto Firebase propio y prueba de entrega/recepción real. Push Android nativo no implementado. |
| Correo | `EMAIL_*` y `EMAIL_TRANSPORT` | Laboratorio JSON sin envío. Recuperación y verificación requieren SMTP y recepción real antes de acreditarse. |
| Concurrencia y rendimiento | Async/outbox Node, pool de procesos Python, ejecutor acotado Spring; integración y mediciones guardadas | Mecanismos pertinentes presentes. La muestra Express anterior fue más lenta en paralelo; no se afirma aceleración ni rendimiento bajo carga de producción. |
| Frontend | Etiquetas asociadas en acceso/registro/recuperación, menú accesible, botón Microsoft, cookies sin JWT en localStorage | 6 recorridos reales en Chrome aislado, cero errores JavaScript sin manejar. Foto creada desde Android visible en web. Pantalla de 390 px comprobada. |
| Android | APK, manifiesto, árbol móvil y aceptación física conservados | Cámara, galería, GPS, permisos, reinicio, renovación y logout reales. 62 pruebas móviles; ninguna modificación móvil nueva en esta revisión. |
| Accesibilidad y diseño | Guía de marca, etiquetas, estados de carga/error, capturas reales | Revisión parcial: faltan TalkBack, contraste exhaustivo, teclado de todos los módulos y otros dispositivos. No equivale a una certificación de accesibilidad. |
| Informe académico | Once componentes, diagramas, referencias y archivos preservados de entrega | No se reescribe lo entregado. El Word histórico contiene partes rasterizadas; no se declara un informe completamente editable por esta revisión. |
| Secretos y reproducción | `.env.integracion` ignorado, plantilla pública y `services:check`; ZIP desde commit local | Credenciales fuera del código. El verificador de configuración muestra solo nombres y no acredita validez remota por presencia de campos. |

## Pruebas y artefactos

Los resultados se conservan en `D:\SUSTENTACION-GREENALERT\evidencias`, con logs separados por suite. Integración: `integracion-unificada/resultado.json`; seguridad HTTP real: `revision-profunda/cumplimiento.json`; SQL: `revision-sql/latest-docker.json`; navegador: `web-ui.json`. Los registros de instalación, compilación o intentos fallidos se conservan junto a sus repeticiones correctas, sin ocultarlos.

Resultado automatizado final: 376 pruebas backend, 45 frontend, 62 móviles y 35 analytics aprobadas; lint y compilación correctos. La aceptación adicional `fcm-http-mysql.json` aprueba cinco comprobaciones con API y MySQL reales: autenticación, alcance por propietario, baja idempotente, reasociación y retirada de los tokens sintéticos. No utiliza Firebase remoto. El cierre web y sus seis recorridos se repitieron tras desplegar la corrección FCM. La comprobación `cloudinary-carpeta-unificada.json` autentica Cloudinary desde el contenedor nuevo y confirma la instalación del SDK Admin.

La APK aceptada pesa 31 508 563 bytes; SHA-256 `c558a6ad015bcd089bae2c0551b736bd78db876d65c049c58afa5a07bb745d71`. Fuentes móviles: `3739d44d8ba515a9cc1853f0dedb6b244c77ffc0`, árbol `7467f2f8b931d13f8b7f2deb87ee0a8b7ea682a2`. Las actualizaciones menores recomendadas por Expo requieren otra compilación y aceptación, no se incorporaron silenciosamente.

## Servicios que requieren datos del propietario

Consultar [credenciales-servicios.md](credenciales-servicios.md). Cloudinary ya está configurado. Faltan cuenta Admin Firebase/configuración web/VAPID, clientes Google y Microsoft, y SMTP con remitente autorizado. Clasificación HF y chatbot Groq/Gemini son opcionales. No solicitar ni copiar credenciales de Supabase/Aiven si no se autoriza una migración o despliegue que las utilice.

La siguiente aceptación externa debe verificar envío/recepción de correo, dos accesos OIDC, entrega push en primer/segundo plano y salida/cambio de cuenta. Se necesita además completar la revisión de accesibilidad y reconciliar versiones nativas Expo. Estos puntos impiden afirmar que todos los requisitos están cerrados.
