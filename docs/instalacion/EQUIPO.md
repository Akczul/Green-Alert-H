# Instalación independiente de GreenAlert H

Esta guía corresponde a las fuentes funcionales f0607ee y al cierre documental posterior. No necesita cuentas ni datos del equipo original. Las aceptaciones de proveedores realizadas allí no se transfieren al clon.

## Herramientas y recursos

| Herramienta / versión del proyecto | Finalidad / instalación oficial | Verificar | Necesidad |
|---|---|---|---|
| Git 2.x | Instalar [Git](https://git-scm.com/downloads), añadir a PATH | git --version | Descargar fuentes y cambios |
| Docker Desktop, motor Linux y Compose v2 | [Windows](https://docs.docker.com/desktop/setup/install/windows-install/): activar virtualización y backend WSL2, iniciar Desktop | docker version; docker compose version; docker info | Obligatorio para stack completo |
| WSL2 (Windows compatible con Desktop) | PowerShell administrador: wsl --install; reiniciar, actualizar con wsl --update | wsl --status | Windows con backend WSL2 |
| Node 24 / npm incluido | [Descargar Node](https://nodejs.org/en/download), instalador MSI con PATH; reabrir terminal | node --version; npm --version | Scripts de instalación/desarrollo; referencia Docker Node24 |
| Python3.12 / pip | [Python](https://www.python.org/downloads/), opcional instalar con PATH y venv; pip install --require-hashes -r apps/analytics/requirements.lock | python --version; python -m pip --version | No necesario en host si se usa Docker |
| JDK17 / Maven3.9.11 | [Temurin](https://adoptium.net/temurin/releases/) y [Maven](https://maven.apache.org/download.cgi), JAVA_HOME/PATH; mvn -f apps/events/pom.xml test | java -version; mvn -version | Solo desarrollo Java fuera de Docker |
| React18/Vite5 y React Native/Expo58 | No instalar globalmente; npm ci por aplicación usa lockfiles | npm --prefix apps/frontend ls react vite; npm --prefix apps/mobile ls expo react-native | Docker instala web; móvil solo si se desarrolla |
| Android Studio/SDK/ADB | [Android Studio](https://developer.android.com/studio), SDK Manager y platform-tools; autorizar depuración en teléfono | adb version; adb devices | Solo instalación USB/desarrollo nativo |
| Nginx | Incluido en Dockerfile frontend; [documentación](https://nginx.org/en/docs/) | docker compose exec frontend nginx -v (con opciones de proyecto) | No instalar en host |
| MySQL8.4.11, MongoDB8.0, Redis7.4.7, Cassandra5.0.9, Druid38.0.0 y ZooKeeper3.9.3 | Imágenes fijadas en compose.datos.yml; Druid añade conector MySQL8.2.0 | imágenes/healthchecks del Compose | Docker los descarga; no instalar bases en host |

React/Vite/Expo, dependencias Python y Java se resuelven mediante package-lock.json, requirements.lock y pom.xml. No ejecutar npm install global expo ni actualizar lockfiles para instalar. Cada aplicación tiene instalación independiente, sin workspaces.

Hardware estimado para operar completo: CPU x64 con virtualización, 16GB RAM host (32GB preferible para compilar y operar simultáneamente), 8–10GB asignables a Docker y 30GB libres estimados (más para SDK/imágenes APK). No es un mínimo medido de rendimiento. El equipo comprobado expone 8 CPU y unos 7,7GiB a Docker; los 14 servicios operan allí. No arrancar un segundo stack completo simultáneo si no hay RAM: registrar bloqueo, sin detener el existente. Compilar Android añade carga importante; no hacerlo durante exposición.

Windows/PowerShell es el entorno comprobado. Linux con Docker Engine/Compose y macOS con Desktop pueden utilizar los scripts Node portables; el arranque completo en esas plataformas no se ha aceptado aquí. No prometer compatibilidad de imágenes nativas ARM de todas las bases. En macOS ARM, comprobar manifiestos antes de usar emulación amd64.

## Instalación nueva desde la raíz del clon

Los comandos siguientes son para un equipo nuevo, nunca para adoptar volúmenes de otra instalación.

~~~powershell
git clone https://github.com/Akczul/Green-Alert-H.git
cd Green-Alert-H
node scripts/equipo.mjs init
node scripts/equipo.mjs config
node scripts/equipo.mjs up
node scripts/equipo.mjs check
~~~

init genera secretos aleatorios y un proyecto/red greenalert-h-XXXXXXXX independientes, certificado TLS local y marcador de propiedad. Rechaza un .env.integracion existente; no sobrescribe credenciales. Si falla la generación TLS, revisar OpenSSL (incluido en Git para Windows) o Docker; no borrar configuraciones de un entorno operativo. Cambiar puertos FRONTEND_PORT/FRONTEND_TLS_PORT en .env.integracion si están ocupados, antes de up. No copiar .env de otra persona. El init es exclusivamente de primera instalación; repetir config/up/check conserva datos.

up reutiliza infra-final.mjs: crea red externa si falta, construye Druid una vez, espera datos, construye tres backends y Nginx y espera salud. Usa dos proyectos: datos y datos-apps, volúmenes propios. Descarga imágenes y dependencias: requiere Internet y tiempo. No usa Node/Python/Java del host para compilar dentro de Docker. El SQL completo se monta solo como init de MySQL con volumen vacío; el inicializador schema termina tras CQL, no es uno de los14 servicios persistentes. Mongo crea usuario/índices por sus inicializadores y FastAPI. No ejecutar toda la cadena de migraciones sobre el bootstrap completo. En bases previas, revisar cada migración aditiva, incluida027, con respaldo; esta guía no autoriza migrar datos reales.

Abrir https://localhost:8443 (o puerto configurado). El certificado de laboratorio inicial es autofirmado: para confianza real emitir un certificado propio con SAN localhost/IP y confiar explícitamente en su CA en los equipos autorizados. No desactivar validación TLS global, firewall ni antivirus; no distribuir la clave privada. Cambiar puerto exige actualizar orígenes/callbacks propios. HTTP8080 es soporte de laboratorio, no transporte para credenciales reales en LAN.

## Primer usuario y superadministrador

Registrar una cuenta propia: rol ciudadano por defecto. No hay contraseña administrativa compartida ni cuentas personales empaquetadas. Desde el host, obtener nombre de proyecto de .env.integracion sin proyectar el archivo y ejecutar:

~~~powershell
$gaProject = ((Get-Content .env.integracion | Where-Object { $_ -like 'COMPOSE_PROJECT_NAME=*' }) -split '=',2)[1]
$gaApps = $gaProject + '-apps'
docker compose -p $gaApps --env-file .env.integracion -f compose.apps.yml exec backend-prod node scripts/crear-superadmin.mjs persona@example.test
~~~

Sustituir el correo por la cuenta activa recién registrada. Solo funciona para el primer superadministrador; siguientes privilegios se asignan desde mecanismo autorizado auditado. Enrolar su MFA con scripts/provision-admin-mfa.mjs ID dentro del mismo contenedor: el resultado es privado, no compartir seed/QR. Escanear personalmente con una app TOTP, confirmar el factor y custodiarlo. No guardar sus salidas en Git. Ver docs/contrato-autenticacion-seguridad.md. Quince caracteres sin MFA garantizada; ocho para admin con MFA garantizada por servidor. No desactivar MFA para facilitar el demo. Sin SMTP real, no se acredita verificación/recuperación por correo.

## Uso y operación

Ciudadano registra/consulta sus reportes; moderador revisa; entidad atiende lo asignado; admin gestiona su ámbito; global administra roles/parámetros/auditoría. Entrenamiento synthetic desde panel ML para admin/moderador; MySQL global solo superadmin. El dataset sintético se genera en FastAPI, no inserta denuncias falsas. No afirmar precisión ambiental.

~~~powershell
node scripts/equipo.mjs logs analytics
node scripts/equipo.mjs restart analytics
node scripts/equipo.mjs rebuild backend-prod
node scripts/equipo.mjs stop
node scripts/equipo.mjs start
node scripts/equipo.mjs check
~~~

stop/start conservan contenedores y volúmenes. No ejecutar down -v, podas globales ni inicializadores sobre bases existentes. Logs pueden contener datos operativos: revisar antes de compartir. Si una dependencia está unhealthy: logs del servicio, espacio/RAM, red externa y DNS; comprobar inicializador schema y tiempos de Cassandra/Druid. Un health liveness no sustituye una consulta de disponibilidad autenticada.

## APIs, pruebas y desarrollo

Especificaciones locales: apps/backend (buscar openapi), apps/analytics/evidence/openapi.json y apps/events/evidence/openapi.json. FastAPI publica /openapi.json y /docs en su red interna; Spring /v3/api-docs y /docs. No abrir puertos internos sin necesidad ni utilizar el token de servicio en frontend. Express atiende /api; sus contratos y validaciones se mantienen. Para consultar APIs internas, usar contenedor/red del proyecto y credenciales de servicio privadas, no las sesiones humanas.

~~~powershell
npm run install:apps
npm run build
npm run lint
npm test
npm --prefix apps/mobile test -- --runInBand
~~~

Las pruebas SQL aisladas están en npm run test:mysql:docker; no usan la base del usuario. Pruebas FastAPI/Java usan Dockerfiles y scripts/verificar-sustentacion.mjs; este último conserva referencias históricas a proyectos/rutas del equipo original: no ejecutarlo sin adaptar o usar comandos directos de docs/sustentacion. No utilizar validate-clean-stack.mjs: detiene el sandbox original y no cumple aislamiento del entorno activo. No repetir benchmarks durante demo.

Ver [configuración e integraciones](CONFIGURACION.md), [Android](ANDROID.md), [índice técnico](../sustentacion/ESTUDIO.md) y [resultado real de reproducción](REPRODUCIBILIDAD.md).
