# Pipelines y concurrencia

## Pipeline de machine learning

```mermaid
flowchart LR
  A[MySQL semanal o generador sintético explícito] --> B[Validación Pydantic y alineación]
  B --> C[Variables causales y separación temporal]
  C --> D[12 ajustes CV Ridge en dos procesos]
  D --> E[Selección y evaluación holdout]
  E --> F[Reajuste y JSON de coeficientes en MongoDB]
  F --> G[Inferencia recursiva y persistencia]
  G --> H[Consulta Express y visualización React]
```

Etapas: `createSnapshots.weekly` / `datasets.training_payload` → `prepare_training` → `fit_candidate_block` coordinado por `train_parallel` → `finalize_training` → `RunRepository.save` → `forecast_job` → `MachineLearningPanel`. Los hashes del dataset y del input, run_id y versiones permiten seguir la ejecución. Los estados no se sustituyen por un spinner sin resultado persistido.

## Agregación MongoDB

`RunRepository.summary` ejecuta `$match` por ámbito y tipo, `$sort` por fecha/ID, `$limit` de 100, `$group` por origen y versión, `$project` y orden final. Calcula número de ejecuciones y MAE medio con su referencia, sin mezclar datos sintéticos y MySQL. El promedio no convierte datasets distintos en una comparación experimental válida. El índice `scope_kind_time` soporta selección y orden; `job_scope_time` sirve el historial.

La suite HTTP contrasta los resultados con documentos MongoDB reales, comprueba índices, idempotencia y aislamiento entre ámbitos. No se añadieron `$lookup` ni `$unwind` sin una relación de datos que lo requiriera; tampoco se afirma un estudio exhaustivo de rendimiento con grandes colecciones.

## Pipeline de eventos y Druid

```mermaid
flowchart LR
  A[Transacción MySQL: reporte y trigger outbox] --> B[Outbox persistente]
  B --> C[Express: hasta cuatro entregas E/S]
  C --> D[Spring register y LWT por eventId]
  D --> E[Cassandra: canónico y proyecciones]
  E --> F[Reconciliación explícita diaria]
  F --> G[Druid: reemplazo DAY y rollup HOUR]
  G --> H[Comprobación de visibilidad del snapshot]
  H --> I[Indicadores consultables por React]
```

UUID de reporte, eventId y sourceRevision se conservan. MySQL confirma el outbox en la misma transacción del reporte; el drenador utiliza GET_LOCK y no borra entregas fallidas. Reintenta con backoff y el mismo ID. El ACK perdido produce una segunda entrega, pero Cassandra usa LWT `IF NOT EXISTS`, compara contenido y repara proyecciones con logged batch. Un ID con contenido distinto devuelve 409. **La entrega es al menos una vez**, no una transacción distribuida exactamente una vez.

Cassandra agrupa por reporte/mes y por día en 16 shards. Spring obtiene el snapshot completo del día, máximo 10.000 eventos. La reconciliación usa semáforo y write lock; durante ese tramo se rechazan nuevas escrituras para que el emisor las reintente. El task Druid de tipo `index` es una tarea simple, no el mecanismo de paralelismo ML ni una ingestión distribuida simulada.

Se transforman timestamp, tipo, categoría, severidad y zona; `events` cuenta todos los eventos y `reportsCreated` suma solo REPORT_CREATED. Se reemplaza el intervalo diario completo, con segmentos DAY y rollup HOUR. Repetir la reconciliación conserva agregados. La tarea puede publicarse antes de que la consulta vea los segmentos nuevos: `awaitVisible` compara sin caché el total diario con el snapshot inmutable antes de devolver SUCCESS. Si no se confirma dentro del deadline conserva taskId y `PUBLISHED_NOT_VISIBLE`, para consultar el estado antes de reingerir.

Los días vacíos devuelven EMPTY; no se introduce borrado automático de segmentos históricos. Se conserva esa limitación del modelo append-only. **No hay actualización en tiempo real**: se necesita reconciliación explícita.

Se verificó el recorrido completo con un evento sintético del MySQL temporal, ACK perdido, Cassandra real y dos ingestas Druid. Los hechos de prueba persistidos están identificados como sintéticos en fechas históricas; no se eliminaron datos existentes. Referencia técnica: [ingestión simple Druid](https://druid.apache.org/docs/latest/ingestion/native-batch-simple-task/) y [estado/visibilidad de tareas](https://druid.apache.org/docs/latest/ingestion/tasks/).

Lectura de conteos: el día 2000-01-08 ya contenía cuatro eventos/una creación; el nuevo lote de cuatro IDs añadió cuatro eventos/una creación y dejó ocho/dos. Repetir la reconciliación no volvió a sumarlos. El día 2000-01-09 conserva también intentos sintéticos anteriores: sus tres eventos/tres creaciones incluyen el único evento nuevo del test SQL; el historial de ese reporte tiene una sola identidad pese al ACK perdido. No comparar el total del día con uno ignorando esas muestras anteriores.

## Tres mecanismos distintos

| Backend | Mecanismo | Carga y beneficio observado |
| --- | --- | --- |
| Express | async/await, Promise.all/allSettled, pool SQL, transacciones/CAS y lote outbox de cuatro | Solapa E/S sin crear hilos JS para cada request. Comparación de 20 health/SELECT 1 reales, máximo cuatro concurrentes y tres repeticiones; ver evidencia. |
| FastAPI | ProcessPoolExecutor, grupos de candidatos Ridge y coordinación asyncio | Paralelismo CPU dentro de la selección del modelo; resultados equivalentes y medición que conserva el caso más lento. |
| Spring Boot | ThreadPoolTaskExecutor, Future, locks, Semaphore y AtomicInteger | Concurrencia CQL por lotes, exclusión durante reconciliación y reintentos idempotentes. Benchmark actual de replay del mismo lote, sin crear eventos nuevos. |

El inventario AST cuenta funciones nombradas y operaciones de su propio cuerpo; excluye callbacks/lambdas al atribuir operaciones a un método. Las categorías se solapan y **no se suman**. Un método marcado async no equivale a una prueba individual de paralelismo CPU. El número final, las rutas y líneas están en el mapa técnico y en `inventario-concurrencia.json` de preparación.

## Pipeline local de integración continua

`npm.cmd run test:cierre -- --plan` enumera los pasos; sin `--plan` ejecuta sintaxis Express, backend, lint/frontend, móvil, analytics con Mongo real, Java y salud del stack existente. `--only=express|frontend|frontend-lint|mobile|analytics|spring|salud` limita las repeticiones. Guarda logs fuera de la entrega, se detiene ante fallos y no contacta GitHub ni crea/elimina volúmenes. El benchmark y la aceptación SMTP humana son procedimientos separados.

Los pasos se verificaron individualmente para evitar repetir suites ya aprobadas. No se afirma que el comando completo se haya ejecutado como una única corrida. Para reconstruir imágenes se utilizan los Dockerfiles existentes. El cliente móvil también incorpora el mínimo de ocho caracteres y MFA progresiva; se compila su APK desde fuentes comprometidas y se verifica la procedencia por hash. Las pruebas del cliente móvil, el chequeo de tipos y la compilación no sustituyen una nueva aceptación física Android. Consultar el resultado exacto en [verificación](04-verificacion.md).
