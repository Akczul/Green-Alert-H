# Verificación de sustentación del 9 de diciembre de 2026

Se usó el entorno local existente y el código `b4757fef7487b6416af85c9369e306280f4cd074`. La compilación definitiva terminó en 15 min 23 s con dos CPU y un límite de memoria de 2 GiB. La ventana de compilación reactivó analítica y los dos procesos Druid pausados. El control posterior confirmó los 14 servicios saludables y los mismos montajes persistentes.

| Comprobación | Resultado observado |
|---|---|
| Express | 151 pruebas seleccionadas aprobadas sobre autorización, OAuth, sesiones, TOTP, contraseñas, concurrencia y ML. |
| FastAPI | 19 pruebas seleccionadas aprobadas sobre Ridge, trabajos, capacidad y autorización. |
| Spring Boot | 9 pruebas seleccionadas aprobadas sobre capacidad, reconciliación, Druid y credenciales de servicio. |
| React | 2 pruebas del panel ML aprobadas. Chromium verificó el acceso ciudadano, reporte existente, formulario, restricción administrativa, MFA del administrador de evaluación y cierre. |
| Accesibilidad web | 86 vistas revisadas con Playwright y axe, con API simulada. Cero incidencias detectadas por axe, desbordamientos o errores de JavaScript en ese recorrido. |
| Android | 140 pruebas aprobadas, lint y tipos correctos. El comprobador de Expo informó dependencias alineadas en modo offline. |
| OpenAPI | Paridad Express de 102 operaciones. FastAPI 13 y Spring 5, con esquemas y ejemplos comprobados. |
| Cinco motores | MySQL confirmó el reporte y sus dos evidencias, Redis escritura/lectura/TTL, Cassandra un único evento de creación, Druid una consulta de agregados persistidos y MongoDB el modelo y su inferencia. |
| Ridge | Modelo e historial sintéticos disponibles. Inferencia nueva de cuatro semanas mediante FastAPI HTTP 200 y persistencia confirmada en MongoDB. MAE temporal previo del modelo 1,278 reportes frente a 1,95 de la referencia de un rezago, sobre 80 ejemplos de evaluación sintéticos. |

El propietario confirmó el reporte con imágenes en el Android con la APK de respaldo. La comprobación del outbox encontró la entrega y Spring consultó en Cassandra un evento de creación sin duplicados. Druid se verificó leyendo los agregados existentes. La comprobación conservó la reconciliación explícita.

La APK definitiva `995391266374c02d20d08731e2b6cadeac495d7987fbbdb48a6340792adb006c` se instaló sobre la APK de respaldo en Android API 34 y abrió «Mis reportes» con la sesión conservada. La revisión acotada de Logcat no encontró errores críticos en el proceso observado. El escaneo del bundle comprobó 22 valores privados configurados y no encontró coincidencias. El perfil usa HTTPS local por USB. [Procedencia y compatibilidad](../instalacion/ANDROID.md).

El chequeo histórico de restablecimiento confirmó conectividad, pero su script deja los casos de recuperación sin implementar. La recepción y el cambio de contraseña conservan su aceptación humana anterior. Quedan por comprobar personalmente en la nueva APK la captura, TalkBack y el consentimiento de proveedores móviles.
