# Diccionario MySQL consolidado del estado local

Captura estructural: 2026-12-05T12:13:27.434Z. Fuente: INFORMATION_SCHEMA del sandbox marcado, después de las migraciones aplicadas. No contiene filas, credenciales, semillas MFA ni datos personales. No ejecutar el bootstrap ni las migraciones históricas para reproducir este documento sobre una base existente.

Cobertura: 20 tablas, 265 columnas, 136 entradas de índices, 19 referencias y 3 CHECK. El resto de motores se mantiene en [diccionario de cinco motores](diccionario-cinco-motores.md). Se incluyen los campos vigentes de sesiones/auditoría/jerarquía y las migraciones 023–026; este documento describe estructura, no la custodia de valores privados.

## admin_audit

Cambios administrativos de solo anexado; actor, destino y estados anterior/posterior. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id |
| occurred_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | occurred at |
| actor_id | bigint unsigned | No | Sin valor / NULL | MUL | actor id |
| action | varchar(40) | Sí | Sin valor / NULL | — | action |
| target_id | bigint unsigned | No | Sin valor / NULL | MUL | target id |
| before_state | json | No | Sin valor / NULL | — | before state |
| after_state | json | No | Sin valor / NULL | — | after state |
| correlation_id | char(36) | No | Sin valor / NULL | — | correlation id |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id":1,"occurred_at":"2026-12-01T00:00:00Z","actor_id":1}`

Índices:

- `admin_audit_actor`: no único, BTREE sobre `actor_id`, `occurred_at`.
- `admin_audit_target`: no único, BTREE sobre `target_id`, `occurred_at`.
- `PRIMARY`: único, BTREE sobre `id`.

Referencias: ninguna FK declarada.

## admin_mfa

Factor TOTP cifrado con AES-GCM y contador de uso; no se muestra ni se exporta información de filas. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | PRI | id usuario |
| encrypted_secret | varbinary(200) | Sí | Sin valor / NULL | — | encrypted secret |
| last_counter | bigint | Sí | -1 | — | last counter |
| created_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | created at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_usuario":1,"last_counter":1,"created_at":"2026-12-01T00:00:00Z"}`

Índices:

- `PRIMARY`: único, BTREE sobre `id_usuario`.

Referencias: ninguna FK declarada.

## alertas_entidad

Bandeja de avisos institucionales y estado de lectura de una asignación. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_alerta_entidad | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id alerta entidad |
| uuid | char(36) | Sí | uuid() | UNI; DEFAULT_GENERATED | uuid |
| id_reporte_entidad | bigint unsigned | Sí | Sin valor / NULL | MUL | id reporte entidad |
| id_reporte | bigint unsigned | Sí | Sin valor / NULL | MUL | id reporte |
| id_entidad | int | Sí | Sin valor / NULL | MUL | id entidad |
| tipo_alerta | enum('reporte_critico_asignado','reporte_prioritario_asignado','reporte_asignado') | Sí | Sin valor / NULL | — | tipo alerta |
| prioridad | enum('baja','media','alta','critica') | Sí | media | — | prioridad |
| titulo | varchar(180) | Sí | Sin valor / NULL | — | titulo |
| mensaje | text | Sí | Sin valor / NULL | — | mensaje |
| leida | tinyint(1) | Sí | 0 | — | leida |
| leida_at | datetime | No | Sin valor / NULL | — | leida at |
| leida_por | bigint unsigned | No | Sin valor / NULL | MUL | leida por |
| metadata | json | No | Sin valor / NULL | — | metadata |
| created_at | datetime | Sí | CURRENT_TIMESTAMP | DEFAULT_GENERATED | created at |
| updated_at | datetime | Sí | CURRENT_TIMESTAMP | DEFAULT_GENERATED on update CURRENT_TIMESTAMP | updated at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_alerta_entidad":1,"uuid":"00000000-0000-4000-8000-000000000001","id_reporte_entidad":1}`

Índices:

- `idx_alertas_entidad`: no único, BTREE sobre `id_entidad`.
- `idx_alertas_entidad_leida`: no único, BTREE sobre `id_entidad`, `leida`, `created_at`.
- `idx_alertas_entidad_prioridad`: no único, BTREE sobre `id_entidad`, `prioridad`, `created_at`.
- `idx_alertas_leida_por`: no único, BTREE sobre `leida_por`.
- `idx_alertas_reporte`: no único, BTREE sobre `id_reporte`.
- `idx_alertas_reporte_entidad`: no único, BTREE sobre `id_reporte_entidad`.
- `PRIMARY`: único, BTREE sobre `id_alerta_entidad`.
- `uq_alerta_reporte_entidad_tipo`: único, BTREE sobre `id_reporte_entidad`, `tipo_alerta`.
- `uq_alertas_entidad_uuid`: único, BTREE sobre `uuid`.

Referencias:

- `fk_alertas_entidad_entidad`: `id_entidad` → `entidades.id_entidad`; ON UPDATE CASCADE, ON DELETE CASCADE.

- `fk_alertas_entidad_leida_por`: `leida_por` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE SET NULL.

- `fk_alertas_entidad_reporte`: `id_reporte` → `reportes.id_reporte`; ON UPDATE CASCADE, ON DELETE CASCADE.

- `fk_alertas_entidad_reporte_entidad`: `id_reporte_entidad` → `reporte_entidades.id_reporte_entidad`; ON UPDATE CASCADE, ON DELETE CASCADE.

## cache_generation

Generación durable de invalidación de caché; Redis no decide la vigencia. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id | tinyint | Sí | Sin valor / NULL | PRI | id |
| revision | bigint unsigned | Sí | 0 | — | revision |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id":1,"revision":1}`

Índices:

- `PRIMARY`: único, BTREE sobre `id`.

Referencias: ninguna FK declarada.

## categorias_riesgo

Catálogo de clasificación, presentación y prioridad ambiental. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_categoria | int | Sí | Sin valor / NULL | PRI; auto_increment | id categoria |
| codigo | varchar(50) | Sí | Sin valor / NULL | UNI | codigo |
| nombre | varchar(100) | Sí | Sin valor / NULL | — | nombre |
| descripcion | text | No | Sin valor / NULL | — | descripcion |
| icono | varchar(255) | No | Sin valor / NULL | — | icono |
| color_hex | varchar(7) | No | Sin valor / NULL | — | color hex |
| nivel_prioridad_default | int | No | Sin valor / NULL | — | nivel prioridad default |
| activo | tinyint(1) | No | 1 | MUL | activo |
| created_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED | created at |
| updated_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED on update CURRENT_TIMESTAMP | updated at |
| deleted_at | datetime | No | Sin valor / NULL | MUL | deleted at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_categoria":1,"codigo":"ejemplo_sintetico","nombre":"ejemplo_sintetico"}`

Índices:

- `codigo`: único, BTREE sobre `codigo`.
- `idx_activo`: no único, BTREE sobre `activo`.
- `idx_codigo`: no único, BTREE sobre `codigo`.
- `idx_deleted_at`: no único, BTREE sobre `deleted_at`.
- `PRIMARY`: único, BTREE sobre `id_categoria`.

Referencias: ninguna FK declarada.

## entidades

Organizaciones responsables del seguimiento institucional. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_entidad | int | Sí | Sin valor / NULL | PRI; auto_increment | id entidad |
| nombre | varchar(120) | Sí | Sin valor / NULL | — | nombre |
| codigo | varchar(60) | Sí | Sin valor / NULL | UNI | codigo |
| descripcion | text | No | Sin valor / NULL | — | descripcion |
| activo | tinyint(1) | Sí | 1 | MUL | activo |
| created_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED | created at |
| updated_at | timestamp | No | Sin valor / NULL | on update CURRENT_TIMESTAMP | updated at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_entidad":1,"nombre":"ejemplo_sintetico","codigo":"ejemplo_sintetico"}`

Índices:

- `codigo`: único, BTREE sobre `codigo`.
- `idx_entidades_activo`: no único, BTREE sobre `activo`.
- `idx_entidades_codigo`: no único, BTREE sobre `codigo`.
- `PRIMARY`: único, BTREE sobre `id_entidad`.

Referencias: ninguna FK declarada.

## evidencias

Metadatos y referencias a archivos; no almacena el binario. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_evidencia | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id evidencia |
| uuid | varchar(36) | Sí | Sin valor / NULL | UNI | uuid |
| id_reporte | bigint unsigned | Sí | Sin valor / NULL | MUL | id reporte |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| tipo_archivo | varchar(50) | No | Sin valor / NULL | — | tipo archivo |
| url_archivo | varchar(512) | Sí | Sin valor / NULL | — | url archivo |
| nombre_original | varchar(255) | No | Sin valor / NULL | — | nombre original |
| mime_type | varchar(100) | No | Sin valor / NULL | — | mime type |
| tamano_bytes | bigint | No | Sin valor / NULL | — | tamano bytes |
| hash_sha256 | varchar(64) | No | Sin valor / NULL | MUL | hash sha256 |
| storage_provider | enum('local','cloudinary') | Sí | cloudinary | MUL | storage provider |
| cloudinary_public_id | varchar(255) | No | Sin valor / NULL | MUL | cloudinary public id |
| cloudinary_asset_id | varchar(255) | No | Sin valor / NULL | — | cloudinary asset id |
| cloudinary_resource_type | varchar(50) | No | Sin valor / NULL | — | cloudinary resource type |
| cloudinary_metadata | json | No | Sin valor / NULL | — | cloudinary metadata |
| metadatos_exif | json | No | Sin valor / NULL | — | metadatos exif |
| ia_analisis | text | No | Sin valor / NULL | — | ia analisis |
| ia_procesado | tinyint(1) | No | 0 | — | ia procesado |
| verificado | tinyint(1) | No | 0 | — | verificado |
| orden | int | No | 0 | MUL | orden |
| created_at | timestamp | No | CURRENT_TIMESTAMP | MUL; DEFAULT_GENERATED | created at |
| deleted_at | datetime | No | Sin valor / NULL | MUL | deleted at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_evidencia":1,"uuid":"00000000-0000-4000-8000-000000000001","id_reporte":1}`

Índices:

- `idx_cloudinary_public_id`: no único, BTREE sobre `cloudinary_public_id`.
- `idx_created_at`: no único, BTREE sobre `created_at`.
- `idx_deleted_at`: no único, BTREE sobre `deleted_at`.
- `idx_hash_sha256`: no único, BTREE sobre `hash_sha256`.
- `idx_orden`: no único, BTREE sobre `orden`.
- `idx_reporte`: no único, BTREE sobre `id_reporte`.
- `idx_storage_provider`: no único, BTREE sobre `storage_provider`.
- `idx_usuario`: no único, BTREE sobre `id_usuario`.
- `idx_uuid`: no único, BTREE sobre `uuid`.
- `PRIMARY`: único, BTREE sobre `id_evidencia`.
- `uuid`: único, BTREE sobre `uuid`.

Referencias:

- `fk_evidencias_reporte`: `id_reporte` → `reportes.id_reporte`; ON UPDATE CASCADE, ON DELETE CASCADE.

- `fk_evidencias_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE RESTRICT.

## fcm_tokens

Registro de dispositivos y hash de token para entrega push; información privada. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_fcm_token | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id fcm token |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| token | text | Sí | Sin valor / NULL | — | token |
| token_hash | char(64) | Sí | Sin valor / NULL | UNI | token hash |
| activo | tinyint(1) | No | 1 | — | activo |
| user_agent | varchar(255) | No | Sin valor / NULL | — | user agent |
| last_seen_at | datetime | No | CURRENT_TIMESTAMP | MUL; DEFAULT_GENERATED | last seen at |
| created_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED | created at |
| updated_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED on update CURRENT_TIMESTAMP | updated at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_usuario":1,"activo":1,"user_agent":"ejemplo_sintetico"}`

Índices:

- `idx_fcm_tokens_last_seen_at`: no único, BTREE sobre `last_seen_at`.
- `idx_fcm_tokens_usuario_activo`: no único, BTREE sobre `id_usuario`, `activo`.
- `PRIMARY`: único, BTREE sobre `id_fcm_token`.
- `uk_fcm_tokens_hash`: único, BTREE sobre `token_hash`.

Referencias:

- `fk_fcm_tokens_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE CASCADE.

## federated_identities

Vínculo explícito entre identidad externa y usuario, único por proveedor/sujeto y proveedor/usuario. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id |
| provider | varchar(40) | Sí | Sin valor / NULL | MUL | provider |
| subject | varchar(255) | Sí | Sin valor / NULL | — | subject |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| email | varchar(100) | Sí | Sin valor / NULL | — | email |
| created_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | created at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id":1,"provider":"ejemplo_sintetico","subject":"ejemplo_sintetico"}`

Índices:

- `fk_federated_usuario`: no único, BTREE sobre `id_usuario`.
- `PRIMARY`: único, BTREE sobre `id`.
- `uq_federated_provider_subject`: único, BTREE sobre `provider`, `subject`.
- `uq_federated_provider_user`: único, BTREE sobre `provider`, `id_usuario`.

Referencias:

- `fk_federated_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE NO ACTION, ON DELETE CASCADE.

## integration_outbox

Hechos pendientes de publicación hacia servicios derivados; reintentos e identificadores estables. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id |
| event_id | char(36) | Sí | Sin valor / NULL | UNI | event id |
| report_uuid | char(36) | Sí | Sin valor / NULL | — | report uuid |
| payload | json | Sí | Sin valor / NULL | — | payload |
| attempts | int unsigned | Sí | 0 | — | attempts |
| available_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | available at |
| delivered_at | datetime(3) | No | Sin valor / NULL | MUL | delivered at |
| last_error | varchar(100) | No | Sin valor / NULL | — | last error |
| created_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | created at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id":1,"event_id":"ejemplo_sintetico","report_uuid":"00000000-0000-4000-8000-000000000001"}`

Índices:

- `event_id`: único, BTREE sobre `event_id`.
- `pending`: no único, BTREE sobre `delivered_at`, `available_at`, `id`.
- `PRIMARY`: único, BTREE sobre `id`.

Referencias: ninguna FK declarada.

## notificaciones

Bandeja individual de avisos y lectura. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_notificacion | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id notificacion |
| uuid | varchar(36) | Sí | Sin valor / NULL | UNI | uuid |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| tipo | enum('reporte_estado','reporte_comentario','reporte_creado','reporte_asignado_entidad','alerta_zona','sistema') | Sí | Sin valor / NULL | — | tipo |
| titulo | varchar(150) | Sí | Sin valor / NULL | — | titulo |
| mensaje | text | Sí | Sin valor / NULL | — | mensaje |
| referencia_tipo | varchar(30) | No | Sin valor / NULL | MUL | referencia tipo |
| referencia_uuid | varchar(36) | No | Sin valor / NULL | — | referencia uuid |
| link | varchar(255) | No | Sin valor / NULL | — | link |
| leida | tinyint(1) | No | 0 | — | leida |
| leida_at | datetime | No | Sin valor / NULL | — | leida at |
| created_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED | created at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_notificacion":1,"uuid":"00000000-0000-4000-8000-000000000001","id_usuario":1}`

Índices:

- `idx_notificaciones_referencia`: no único, BTREE sobre `referencia_tipo`, `referencia_uuid`.
- `idx_notificaciones_usuario_leida`: no único, BTREE sobre `id_usuario`, `leida`, `created_at`.
- `idx_notificaciones_uuid`: no único, BTREE sobre `uuid`.
- `PRIMARY`: único, BTREE sobre `id_notificacion`.
- `uuid`: único, BTREE sobre `uuid`.

Referencias:

- `fk_notificaciones_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE CASCADE.

## parametros_sistema

Parámetros operativos de lista cerrada, con revisión para actualización optimista. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| clave | varchar(80) | Sí | Sin valor / NULL | PRI | clave |
| valor | int | Sí | Sin valor / NULL | — | valor |
| revision | bigint unsigned | Sí | 0 | — | revision |
| updated_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | updated at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"clave":"usuarios.pagina_por_defecto","valor":20,"revision":1}`

Índices:

- `PRIMARY`: único, BTREE sobre `clave`.

Referencias: ninguna FK declarada.

Restricciones CHECK:

- `chk_parametro_valor`: `('valor' between 10 and 100)`.

## refresh_tokens

Sesiones revocables: solo hashes de refresh, UUID de sesión, versión y tiempos; nunca tokens en claro. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_refresh_token | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id refresh token |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| token_hash | varchar(64) | Sí | Sin valor / NULL | UNI | token hash |
| session_id | char(36) | No | Sin valor / NULL | MUL | session id |
| auth_version | int unsigned | Sí | 0 | — | auth version |
| expires_at | datetime | Sí | Sin valor / NULL | MUL | expires at |
| revoked_at | datetime | No | Sin valor / NULL | MUL | revoked at |
| user_agent | varchar(255) | No | Sin valor / NULL | — | user agent |
| ip_address | varchar(45) | No | Sin valor / NULL | — | ip address |
| created_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED | created at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_usuario":1,"session_id":"ejemplo_sintetico","auth_version":1}`

Índices:

- `idx_refresh_expires_at`: no único, BTREE sobre `expires_at`.
- `idx_refresh_revoked_at`: no único, BTREE sobre `revoked_at`.
- `idx_refresh_session`: no único, BTREE sobre `session_id`, `revoked_at`.
- `idx_refresh_token_hash`: no único, BTREE sobre `token_hash`.
- `idx_refresh_usuario`: no único, BTREE sobre `id_usuario`.
- `PRIMARY`: único, BTREE sobre `id_refresh_token`.
- `token_hash`: único, BTREE sobre `token_hash`.

Referencias:

- `fk_refresh_tokens_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE CASCADE.

## reporte_entidades

Relación reporte-entidad con prioridad y ciclo de atención independiente. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_reporte_entidad | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id reporte entidad |
| id_reporte | bigint unsigned | Sí | Sin valor / NULL | MUL | id reporte |
| id_entidad | int | Sí | Sin valor / NULL | MUL | id entidad |
| tipo_asignacion | enum('principal','apoyo') | Sí | principal | MUL | tipo asignacion |
| prioridad | enum('baja','media','alta','critica') | Sí | media | MUL | prioridad |
| estado_atencion | enum('pendiente','en_atencion','atendido','cerrado') | Sí | pendiente | MUL | estado atencion |
| comentario | text | No | Sin valor / NULL | — | comentario |
| asignado_at | timestamp | No | CURRENT_TIMESTAMP | MUL; DEFAULT_GENERATED | asignado at |
| actualizado_at | timestamp | No | Sin valor / NULL | on update CURRENT_TIMESTAMP | actualizado at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_reporte_entidad":1,"id_reporte":1,"id_entidad":1}`

Índices:

- `idx_reporte_entidades_asignado_at`: no único, BTREE sobre `asignado_at`.
- `idx_reporte_entidades_entidad`: no único, BTREE sobre `id_entidad`.
- `idx_reporte_entidades_estado_atencion`: no único, BTREE sobre `estado_atencion`.
- `idx_reporte_entidades_prioridad`: no único, BTREE sobre `prioridad`.
- `idx_reporte_entidades_reporte`: no único, BTREE sobre `id_reporte`.
- `idx_reporte_entidades_tipo`: no único, BTREE sobre `tipo_asignacion`.
- `PRIMARY`: único, BTREE sobre `id_reporte_entidad`.
- `unique_reporte_entidad`: único, BTREE sobre `id_reporte`, `id_entidad`.

Referencias:

- `fk_reporte_entidades_entidad`: `id_entidad` → `entidades.id_entidad`; ON UPDATE CASCADE, ON DELETE CASCADE.

- `fk_reporte_entidades_reporte`: `id_reporte` → `reportes.id_reporte`; ON UPDATE CASCADE, ON DELETE CASCADE.

## reporte_likes

Reacciones únicas de usuarios sobre reportes. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_like | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id like |
| id_reporte | bigint unsigned | Sí | Sin valor / NULL | MUL | id reporte |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| created_at | timestamp | No | CURRENT_TIMESTAMP | MUL; DEFAULT_GENERATED | created at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_like":1,"id_reporte":1,"id_usuario":1}`

Índices:

- `idx_reporte_likes_created_at`: no único, BTREE sobre `created_at`.
- `idx_reporte_likes_usuario`: no único, BTREE sobre `id_usuario`.
- `PRIMARY`: único, BTREE sobre `id_like`.
- `uk_reporte_likes_reporte_usuario`: único, BTREE sobre `id_reporte`, `id_usuario`.

Referencias:

- `fk_reporte_likes_reporte`: `id_reporte` → `reportes.id_reporte`; ON UPDATE CASCADE, ON DELETE CASCADE.

- `fk_reporte_likes_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE CASCADE.

## reporte_vistas

Registro de consultas de reportes para métricas. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_vista | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id vista |
| id_reporte | bigint unsigned | Sí | Sin valor / NULL | MUL | id reporte |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| created_at | timestamp | No | CURRENT_TIMESTAMP | MUL; DEFAULT_GENERATED | created at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_vista":1,"id_reporte":1,"id_usuario":1}`

Índices:

- `idx_reporte_vistas_created_at`: no único, BTREE sobre `created_at`.
- `idx_reporte_vistas_usuario`: no único, BTREE sobre `id_usuario`.
- `PRIMARY`: único, BTREE sobre `id_vista`.
- `uk_reporte_vistas_reporte_usuario`: único, BTREE sobre `id_reporte`, `id_usuario`.

Referencias:

- `fk_reporte_vistas_reporte`: `id_reporte` → `reportes.id_reporte`; ON UPDATE CASCADE, ON DELETE CASCADE.

- `fk_reporte_vistas_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE CASCADE.

## reportes

Reporte ambiental transaccional: autor, categoría, estado, coordenadas, fechas y eliminación lógica. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_reporte | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id reporte |
| uuid | varchar(36) | Sí | Sin valor / NULL | UNI | uuid |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| tipo_contaminacion | varchar(50) | Sí | Sin valor / NULL | MUL | tipo contaminacion |
| subcategoria | varchar(100) | No | Sin valor / NULL | — | subcategoria |
| estado | enum('pendiente','en_proceso','resuelto','rechazado') | No | pendiente | MUL | estado |
| nivel_severidad | enum('bajo','medio','alto','critico') | No | medio | MUL | nivel severidad |
| titulo | varchar(255) | Sí | Sin valor / NULL | — | titulo |
| descripcion | text | No | Sin valor / NULL | — | descripcion |
| latitud | decimal(10,8) | No | Sin valor / NULL | MUL | latitud |
| longitud | decimal(11,8) | No | Sin valor / NULL | — | longitud |
| punto_geo | point | No | Sin valor / NULL | — | punto geo |
| direccion | varchar(255) | No | Sin valor / NULL | — | direccion |
| municipio | varchar(100) | No | Sin valor / NULL | MUL | municipio |
| departamento | varchar(100) | No | Sin valor / NULL | — | departamento |
| votos_relevancia | int | No | 0 | — | votos relevancia |
| vistas | int | No | 0 | — | vistas |
| ia_etiquetas | json | No | Sin valor / NULL | — | ia etiquetas |
| ia_confianza | decimal(5,2) | No | Sin valor / NULL | — | ia confianza |
| ia_procesado | tinyint(1) | No | 0 | — | ia procesado |
| confianza_evidencia | tinyint unsigned | No | Sin valor / NULL | MUL | confianza evidencia |
| comentario_moderacion | text | No | Sin valor / NULL | MUL | comentario moderacion |
| created_at | timestamp | No | CURRENT_TIMESTAMP | MUL; DEFAULT_GENERATED | created at |
| updated_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED on update CURRENT_TIMESTAMP | updated at |
| deleted_at | datetime | No | Sin valor / NULL | MUL | deleted at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_reporte":1,"uuid":"00000000-0000-4000-8000-000000000001","id_usuario":1}`

Índices:

- `idx_comentario_moderacion`: no único, BTREE sobre `comentario_moderacion`.
- `idx_created_at`: no único, BTREE sobre `created_at`.
- `idx_deleted_at`: no único, BTREE sobre `deleted_at`.
- `idx_estado`: no único, BTREE sobre `estado`.
- `idx_municipio`: no único, BTREE sobre `municipio`.
- `idx_nivel_severidad`: no único, BTREE sobre `nivel_severidad`.
- `idx_reportes_confianza_evidencia`: no único, BTREE sobre `confianza_evidencia`.
- `idx_reportes_estado_created_at`: no único, BTREE sobre `estado`, `created_at`.
- `idx_reportes_latitud_longitud`: no único, BTREE sobre `latitud`, `longitud`.
- `idx_reportes_tipo_created_at`: no único, BTREE sobre `tipo_contaminacion`, `created_at`.
- `idx_tipo_contaminacion`: no único, BTREE sobre `tipo_contaminacion`.
- `idx_usuario`: no único, BTREE sobre `id_usuario`.
- `idx_uuid`: no único, BTREE sobre `uuid`.
- `PRIMARY`: único, BTREE sobre `id_reporte`.
- `uuid`: único, BTREE sobre `uuid`.

Referencias:

- `fk_reportes_usuario`: `id_usuario` → `usuarios.id_usuario`; ON UPDATE CASCADE, ON DELETE RESTRICT.

## security_audit

Eventos de seguridad de solo anexado; excluye contraseñas y tokens. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id |
| occurred_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | occurred at |
| actor_id | bigint unsigned | No | Sin valor / NULL | MUL | actor id |
| method | varchar(10) | Sí | Sin valor / NULL | — | method |
| resource | varchar(200) | Sí | Sin valor / NULL | — | resource |
| status_code | smallint unsigned | Sí | Sin valor / NULL | — | status code |
| correlation_id | char(36) | Sí | Sin valor / NULL | — | correlation id |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id":1,"occurred_at":"2026-12-01T00:00:00Z","actor_id":1}`

Índices:

- `actor_time`: no único, BTREE sobre `actor_id`, `occurred_at`.
- `PRIMARY`: único, BTREE sobre `id`.

Referencias: ninguna FK declarada.

## session_activity

Actividad temporal de cada sesión para caducidad por inactividad y absoluta. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| session_id | char(36) | Sí | Sin valor / NULL | PRI | session id |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | MUL | id usuario |
| started_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | started at |
| last_seen_at | datetime(3) | Sí | CURRENT_TIMESTAMP(3) | DEFAULT_GENERATED | last seen at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"session_id":"ejemplo_sintetico","id_usuario":1,"started_at":"2026-12-01T00:00:00Z"}`

Índices:

- `PRIMARY`: único, BTREE sobre `session_id`.
- `user_sessions`: no único, BTREE sobre `id_usuario`.

Referencias: ninguna FK declarada.

## usuarios

Identidad, perfil y privilegios locales. El registro público crea ciudadano; los privilegios se asignan por mecanismos autorizados. Motor: InnoDB.

| Campo | Tipo / valores admitidos | Obligatorio (NOT NULL) | Predeterminado | Clave / generación | Descripción adicional |
| --- | --- | --- | --- | --- | --- |
| id_usuario | bigint unsigned | Sí | Sin valor / NULL | PRI; auto_increment | id usuario |
| uuid | varchar(36) | Sí | Sin valor / NULL | UNI | uuid |
| google_id | varchar(255) | No | Sin valor / NULL | UNI | google id |
| facebook_id | varchar(255) | No | Sin valor / NULL | UNI | facebook id |
| nombre | varchar(100) | Sí | Sin valor / NULL | — | nombre |
| apellido | varchar(100) | Sí | Sin valor / NULL | — | apellido |
| email | varchar(100) | Sí | Sin valor / NULL | UNI | email |
| password_hash | varchar(255) | No | Sin valor / NULL | — | password hash |
| auth_version | int unsigned | Sí | 0 | — | auth version |
| rol | enum('ciudadano','moderador','admin','entidad') | No | ciudadano | MUL | rol |
| nivel_admin | enum('global','ambito') | No | Sin valor / NULL | — | nivel admin |
| ambito_entidad | int | No | Sin valor / NULL | MUL | ambito entidad |
| id_entidad | int | No | Sin valor / NULL | MUL | id entidad |
| activo | tinyint(1) | No | 1 | — | activo |
| email_verificado | tinyint(1) | No | 0 | — | email verificado |
| avatar_url | varchar(255) | No | Sin valor / NULL | — | avatar url |
| telefono | varchar(20) | No | Sin valor / NULL | — | telefono |
| notification_preferences | json | No | Sin valor / NULL | — | notification preferences |
| ultimo_acceso | datetime | No | Sin valor / NULL | — | ultimo acceso |
| token_reset | varchar(64) | No | Sin valor / NULL | — | token reset |
| token_reset_exp | datetime | No | Sin valor / NULL | — | token reset exp |
| email_verification_token | varchar(64) | No | Sin valor / NULL | MUL | email verification token |
| email_verification_exp | datetime | No | Sin valor / NULL | MUL | email verification exp |
| otp_code_hash | varchar(64) | No | Sin valor / NULL | MUL | otp code hash |
| otp_exp | datetime | No | Sin valor / NULL | MUL | otp exp |
| otp_attempts | int | No | 0 | — | otp attempts |
| otp_last_request | datetime | No | Sin valor / NULL | — | otp last request |
| created_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED | created at |
| updated_at | timestamp | No | CURRENT_TIMESTAMP | DEFAULT_GENERATED on update CURRENT_TIMESTAMP | updated at |
| deleted_at | datetime | No | Sin valor / NULL | MUL | deleted at |

Ejemplo sintético parcial (no es un INSERT ni una fila real): `{"id_usuario":1,"uuid":"00000000-0000-4000-8000-000000000001","google_id":"ejemplo_sintetico"}`

Índices:

- `email`: único, BTREE sobre `email`.
- `facebook_id`: único, BTREE sobre `facebook_id`.
- `fk_usuarios_ambito_entidad`: no único, BTREE sobre `ambito_entidad`.
- `google_id`: único, BTREE sobre `google_id`.
- `idx_deleted_at`: no único, BTREE sobre `deleted_at`.
- `idx_email`: no único, BTREE sobre `email`.
- `idx_email_verification_exp`: no único, BTREE sobre `email_verification_exp`.
- `idx_email_verification_token`: no único, BTREE sobre `email_verification_token`.
- `idx_facebook_id`: no único, BTREE sobre `facebook_id`.
- `idx_google_id`: no único, BTREE sobre `google_id`.
- `idx_otp_code_hash`: no único, BTREE sobre `otp_code_hash`.
- `idx_otp_exp`: no único, BTREE sobre `otp_exp`.
- `idx_rol`: no único, BTREE sobre `rol`.
- `idx_usuarios_id_entidad`: no único, BTREE sobre `id_entidad`.
- `idx_usuarios_nivel_admin`: no único, BTREE sobre `rol`, `nivel_admin`, `activo`.
- `idx_uuid`: no único, BTREE sobre `uuid`.
- `PRIMARY`: único, BTREE sobre `id_usuario`.
- `uuid`: único, BTREE sobre `uuid`.

Referencias:

- `fk_usuarios_ambito_entidad`: `ambito_entidad` → `entidades.id_entidad`; ON UPDATE RESTRICT, ON DELETE RESTRICT.

- `fk_usuarios_entidad`: `id_entidad` → `entidades.id_entidad`; ON UPDATE CASCADE, ON DELETE SET NULL.

Restricciones CHECK:

- `chk_usuarios_global_sin_ambito`: `(('nivel_admin' is null) or ('nivel_admin' = _latin1\'ambito\') or ('ambito_entidad' is null))`.

- `chk_usuarios_nivel_solo_admin`: `(('rol' = _latin1\'admin\') or (('nivel_admin' is null) and ('ambito_entidad' is null)))`.


## Vista v_reportes_con_autor

Proyección de lectura de reportes y sus relaciones. Sin índices físicos ni FK propios. Ejemplo sintético parcial: identificador 1.

| Campo | Tipo | Nullable |
| --- | --- | --- |
| id_reporte | bigint unsigned | NO |
| uuid | varchar(36) | NO |
| id_usuario | bigint unsigned | NO |
| tipo_contaminacion | varchar(50) | NO |
| subcategoria | varchar(100) | YES |
| estado | enum('pendiente','en_proceso','resuelto','rechazado') | YES |
| nivel_severidad | enum('bajo','medio','alto','critico') | YES |
| titulo | varchar(255) | NO |
| descripcion | text | YES |
| latitud | decimal(10,8) | YES |
| longitud | decimal(11,8) | YES |
| punto_geo | point | YES |
| direccion | varchar(255) | YES |
| municipio | varchar(100) | YES |
| departamento | varchar(100) | YES |
| votos_relevancia | int | YES |
| vistas | int | YES |
| ia_etiquetas | json | YES |
| ia_confianza | decimal(5,2) | YES |
| ia_procesado | tinyint(1) | YES |
| confianza_evidencia | tinyint unsigned | YES |
| comentario_moderacion | text | YES |
| created_at | timestamp | YES |
| updated_at | timestamp | YES |
| deleted_at | datetime | YES |
| autor_nombre | varchar(100) | YES |
| autor_apellido | varchar(100) | YES |
| autor_email | varchar(100) | YES |
| autor_rol | enum('ciudadano','moderador','admin','entidad') | YES |

## Vista v_reportes_con_evidencias

Proyección de lectura de reportes y sus relaciones. Sin índices físicos ni FK propios. Ejemplo sintético parcial: identificador 1.

| Campo | Tipo | Nullable |
| --- | --- | --- |
| id_reporte | bigint unsigned | NO |
| uuid | varchar(36) | NO |
| titulo | varchar(255) | NO |
| estado | enum('pendiente','en_proceso','resuelto','rechazado') | YES |
| municipio | varchar(100) | YES |
| evidencia_count | bigint | NO |

## Vista v_usuarios_activos

Proyección de lectura de usuarios activos. Sin índices físicos ni FK propios. Ejemplo sintético parcial: identificador 1.

| Campo | Tipo | Nullable |
| --- | --- | --- |
| id_usuario | bigint unsigned | NO |
| uuid | varchar(36) | NO |
| google_id | varchar(255) | YES |
| facebook_id | varchar(255) | YES |
| nombre | varchar(100) | NO |
| apellido | varchar(100) | NO |
| email | varchar(100) | NO |
| password_hash | varchar(255) | YES |
| auth_version | int unsigned | NO |
| rol | enum('ciudadano','moderador','admin','entidad') | YES |
| id_entidad | int | YES |
| activo | tinyint(1) | YES |
| email_verificado | tinyint(1) | YES |
| avatar_url | varchar(255) | YES |
| telefono | varchar(20) | YES |
| notification_preferences | json | YES |
| ultimo_acceso | datetime | YES |
| token_reset | varchar(64) | YES |
| token_reset_exp | datetime | YES |
| email_verification_token | varchar(64) | YES |
| email_verification_exp | datetime | YES |
| otp_code_hash | varchar(64) | YES |
| otp_exp | datetime | YES |
| otp_attempts | int | YES |
| otp_last_request | datetime | YES |
| created_at | timestamp | YES |
| updated_at | timestamp | YES |
| deleted_at | datetime | YES |
