# Modelo, entrenamiento y paralelismo

## Problema y algoritmo

El modelo estima **cantidad de reportes registrados por zona y semana** para apoyar la planificación. No estima concentraciones físicas de contaminantes ni sustituye alertas oficiales. FastAPI continúa siendo un backend monolítico responsable del cálculo, los endpoints, los estados y la persistencia MongoDB.

Se conservó el problema de regresión semanal existente y se sustituyó OLS por **`StandardScaler + Ridge`**, con selección temporal de regularización. Es un modelo explicable, con coeficientes JSON y sin pickle. Librerías fijadas: scikit-learn 1.9.1, NumPy 2.5.5 y threadpoolctl 3.8.0. Los modelos OLS v1 guardados siguen siendo compatibles con inferencia; los nuevos son `weekly-count-ridge-temporal-v2`.

Las variables son conteo de la semana anterior, dos semanas atrás, media de cuatro semanas previas, seno/coseno de la semana del año, tendencia temporal y zona codificada. Cada variable usa información disponible antes de su objetivo. El escalado se aprende nuevamente en cada tramo de entrenamiento.

## Datos y separación temporal

MySQL extrae reportes validados con coordenadas, agrupados en cuadrícula de 0,05 grados y semanas UTC completas. Exige al menos 20 semanas; selecciona zonas usando solo el tramo anterior al holdout, y rellena semanas sin registros con cero. Cero significa ausencia de registros, no ausencia de problemas ambientales.

El sandbox actual solo ofrece una semana observada de reportes validados; **no se entrenó un modelo ambiental real con ese historial insuficiente**. La demostración usa series sintéticas explícitas, semilla 20261124, 104 semanas y cuatro zonas, separadas de MySQL. No inserta reportes ficticios en la base operativa.

Se reservan las últimas semanas como holdout externo. En el pasado anterior al holdout se aplican tres ventanas expansivas de validación. Cada una aprende escalado y coeficientes solo con su prefijo pasado. Se elige alpha por MAE CV y se evalúa una sola vez el holdout. Finalmente se reajusta con toda la historia para inferencia. La evaluación es **un paso usando lags observados**; las proyecciones futuras son recursivas y no tienen precisión multisemana acreditada.

## Dónde se aplica el paralelismo

`training.fit_candidate_block` ajusta/evalúa candidatos Ridge. Cuatro valores de alpha por tres ventanas producen **12 ajustes de selección**. `train_parallel` reparte bloques de alphas entre los dos procesos del `ProcessPoolExecutor` existente y recoge los resultados antes de elegir el modelo. El ajuste final sigue siendo secuencial. No se presenta la mera concurrencia HTTP como paralelismo del algoritmo.

Trabajadores configurables y acotados de 1 a 4, dos por defecto; cuota Docker predeterminada de dos CPU y memoria 1536 MiB. BLAS se limita a un hilo por proceso. No hay pools anidados. La admisión y los grupos CPU son acotados; ante timeout el cupo se conserva hasta finalizar todos los hijos. Un proceso caído marca el runtime no disponible y requiere reinicio; no se oculta como éxito.

## Benchmark reproducible y resultado honesto

Mismos datos, alphas, ventanas, escalado, selección, evaluación y reajuste; tres repeticiones alternando orden. Pool caliente; arranque separado de 2,372 s. Dos procesos, cuota de dos CPU, 1536 MiB y BLAS 1. Se registraron CPU, RSS, duración, PIDs, solapamiento y hashes; todos los artefactos deterministas fueron exactamente iguales.

| Registros sintéticos | Semanas/zonas | Secuencial mediana | Paralelo mediana | Relación |
| --- | --- | --- | --- | --- |
| 416 | 104/4 | 0,047157 s | 0,042521 s | 1,109x |
| 52.000 | 520/100 | 2,183784 s | 3,199173 s | 0,683x |

El caso grande fue más lento: preparación, copias y coordinación superaron el ahorro en ajustes. RSS máximo observado del caso grande paralelo fue aproximadamente 839 MiB, bajo el límite de 1536 MiB. Hay variabilidad considerable en los tiempos pequeños. No se promete aceleración general ni precisión ambiental real. `parallel_extra_wall_seconds` registra la diferencia total, no una medición aislada del coste de serialización.

Reproducir únicamente si cambian algoritmo o condiciones: `python -m scripts.benchmark_ml` en la imagen analytics, contenedor temporal sin red, dos CPU y 1536 MiB. Los datos y repeticiones completos están en `evidencias/benchmark-ml.json`.

## Integración de aplicación

Express autentica y autoriza antes de extraer. Un ciudadano recibe 403; el conjunto MySQL global exige superadministrador; el admin limitado puede usar la demostración sintética. Los ámbitos se derivan de la sesión y se preservan hasta MongoDB. El navegador no suministra roles, snapshots ni credenciales internas.

El entrenamiento devuelve 202 y un ID. React consulta estados, modelo y métricas; permite estimar de una a ocho semanas y recuperar modelos después de recargar. MongoDB conserva entrada agregada del job, hash, origen, versión, parámetros, métricas, coeficientes y resultados de inferencia. Los trabajos interrumpidos se marcan como tales o recuperan un modelo ya persistido; no reentrenan silenciosamente.

Los datos sintéticos de demostración terminan en diciembre de 2025: las fechas proyectadas son posteriores a ese dataset, no un pronóstico actualizado de diciembre de 2026. MAE/RMSE se expresan en reportes; **R² no es porcentaje de aciertos**.
