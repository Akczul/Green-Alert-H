# Mediciones existentes, sin repetir el benchmark

Código comprobado: **f0607eec52588aa5866c220768a1e96cf04d8a7d**. Raíz: `raíz del clon`. Fecha local: 8 de diciembre de 2026 (America/Bogota). Las líneas corresponden a este commit, no al remoto ni a una entrega anterior.

Medición histórica ML identificada por commit **e38460a30655e063e219deec6df78539ce15b4a4**, conservada sin editar. No se ha ejecutado una nueva medición de rendimiento el 8 de diciembre. Los tests actuales prueban comportamiento, no actualizan estas medianas.

| Caso | Registros | Trabajadores | Repeticiones | Mediana secuencial | Mediana paralela | Aceleración | Equivalencia |
|---|---:|---:|---:|---:|---:|---:|---|
| Ridge sintético 104 semanas/4 zonas | 416 | 2 | 3 | 0.047157 s | 0.042521 s | 1.109× | Exacta |
| Ridge sintético 520 semanas/100 zonas | 52000 | 2 | 3 | 2.183784 s | 3.199173 s | 0.683× | Exacta |

Pool caliente; arranque separado **2.372021 s**. Host 8 CPU lógicas, cuota cgroup `200000 100000` (2 CPU), límite 1610612736 bytes (1,5 GiB); BLAS un hilo por proceso. Contenedor aislado sin red, pool caliente. Incluye preparación, serialización, coordinación, evaluación y ajuste final. RSS sumado puede contar memoria compartida. La aceleración no se presupone.

Se incluye preparación, transferencia entre procesos, coordinación, evaluación y reajuste. Dataset pequeño: mejora modesta; dataset grande: la copia/serialización y coordinación superan el beneficio. Dos PID no bastan para probar simultaneidad: el JSON conserva los intervalos; el caso pequeño tiene solapamientos positivos, el grande incluye una repetición sin solapamiento. No ocultar ese dato ni prometer escalado. Semilla 20261124, mismo hash de datos y artefacto determinista por comparación.

**Express:** health con SELECT 1 MySQL real. Secuencial 97.805619 ms; concurrente 90.445923 ms; 1.081×. Tres repeticiones alternadas. Muestra pequeña de E/S y cliente HTTP en red Docker; no mide paralelismo CPU ni capacidad sostenida. Timestamps se excluyen de equivalencia; estado y disponibilidad SQL deben coincidir. 20 solicitudes por modo y concurrencia cliente máxima 4.

**Spring Boot:** Replay Cassandra LWT + lectura canónica + logged batch de proyecciones. Secuencial 48.930881 ms; concurrente 23.751636 ms; 2.060×. Tres repeticiones alternadas. Muestra pequeña y caliente del mismo lote; incluye HTTP. Es concurrencia de E/S con cuatro workers configurados, no un benchmark CPU ni garantía de rendimiento sostenido. 4 eventos por lote, cero nuevos eventos creados; replay idempotente.

Los benchmarks Express/Spring no declaran commit propio dentro del JSON. Su procedencia es el archivo versionado y su historial local; no deben presentarse como benchmark del HEAD final. Las fuentes y límites de runtime evolucionaron después. Para reevaluación voluntaria están `apps/analytics/scripts/benchmark_ml.py` y los scripts de benchmark listados en `scripts/verificar-sustentacion.mjs`; nunca ejecutar una carga contra cuentas reales durante la exposición.
