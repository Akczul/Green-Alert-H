# Machine learning: qué se implementó realmente

Código comprobado: **f0607eec52588aa5866c220768a1e96cf04d8a7d**. Raíz: `raíz del clon`. Fecha local: 8 de diciembre de 2026 (America/Bogota). Las líneas corresponden a este commit, no al remoto ni a una entrega anterior.

## Respuesta oral

FastAPI es un backend monolítico que estima cuántos reportes ciudadanos se registrarán por zona y semana. Usa regresión Ridge con escalado y selección temporal de regularización. Los ajustes de candidatos se reparten entre dos procesos. Es apoyo a la planificación de atención; no mide concentración de contaminantes ni valida emergencias ambientales.

## Datos, variables y aprendizaje

| Elemento | Implementación |
|---|---|
| Origen real | Agregados semanales de reportes MySQL, semanas completas UTC y celdas geográficas. Selección de zonas solo en pasado; mínimo 20 semanas. Ceros significan ausencia de reportes, no ausencia de contaminación. |
| Origen de demostración | `training_payload`: semilla 20261124, 104 semanas desde 2024-01-01, 4 zonas, 416 observaciones. Tendencia + estacionalidad + ruido gaussiano; no inserta denuncias en MySQL. |
| Entradas | Historial alineado zona/semana/conteo. Lags 1 y 2, media de últimas 4 semanas, seno/coseno anual, tendencia en semanas y z−1 indicadores de zona: 9 variables con 4 zonas. |
| Objetivo | Conteo de reportes de la semana siguiente en cada zona. Salida continua, finita y no negativa; conteo esperado fraccionario, no porcentaje de acierto. |
| Librerías | NumPy, scikit-learn (`StandardScaler`, `Ridge`, métricas), threadpoolctl, concurrent.futures/multiprocessing, Pydantic; versiones fijadas en requirements.lock. |
| Validación | Orden temporal, últimas 20% de semanas útiles (mínimo 4) como holdout; 3 ventanas expansivas anteriores para seleccionar alpha por MAE ponderado. Sin selección con holdout. |
| Hiperparámetros | alpha={0.1,1,10,100}; solver=cholesky. Cada scaler se ajusta solo con el pasado de su fold. Empate resuelto por alpha menor. |
| Paralelismo | 4 alphas ×3 folds =12 ajustes de selección, particiones cíclicas en 2 procesos. BLAS=1. El ajuste Ridge individual no se divide entre procesos. |
| Ajustes finales | Uno con pasado para evaluación externa y otro con todo el dataset para inferencia: 14 ajustes totales, no 14 métodos. |
| Persistencia | JSON MongoDB: coeficientes/intercepto en unidades originales, nombres de variables, versión algoritmo/librería, hash del dataset, métricas, candidatos/folds y diagnóstico CPU. Sin pickle ejecutable. |
| Inferencia | Modelo por ámbito + snapshot guardado; horizonte entero 1–8 semanas. Recurre sobre sus predicciones para actualizar lags. El holdout usa observaciones anteriores: no valida automáticamente la predicción recursiva de 8 semanas. |
| Estado y recuperación | Job 202, queued/running/completed/failed, consulta desde React, un entrenamiento activo. Tras caída se repara completed si hay modelo coincidente o PROCESS_INTERRUPTED; no se reentrena silenciosamente. |

## Métricas reales guardadas del experimento sintético

Run/model ID: `0d3b9f08-9aab-4178-bbd9-5644fa10dd07`, ejecutado `2026-12-03 02:51:59.826000`. Versión `weekly-count-ridge-temporal-v2`; librería scikit-learn `1.9.1`. Alpha elegido **0.1**.

MAE **1.2780487243080756**, RMSE **1.7029409341811919**, R² **0.9507298909424384**, referencia semana anterior MAE **1.95**. Entrenamiento 320 muestras hasta 2025-08-04; evaluación 80 entre 2025-08-11 y 2025-12-22. Son datos sintéticos y no acreditan precisión ambiental real. R² no es un porcentaje de aciertos.

La inferencia guardada `b072372a-47a2-4582-b95b-c96a65d155fa` usa ese mismo modelo, cuatro semanas y 4 zonas (16 filas). Fechas de salida relativas al fin del dataset histórico, **no un pronóstico de diciembre de 2026**. JSON saneado: evidencias/ml-persistido-sintetico.json.

## Código exacto

- [training_payload (8–22)](<../../apps/analytics/greenalert_analytics/datasets.py#L8>)
- [createSnapshots.weekly (3–31)](<../../apps/backend/src/modules/integracion/adapters/outbound/mysql-snapshots.js#L3>)
- [createMachineLearning.train (16–27)](<../../apps/backend/src/modules/integracion/application/machine-learning.js#L16>)
- [prepare_training (21–53)](<../../apps/analytics/greenalert_analytics/training.py#L21>)
- [_estimator (56–58)](<../../apps/analytics/greenalert_analytics/training.py#L56>)
- [fit_candidate_block (61–76)](<../../apps/analytics/greenalert_analytics/training.py#L61>)
- [finalize_training (79–113)](<../../apps/analytics/greenalert_analytics/training.py#L79>)
- [train_sequential (116–119)](<../../apps/analytics/greenalert_analytics/training.py#L116>)
- [train_parallel (128–145)](<../../apps/analytics/greenalert_analytics/training.py#L128>)
- [features (11–17)](<../../apps/analytics/greenalert_analytics/ml.py#L11>)
- [forecast_job (26–51)](<../../apps/analytics/greenalert_analytics/ml.py#L26>)
- [ComputeRuntime.execute_many (37–78)](<../../apps/analytics/greenalert_analytics/runtime.py#L37>)
- [TrainingJobs.submit (44–64)](<../../apps/analytics/greenalert_analytics/jobs.py#L44>)
- [RunRepository.save (35–44)](<../../apps/analytics/greenalert_analytics/repository.py#L35>)
- [MachineLearningPanel (11–113)](<../../apps/frontend/src/components/dashboard/MachineLearningPanel.jsx#L11>)

El mapa completo aporta fragmentos y pruebas. Pydantic y contratos: [apps/analytics/greenalert_analytics/schemas.py:81](<../../apps/analytics/greenalert_analytics/schemas.py#L81>) y [apps/analytics/greenalert_analytics/schemas.py:96](<../../apps/analytics/greenalert_analytics/schemas.py#L96>). API: [apps/analytics/greenalert_analytics/main.py:65](<../../apps/analytics/greenalert_analytics/main.py#L65>). Configuración acotada: [apps/analytics/greenalert_analytics/config.py:5](<../../apps/analytics/greenalert_analytics/config.py#L5>).

## Integración y permisos

React → Express `/api/integracion/ml/*` → FastAPI `/internal/v1/*` → MongoDB. Admin/moderador: demostración sintética; entrenamiento MySQL global solo superadministrador. Ciudadano y entidad no tienen entrenamiento habilitado. El scope deriva de la sesión y no del cuerpo del navegador. Credencial de servicio distinta de la sesión humana. Modelo inexistente/otro ámbito 404, conflicto 409, inválido 422, capacidad 429, dependencia 503/504. Docker ejecuta un Uvicorn coordinador y pool separado; no se bloquea el event loop haciendo `.fit` dentro del handler.

## Evidencias y límites

18 pruebas ML/runtime/jobs actuales y 2 React. Los tests comparan referencia secuencial/paralela, causalidad temporal, errores, idempotencia, capacidad y recuperación; los benchmarks conservados muestran también el caso más lento. Capturas: `ml-panel-detalle.png`, `ml-entrenamiento-real-sintetico.png`, `ml-inferencia-real-sintetica.png`. Son la UI real con HTTP controlado y artefactos reales MongoDB; no se ha simulado una aceptación E2E de usuario. Faltan series ambientales de campo suficientes y validación externa si se quisiera afirmar utilidad predictiva ambiental.
