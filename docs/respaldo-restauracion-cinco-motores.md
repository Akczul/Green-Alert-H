# Respaldo y recuperación aislada de los cinco motores

Los runners reutilizan los dos scripts conservados de fases anteriores. No aceptan contenedores, bases ni volúmenes del usuario como destino. Generan proyectos `ga-restore-<nonce>` o `ga-druid-restore-<nonce>-source/-target`, redes internas, contenedores etiquetados y almacenamiento nuevo. No publican puertos ni cargan `.env.integracion`. El proyecto operativo solo se inspecciona para comprobar que sus montajes siguen siendo los mismos.

## Requisitos y ejecución

Ejecutar desde la raíz del repositorio con Node.js y Docker Compose v2. Deben existir localmente las imágenes MySQL 8.4.11, MongoDB 8.0, Redis 7.4.7-alpine, Cassandra 5.0.9, ZooKeeper 3.9.3, la imagen Druid definida en compose.datos.yml y la imagen backend vigente. Los runners usan `--pull never`. Se requieren al menos 3 GiB de espacio libre y 2 GB disponibles en la VM para Druid, además de la memoria que ya ocupa el entorno operativo.

```powershell
node scripts/verify-backup-restore.mjs
# Diagnóstico selectivo; únicamente estos cuatro nombres son admisibles:
node scripts/verify-backup-restore.mjs --only=mysql
node scripts/verify-backup-restore.mjs --only=mongo
node scripts/verify-backup-restore.mjs --only=redis
node scripts/verify-backup-restore.mjs --only=cassandra
node scripts/verify-druid-restore.mjs
node scripts/verificar-salud.mjs
```

Ejecutarlos secuencialmente. Un lock local exclusivo impide superponer runners incluso cuando todos sus contenedores están detenidos durante el respaldo en frío; también se rechaza el arranque si quedan contenedores de otra prueba activos. No usar los dos runners simultáneamente ni iniciar manualmente otro stack pesado durante la prueba. CPU y memoria están acotadas por contenedor; no se autoriza una limpieza global de Docker. El test de Druid monitoriza MemAvailable y detiene solamente sus proyectos de prueba si cae por debajo de 300.000 KiB. No pausa los servicios operativos para liberar RAM.

## Procedimientos por motor

| Motor | Respaldo, recuperación y comprobación |
| --- | --- |
| MySQL | `mysqldump --single-transaction --routines --events --triggers` de la base sintética; SHA-256 del archivo; importación en una instancia y volumen nuevos. Se verifican UUID, valor, JOIN, FK, índice único y ejecución del trigger restaurado. La contraseña temporal se genera por ejecución. |
| MongoDB | `mongodump --archive`, hash del archivo y `mongorestore --archive` en volumen nuevo. Se comprueban documento, identificador compartido, índice único y rechazo de un documento que viola el validador restaurado. El usuario temporal de administración se recrea mediante las credenciales privadas del laboratorio; no se exportan usuarios de producción. |
| Redis | Snapshot RDB y copia en frío de todo `/data`, incluido `appendonlydir` y sus manifiestos/base/incrementales. Se restaura el directorio en un volumen nuevo y se arranca con AOF habilitado. Una escritura hecha después de SAVE debe reaparecer, demostrando recuperación desde AOF; también se verifica TTL. No basta copiar únicamente un fichero incremental AOF. |
| Cassandra | Esquema CQL y COPY lógico de las tres proyecciones `events_by_id`, `events_by_report`, `events_by_day`; hashes de CSV; nodo nuevo, DDL, COPY FROM y consultas. PasswordAuthenticator se activa en el laboratorio y la contraseña inicial se rota antes de insertar datos. Las tres proyecciones conservan los UUID compartidos. No equivale a una recuperación física multinodo con SSTables. |
| Druid | Ingestión sintética real, consulta de origen y parada del proyecto aislado. Copia en frío de los volúmenes persistentes derivados de compose.datos.yml: metadatos MySQL, ZooKeeper (datos y log), almacenamiento compartido de segmentos/logs y estados de Coordinator, Historical y MiddleManager. Se crean volúmenes de destino independientes; se compara por archivo SHA-256, tamaño, modo, UID/GID y enlaces antes de arrancar. Se consulta el datasource restaurado sin caché. |

Druid arranca por etapas: metadatos/ZooKeeper/Coordinator/MiddleManager para ingerir; se detiene MiddleManager, se cargan los segmentos en Historical, se mantiene Coordinator durante el arranque de Broker para que complete su inicialización. El destino carga metadatos y segmentos antes de consultar. No se superponen dos clusters completos. Los nombres anunciados por Druid son nombres de servicio válidos dentro de cada red; un host vacío impide el descubrimiento de Overlord.

## Integridad, consistencia y límites

La muestra usa el UUID `00000000-0000-4000-8000-000000000019`. MySQL relaciona el reporte con su análisis; MongoDB, Cassandra y Redis conservan el mismo identificador y valor sintético. Druid conserva ese identificador como dimensión de la muestra, dos hechos y un reporte creado. La consistencia se comprueba por etapas para respetar la RAM disponible; no representa una transacción distribuida ni una restauración simultánea de los 14 servicios clonados.

Los resultados reales saneados se conservan en `docs/evidencias/fase4-restauracion.json`. No deben confundirse con una estimación de RPO/RTO productivo. Los tiempos corresponden exclusivamente a esta muestra, estas versiones y este equipo. No se restauró sobre las cuentas ni bases operativas. La prueba no acredita recuperación geográfica o de un clúster multinodo completo.

## Recuperación ante fallos y custodia

Cada ejecución guarda sus archivos privados en `.local/restore-tests/<runId>/`: backups, configuraciones temporales con credenciales y resultado. No versionar ni publicar ese directorio. Los documentos públicos contienen únicamente métodos, hashes, conteos y resultados sintéticos saneados. En producción se necesitan cifrado, control de acceso, retención y copia externa según la política institucional; no usar esta muestra como copia de los datos reales.

Si falla una operación, revisar `resultado.json` y la etapa del log. Los runners paran o retiran únicamente sus contenedores etiquetados. Los volúmenes y archivos de Druid se conservan para diagnóstico. Para reintentar, ejecutar de nuevo el runner: genera otro proyecto y otros volúmenes. No reutiliza un destino parcialmente restaurado.

Después de una interrupción forzada, comprobar con `docker ps --filter label=greenalert.restore-test` qué ejecución sigue activa. Antes de detenerla o retirar un volumen, verificar tanto su prefijo `ga-...restore-...` como su etiqueta de propietario. Usar exclusivamente el archivo Compose generado dentro de ese runId, nunca compose.datos.yml del entorno operativo como destino de restauración. No ejecutar `docker system prune`, `docker volume prune`, ni `down -v` contra el proyecto operativo. Conservar los archivos del intento fallido hasta confirmar su diagnóstico.

Para una recuperación institucional real, detener escrituras de todos los productores, fijar un corte consistente, respaldar esquema/metadatos y datos, comprobar hashes antes de cargar, restaurar primero las autoridades MySQL/Cassandra y sus relaciones, después documentos/estados Mongo y por último derivados Redis/Druid. Druid necesita tanto sus metadatos como el almacenamiento de segmentos; no reconstruir el metastore con credenciales de una instalación nueva esperando recuperar segmentos automáticamente. Ensayar el procedimiento con las mismas versiones antes de actualizar imágenes.

El lock es `.local/restore-tests/.active.lock` y solo contiene identificador y PID. Un cierre normal lo retira; un cierre forzado puede conservarlo. Antes de retirarlo manualmente, comprobar que ese PID no existe y que todos los contenedores de esa ejecución están detenidos. No borrar un lock de un proceso vivo. La prueba automática de exclusión y rechazo de destinos se ejecuta con `node --test scripts/verify-restore-guards.test.mjs`.

En MySQL, la sonda usa TCP para no confundir el servidor temporal de inicialización con el servidor final. En MongoDB, además de autenticarse, espera que el proceso principal sea mongod. La restauración de enlaces de los archivos fríos conserva sus UID/GID mediante el manifiesto antes de comparar todos los metadatos.

## Resultado comprobado del cierre

Los cinco motores aprobaron las restauraciones finales. Druid recuperó nueve volúmenes en frío, con comparación completa de hashes y propietarios; la consulta devolvió el mismo UUID, dos hechos y un reporte creado. Su ensayo duró 256 s y dejó un mínimo de 1.509.404 KiB disponibles en la VM. Se corrigieron los fallos iniciales de descubrimiento, dependencias de arranque, volúmenes anónimos, propietarios de enlaces y sondas de inicialización. Los intentos fallidos permanecen privados para diagnóstico; no se presentaron como pruebas aprobadas.

Cuatro pruebas automatizadas de protección y bloqueo aprobaron; un segundo runner real también fue rechazado durante la prueba activa. Al terminar, los 14 servicios operativos permanecieron saludables. La evidencia JSON conserva fechas, métodos y hashes, sin publicar archivos de respaldo ni credenciales. La identificación común se comprobó por reporte; no se afirma igualdad de conteos de hechos entre fixtures distintos ni una transacción distribuida.

Configuración de ejemplo saneada: `config/restore/druid.example.json`, con credenciales obligatorias mediante variables. Sirve para revisar la topología; los runners generan sus propios nombres aleatorios y valores privados.
