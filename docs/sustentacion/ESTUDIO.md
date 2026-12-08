# Estudiar GreenAlert H

[Mapa exacto de26funciones](MAPA.md) · [Ridge](ML.md) · [Pipelines](PIPELINES.md) · [Benchmarks históricos](BENCHMARKS.md). Referencias funcionales f0607ee; los commits del repositorio H son de historial saneado independiente. Los enlaces fuente son relativos; números de línea corresponden a esa fuente, no a modificaciones futuras.

Diagramas Mermaid fuente en esta carpeta. Corrección de infraestructura: el compose actual usa **MySQL** para metadatos Druid, no PostgreSQL. MySQLnegocio, Mongo modelos/jobs, Cassandra eventos, Redis sesiones/caché, Druid indicadores. Ver diccionarios existentes y compose.datos.yml.

Seguridad: docs/contrato-autenticacion-seguridad.md y seguridad-permisos-concurrencia.md. Arquitectura: docs/hexagonal-identidad-reportes.md. Contratos: inventario OpenAPI y evidence de cada backend. Reportes UUID/outbox son fuente compartida; reconciliación Druid explícita, no tiempo real. No confundir311asyncExpress conCPU paralelo; Ridge usa12ajustesCV/2procesos/una función núcleo.
