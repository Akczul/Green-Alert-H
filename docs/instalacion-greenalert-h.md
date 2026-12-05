# Instalación y recuperación de GreenAlert H

El repositorio H contiene código, lockfiles, configuraciones de ejemplo, pruebas y documentación. No incluye credenciales, bases de datos, uploads, APK privada ni el historial académico importado. El corte publicable parte de un commit raíz saneado; los commits locales históricos se conservan en el equipo original. La publicación posterior avanza desde ese corte sin force push.

## Equipo de sustentación existente

No inicializar bases ni crear otro proyecto Compose. Abrir `D:\SUSTENTACION-GREENALERT\INICIAR-SUSTENTACION.cmd`: conserva `ga-android-20261125223033`, imágenes y volúmenes actuales. La web usa `https://localhost:8443`; el servidor móvil utiliza la dirección LAN configurada. Credenciales externas y `.env.integracion` permanecen privados.

El cambio a `D:\Green Alert H` está preparado en `D:\SUSTENTACION-GREENALERT\RENOMBRAR-A-GREEN-ALERT-H.ps1`. Cerrar Codex y terminales del proyecto; ejecutar desde fuera del origen:

```powershell
Set-Location D:\SUSTENTACION-GREENALERT
.\RENOMBRAR-A-GREEN-ALERT-H.ps1 -Execute
```

Requiere checkout limpio y los 14 servicios saludables. Detiene el proyecto conocido, verifica HEAD/rama, actualiza la ruta privada y el lanzador, recrea montajes desde el destino y compara los mismos nombres de volúmenes. No elimina bases, contenedores con `down -v` ni la entrega de Moodle. Si hay un bloqueo de carpeta, conserva el origen para reintentar. Los mapas anteriores conservan la ruta y el commit originales; después del cambio solo cambia el prefijo de ruta, no las líneas.

## Instalación nueva e independiente

Requisitos: Git, Node 24, npm y Docker Desktop con Compose y contenedores Linux. Mantener instalaciones independientes por aplicación. Para una instalación nueva, descargar el repositorio H y desde su raíz:

```powershell
npm.cmd run install:apps
npm.cmd run setup:integracion
npm.cmd run infra:final:config
npm.cmd run infra:final:up
```

Revisar antes los scripts y [la integración final](integracion-final.md). Configurar únicamente los ejemplos privados generados; no copiar credenciales académicas en Git. El bootstrap SQL solo corresponde a bases nuevas: no ejecutarlo sobre datos existentes. Las migraciones históricas no se aplican automáticamente. No mezclar el nombre de proyecto nuevo con el sandbox del equipo original.

Configurar Google/Microsoft/Firebase/Cloudinary/SMTP según [credenciales](credenciales-servicios.md), usando sus propias claves y callbacks. SMTP es Gmail 587 STARTTLS estricto. HTTPS local requiere un certificado confiable en el equipo de prueba; no desactivar la validación TLS. Una configuración de ejemplo no acredita aceptación real de proveedores en otra máquina.

## Verificación y límites

`npm.cmd run test:cierre -- --plan` enumera el procedimiento local por backend, web, móvil y salud. Los pasos de integración requieren servicios y herramientas preparados; consultar [resultados comprobados](cierre-smtp-ml/04-verificacion.md). Benchmarks y aceptación SMTP se documentan por separado. No se ejecutan ni publican workflows automáticos.

La recuperación SMTP fue aceptada personalmente en el equipo original. El modelo integrado usa Ridge con CV temporal paralela; la demostración es sintética. La APK nueva quedó pendiente tras interrumpirse Docker/WSL durante CMake; conservar la APK anterior como artefacto histórico. No declarar una nueva instalación física hasta completarla. No se debe repetir la compilación costosa antes de estabilizar Docker.

## Actualización de seguridad y permisos (fase 2)

Consulta [la migración aditiva 026, las variables y los límites operativos](seguridad-permisos-concurrencia.md). Las bases existentes requieren únicamente `node scripts/migrar-parametros.mjs` dentro del backend actualizado; no ejecutar el esquema completo. Compose conserva nombre de proyecto y volúmenes. `PASSWORD_BREACH_CHECK_ENABLED=true` activa comprobación de filtraciones sin correo, contraseña ni hash completo; no necesita una clave de proveedor.
