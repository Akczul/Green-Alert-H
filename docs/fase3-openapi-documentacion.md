# Fase 3: contratos y documentación H

Alcance: A12, A13, A22, DOC24, DOC26, DOC48 y ENT06. Base local `a4e1713019a9befe6de4c8be792dde341a3b8a9c`, correspondiente al corte público confirmado `078ba2a82e5b89d1622c40bd43fedf57cb7b0a16`. No se modificaron contratos de negocio, servicios, credenciales ni fuentes móviles.

## Especificaciones y procedimiento reproducible

- Express: `apps/backend/docs/openapi.yaml`, 98 operaciones. Se corrigieron los nombres del DTO de auditoría a `action` y `occurred_at`, junto con estados JSON y campos nullable reales.
- FastAPI: `apps/analytics/evidence/openapi.json`, 13 operaciones, incluidas todas las rutas de trabajos, modelos, snapshot, resumen e inferencia. Se extrae desde la fábrica real sin ejecutar lifespan, entrenamientos ni consultas Mongo.
- Spring: `apps/events/evidence/openapi.json`, cinco operaciones de EventController. Se extrae del servicio local y se complementa explícitamente desde Errors, EventService y ServiceSecurity: 400/401/413/429/503, errores parciales, validaciones, Bearer interno de servicio y Bearer distinto para reconciliación. Estos complementos son documentación, no una modificación de autenticación. La salida cruda de springdoc no refleja todas las políticas del filtro.

`node scripts/refresh-service-openapi.mjs` regenera ambos servicios locales sin imprimir sus credenciales. Requiere el proyecto Compose existente en ejecución. Las rutas locales de contenedores corresponden al proyecto conservado. `node scripts/complete-openapi-contracts.mjs` mantiene los esquemas Express; no ejecutar otros generadores académicos históricos para esta fase.

`node scripts/check-openapi-services.mjs` ejecuta el comprobador Express y valida ambas especificaciones de servicios: formato OpenAPI, rutas/métodos frente a Python/Java, seguridad, cuerpos, respuestas y ejemplos sintéticos con AJV 2020. `node scripts/validate-openapi-fixtures.mjs` conserva los 71 contratos históricos de Express. Los ejemplos son estructurales: una fecha sintética válida para el schema puede quedar fuera del rango temporal de negocio al reproducirse en otra fecha.

Resultado: **98 + 13 + 5 operaciones**, **154 ejemplos sintéticos** y **71 contratos históricos** aprobados; evidencia en [fase3-openapi.json](evidencias/fase3-openapi.json). No se afirma aceptación funcional de cada combinación a partir de una validación OpenAPI. Las pruebas funcionales previas conservan su alcance.

## Diccionarios y referencias

`node scripts/generate-mysql-dictionary.mjs` consulta exclusivamente INFORMATION_SCHEMA del entorno identificado: **20 tablas, 265 columnas incluidas las vistas, 136 entradas de índices, 19 referencias y tres CHECK**. No exporta filas. El documento y JSON registran la captura y la estructura vigente, incluida 026; cada tabla tiene finalidad y un ejemplo sintético parcial, no una instrucción INSERT. Las vistas también se describen. Los cinco motores documentan colecciones de trabajos/resultados, particiones Cassandra, claves Redis y dimensiones/medidas Druid, con sus límites y referencias lógicas.

Los diccionarios están en [MySQL vigente](diccionario-mysql-actual.md) y [cinco motores](diccionario-cinco-motores.md). Las [referencias verificadas](referencias-tecnicas.md) incluyen autor institucional, fecha declarada o s. f., título y URL/DOI. Se corrigió el enlace de FastAPI trasladado a how-to; no se inventaron fechas editoriales.

## Sustentación y entrega

El mapa de 26 funciones se regeneró contra el commit local de código indicado, con líneas y fragmentos actuales. Su inventario contempla solo modificaciones de fuentes de producción al determinar si el código está limpio: documentación y los scripts de respaldo pendientes no alteran esos rangos.

La publicación H es una evolución independiente de la entrega académica original. [VERSION-H.md](VERSION-H.md) identifica repositorio y corte; PUBLICACION-H.json, generado en cada publicación saneada, relaciona el commit público con su fuente local. No se modifica Moodle ni D:\ENTREGA-GREENALERT. Los respaldos pendientes se conservan para su fase.

Los tres ejemplos de solicitudes risk/training/forecast también pasaron los modelos Pydantic vigentes, sin entrenar. Las validaciones semánticas posteriores al DTO siguen documentadas como reglas del caso de uso, no como garantía de OpenAPI.
