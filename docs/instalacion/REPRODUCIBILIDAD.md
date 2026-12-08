# Reproducción comprobada y límites

Fecha:8/12/2026. Se extrajo una instantánea limpia del árbol saneado685a88e (fuente09a8bdb, negociof0607ee) a un directorio temporal, sin copiar .env,node_modules,credenciales,datos ni .git. Configuración, red/proyecto greenalert-h-84867eb6 y secretos fueron generados dentro de esa copia. Los cambios documentales posteriores no alteran las aplicaciones compiladas.

## Resultados observados

- init generó configuración privada y TLS; config validó ambos archivos Compose. El intento sobre la raíz con configuración existente fue rechazado sin modificarla, confirmando la protección; la ejecución posterior se hizo en la copia limpia.
- npm ci --ignore-scripts --no-audit --no-fund:473 paquetes backend y558frontend. Los hooks npm no se probaron en esas instalaciones del host; las recetas Docker conservan su propio procedimiento. Hubo advertencias de paquetes obsoletos, sin alterar lockfiles.
- Se construyeron imágenes desde la copia; estado final por servicio en resultado-reproduccion.json. La construcción puede reutilizar caché Docker de capas; no equivale a descarga completa sin caché.
- MySQL real aislado:65 comprobaciones aprobadas,0fallidas; esquema14tablas/18relaciones, proxyVite real, integridad, migraciones025/026/027 e idempotencia. El runner eliminó solo su contenedor de validación; ninguna base operativa fue tocada.
- Express:6/6; ReactML:2/2; PythonML/runtime/jobs:18/18; las pruebas Java se registran en el JSON final. Se conserva la diferencia entre dobles y persistencia real.
- Web: Vite compiló correctamente. Un intento prematuro antes de terminar npm ci falló por falta de vite; al completar la instalación pasó, sin cambiar fuentes.
- Se comprobó otra vez el entorno operativo:14servicios saludables. Sus consultas previas de los5motores se conservan en docs/sustentacion/evidencias, identificadas como entorno activo anterior, no como prueba del clon.

## No acreditado en esta reproducción

No se inició un segundo stack completo de14servicios. Docker tiene8CPU y8247709696bytes de memoria; el stack activo consume alrededor de5–6GiB en la muestra tomada. Duplicar Cassandra/Druid/motores mientras se compila arriesga saturación. No se detuvo el entorno activo ni se añadieron volúmenes permanentes del segundo stack. Por ello quedan **sin comprobar aquí** el primer arranque deMongo/Cassandra/Redis/Druid en esta copia, comunicación completa entre3backends, consultas de5motores del clon y acceso OpenAPI en ese segundo runtime. No se presenta config/build ni evidencia histórica como equivalentes a esa aceptación completa.

En un equipo con capacidad suficiente, seguir EQUIPO.md hasta up/check y realizar consultas por los servicios, revisar schema, acceder a OpenAPI interno y probar un reporte sintético. Si falla una etapa, conservar logs saneados, proyecto/puertos y contexto; no podar recursos del equipo ni reutilizar credenciales ajenas. Proveedores externos, instalaciónAndroid yMFA del titular requieren configuración/intervención propias. No se recompiló APK ni se crearon releases.
