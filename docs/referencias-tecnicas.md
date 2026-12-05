# Referencias técnicas verificadas

Consulta: 5 de diciembre de 2026. Fuentes primarias verificadas mediante sus páginas oficiales. «s. f.» indica que la página no declara fecha editorial; la fecha de consulta no se presenta como publicación. Las versiones utilizadas están fijadas en los lockfiles del proyecto; las páginas «latest» pueden describir versiones posteriores.

| Autor institucional | Fecha | Título y fuente | Aplicación en GreenAlert |
| --- | --- | --- | --- |
| OpenAPI Initiative / Linux Foundation | 2021-02-15 | [OpenAPI Specification 3.1.0](https://spec.openapis.org/oas/v3.1.0.html) | Contratos de servicios, componentes, seguridad y ejemplos; Express conserva su dialecto 3.0.3 |
| IETF; Fielding, Nottingham y Reschke | Junio de 2022 | [HTTP Semantics, RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html), DOI: 10.17487/RFC9110 | Métodos, códigos y semántica HTTP |
| Proyecto FastAPI | s. f. | [Extending OpenAPI](https://fastapi.tiangolo.com/how-to/extending-openapi/) | Regeneración desde create_app().openapi(); la antigua ruta advanced cambió |
| Proyecto springdoc-openapi | s. f. | [Documentación springdoc-openapi](https://springdoc.org/) | Extracción de /v3/api-docs; anotaciones complementadas con Errors y ServiceSecurity |
| Oracle | s. f. | [MySQL 8.4 Reference Manual: INFORMATION_SCHEMA Tables](https://dev.mysql.com/doc/refman/8.4/en/information-schema.html) | Extracción de columnas, restricciones, índices y relaciones |
| MongoDB, Inc. | s. f. | [Schema Validation](https://www.mongodb.com/docs/manual/core/schema-validation/) | Separación entre validador de colección y validaciones de aplicación |
| Redis | s. f. | [Redis Strings](https://redis.io/docs/latest/develop/data-types/strings/) | Caché serializada mediante GET/SET y expiración; no sesiones |
| Apache Software Foundation | s. f. | [Apache Cassandra: Data Modeling](https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/index.html) | Particiones y tablas orientadas a consultas, sin FK relacional |
| Apache Software Foundation | s. f. | [Apache Druid: Ingestion overview](https://druid.apache.org/docs/latest/ingestion/index.html) | Ingestión y agregación temporal; reconciliación explícita |
| Desarrolladores de scikit-learn | s. f. | [Ridge](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html) | Referencia conceptual para regularización L2; el código y las mediciones existentes son la evidencia del modelo propio |

Estas referencias sustentan decisiones técnicas; no certifican que un servicio externo funcionó ni sustituyen las pruebas locales. No se atribuyen contribuciones personales del equipo a autores de documentación de terceros.
