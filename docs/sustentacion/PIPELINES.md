# Pipelines reales

Código comprobado: **f0607eec52588aa5866c220768a1e96cf04d8a7d**. Raíz: `raíz del clon`. Fecha local: 8 de diciembre de 2026 (America/Bogota). Las líneas corresponden a este commit, no al remoto ni a una entrega anterior.

Un pipeline de datos transforma y mueve información; el pipeline ML aprende/evalúa/infiere; el procedimiento local de integración compila y prueba código. No son sinónimos ni requieren GitHub Actions.

## ML de entrenamiento e inferencia

MySQL semanal o dataset synthetic → validación → features → CV temporal paralela → holdout → reajuste → Mongo → inferencia → Mongo → Express/React. Hash de entrada y run_id conservan versión/replay; estados de job y scope hacen visible el progreso. Resultado actual: modelo sintético y forecast consultados, 18 tests actuales; métricas en sección 03.

- [train_parallel (128–145)](<../../apps/analytics/greenalert_analytics/training.py#L128>)
- [forecast_job (26–51)](<../../apps/analytics/greenalert_analytics/ml.py#L26>)
- [TrainingJobs._run (66–86)](<../../apps/analytics/greenalert_analytics/jobs.py#L66>)

## Agregación MongoDB

analytics_runs → $match por scope/kind → $sort fecha/id → $limit 100 → $group por origen y versión → $project → $sort. Destino: historial/comparación React. Índices run_id_unique, scope_kind_time, source_revision y job_scope_time. Promedios descriptivos no prueban equivalencia experimental entre datasets distintos. Resultado actual: índices y registros presentes; no se mezclan métricas MySQL/synthetic.

- [RunRepository.initialize (12–24)](<../../apps/analytics/greenalert_analytics/repository.py#L12>)
- [RunRepository.summary (52–63)](<../../apps/analytics/greenalert_analytics/repository.py#L52>)

## Outbox MySQL → Spring → Cassandra

Mutación MySQL y trigger/outbox en transacción local → drain con GET_LOCK → lotes de hasta 4 publicaciones HTTP con timeout → Cassandra LWT por eventId → proyecciones por reporte/mes y día/shard → ACK MySQL. Fallos: backoff 2^intentos acotado a 300 s, disponible después; conserva evento y datos inmutables. ACK perdido permite redelivery created=false. At-least-once más consumidor idempotente; no exactly-once global. Resultado actual: reporte sintético 23, una creación en Cassandra y entrega outbox confirmada; test 9 publicaciones con pico4 y 1 fallo.

- [createOutbox.drain (5–43)](<../../apps/backend/src/modules/integracion/adapters/outbound/outbox.js#L5>)
- [EventService.register (31–46)](<../../apps/events/src/main/java/org/greenalert/events/application/EventService.java#L31>)
- [CassandraEventStore.save (26–40)](<../../apps/events/src/main/java/org/greenalert/events/adapter/CassandraEventStore.java#L26>)

## Cassandra → reconciliación explícita → Druid

Origen canónico: eventos Cassandra. Snapshot de día UTC (máximo 10.000) bajo semáforo y write lock → transformación eventType/category/severity/zone → tarea index con reemplazo de intervalo DAY, rollup HOUR → segmentos/metadatos → verificación de visibilidad → indicadores SQL parametrizados. Identificadores reportId/eventId cruzan MySQL/Cassandra; Druid guarda agregados, no relación individual por UUID. No es tiempo real. Tarea SUCCESS no basta: awaitVisible contrasta conteos; PUBLISHED_NOT_VISIBLE conserva taskId. Día vacío devuelve EMPTY, no borra segmentos automáticamente. Una réplica Spring es supuesto del lock local. Resultado actual: 23 filas agregadas persistidas, SUM(events)=38, SUM(reportsCreated)=21; no se ejecutó nueva reconciliación. Tests Druid/reconciliación actuales con dobles; evidencia de ingestión real previa conservada.

- [EventService.reconcile (69–80)](<../../apps/events/src/main/java/org/greenalert/events/application/EventService.java#L69>)
- [DruidAnalytics.replace (24–62)](<../../apps/events/src/main/java/org/greenalert/events/adapter/DruidAnalytics.java#L24>)
- [DruidAnalytics.awaitVisible (64–80)](<../../apps/events/src/main/java/org/greenalert/events/adapter/DruidAnalytics.java#L64>)
- [DruidAnalytics.indicators (82–94)](<../../apps/events/src/main/java/org/greenalert/events/adapter/DruidAnalytics.java#L82>)

## Integración local reproducible

scripts/verificar-sustentacion.mjs selecciona sintaxis Express, tests Express, lint/web, React, móvil, Python, Java y salud. --plan solo lista; --only evita suites redundantes. No reconstruye APK ni borra motores. Es automatización de calidad local, separada de los pipelines de datos. En esta preparación solo se ejecutaron los 34 tests pertinentes y lecturas de salud.



## Esquemas y evidencias

Migración outbox: localizar `integration_outbox` y triggers en `apps/backend/migrations` con los comandos de sección 07. Cassandra define clave canónica/eventId y proyecciones particionadas; un logged batch asegura escrituras de proyección, no un join ni una transacción SQL entre motores. MySQL sigue siendo la fuente de reportes, Cassandra del historial y Druid de indicadores derivados reconstruibles. Redis acelera/coordina sesiones y caché con TTL; no reemplaza datos canónicos.

Evidencia histórica copiada sin secretos: pipeline-eventos.json, pipeline-sql.json y mongo-pipeline-rendimiento.json cuando existen. Los índices/rendimiento previos mantienen su fecha original; los nuevos resultados de consulta en cinco-motores-actuales.json están fechados el 8/12.

## Cálculo determinista complementario de zonas

El cálculo `grid-risk-a79b6ba-python-v1` valida reportes y agrega celdas, severidad, recencia y tendencia con una fórmula fija; puede ejecutarse en el runtime CPU y guardar un run de tipo risk. No aprende parámetros y **no se presenta como el algoritmo de machine learning**. Convive con el flujo de zonas/alertas heredado y sus fixtures de contrato. Código: `apps/analytics/greenalert_analytics/risk.py`, `risk_job`, líneas 84–88. Pruebas de fixtures/contrato previas; no se ejecutó un nuevo cálculo de riesgo en esta preparación.
