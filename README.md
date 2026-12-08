# GreenAlert H

Plataforma ciudadana para registrar y consultar problemáticas ambientales. Integra React, Express/MySQL/Redis, FastAPI/MongoDB, Spring Boot/Cassandra/Apache Druid y React Native Android. Son tres backends; FastAPI conserva el cálculo y machine learning como servicio monolítico.

## Inicio rápido en otro ordenador

Lee [instalación completa](docs/instalacion/EQUIPO.md). Requiere Git, Node24 y Docker Linux/Composev2. Desde un clon nuevo: `node scripts/equipo.mjs init`, `config`, `up`, `check` (cada acción como argumento separado). No instalar los cinco motores, Python o Java en el host. Los proveedores usan cuentas propias y son opcionales para el núcleo; no se incluyen credenciales.

Para estudiar o modificar: [índice técnico](docs/sustentacion/ESTUDIO.md), [configuración](docs/instalacion/CONFIGURACION.md), [Android](docs/instalacion/ANDROID.md) e [instrucciones/prompt para IA](docs/agentes-ia/INCORPORACION.md). [Resultados de reproducibilidad](docs/instalacion/REPRODUCIBILIDAD.md).

## Empezar

- [Instalación, recuperación del entorno y cambio de carpeta](docs/instalacion-greenalert-h.md).
- [Configuración privada de proveedores](docs/credenciales-servicios.md): usar ejemplos y archivos locales ignorados; ningún secreto debe ir al frontend.
- [Integración y orden de arranque](docs/integracion-final.md).
- [Cierre SMTP, ML y pipelines](docs/cierre-smtp-ml/README.md).
- [Pruebas y límites comprobados](docs/cierre-smtp-ml/04-verificacion.md).
- [Cierre hexagonal de identidad y reportes: código, puertos y pruebas](docs/hexagonal-identidad-reportes.md).
- [Mapa de 26 funciones, archivos, líneas y demostraciones](docs/cierre-smtp-ml/05-mapa-tecnico.md).
- [Fase 2: seguridad, permisos, parámetros y concurrencia](docs/seguridad-permisos-concurrencia.md).
- [Matriz original de 227 criterios](docs/auditoria-final-local/05-matriz-cumplimiento-final.md).

- [Fase 3: OpenAPI, diccionarios y referencias](docs/fase3-openapi-documentacion.md).
- [Identificación de la versión H publicada](docs/VERSION-H.md).

- [Respaldo y recuperación comprobada de los cinco motores](docs/respaldo-restauracion-cinco-motores.md).
- [Fase 5: recorridos, accesibilidad web/móvil y aceptación física pendiente](docs/fase5-experiencia-accesibilidad.md).
- [Android local: Google/Microsoft con PKCE, cuentas, recuperación HTTPS, capturas aisladas, alertas e instalación](docs/android-flujos-seguros.md).

## Organización

| Ruta | Responsabilidad |
| --- | --- |
| `apps/backend` | Express, identidad, permisos, SQL, sesiones, SMTP y outbox |
| `apps/analytics` | FastAPI monolítico, Ridge, procesos CPU y persistencia MongoDB |
| `apps/events` | Spring Boot, concurrencia de eventos, Cassandra y reconciliación Druid |
| `apps/frontend` | React/Vite y vistas de análisis |
| `apps/mobile` | React Native Android; fuentes, pruebas y receta APK |
| `scripts`, `compose.*.yml`, `config` | Verificación local e infraestructura/configuraciones de ejemplo |
| `docs/cierre-smtp-ml` | Resultados, evidencia saneada y guía para sustentación |

## Estado comprobado

SMTP: recepción, recuperación y nuevo login aceptados personalmente. ML: StandardScaler + Ridge con 12 ajustes temporales distribuidos entre dos procesos, inferencia e historial visibles en React. La demostración usa datos sintéticos: el historial real es insuficiente para validación ambiental. El benchmark conserva un caso paralelo más lento.

Continuación del 4 de diciembre: arquitectura principal separada en 17 módulos de negocio y dominio común; nueve controladores de compatibilidad. **706 pruebas Express** aprobadas (222 arquitectónicas incluidas), 33 contratos MySQL de lectura, 38 de creación y 27 comprobaciones SQL de seguridad. OpenAPI: 96 operaciones y 71 fixtures históricos validados. Las regresiones anteriores React/móvil/Python/Java y sus condiciones están en el cierre; no se repitieron suites ajenas a esta extracción.

APK local actualizada el 6 de diciembre: `.local/apk/greenalert.apk`, arm64, Android API 24 o superior, firma de evaluación compatible con la anterior y procedencia en `.local/apk/apk.json`. Fuente `bd2ee638b53b5c7aedc2009e4d16ef0e0d4ca2ea`; SHA-256 `235d904309c905b76ce1800dbc155e73a52ee38d9be94b5c8f630703465dff13`. Compilación, permisos, confianza TLS limitada a localhost y búsqueda de secretos configurados verificados. Instrucciones y aceptación pendiente en la [guía Android](docs/android-flujos-seguros.md). Se conserva como referencia la [publicación de evaluación anterior](https://github.com/Akczul/Green-Alert-H/releases/tag/h-evaluacion-20261203-f613ba91); esta intervención no publica artefactos.

Contraseñas nuevas: mínimo 15, u 8 únicamente con MFA administrativo obligatorio verificado por el servidor. Las contraseñas existentes conservan validez.

La matriz vigente registra 216/226 aplicables completos (95,58 %) y 213/223 obligatorios (95,52 %). La fase 5 acredita U16, U17, U18, U20, U24, U25, DOC40 y DOC41 con 71 pruebas React, 72 móviles y 110 estados de navegador (86 completos y 24 de regresión incremental). A18 conserva cumplimiento parcial por aceptación física/TalkBack pendiente. Parciales/no verificados no reciben crédito. No equivale a una calificación docente.

## Verificación local

```powershell
npm.cmd run test:cierre -- --plan
npm.cmd run test:cierre -- --only=express
npm.cmd run test:cierre -- --only=frontend
```

Los pasos con Docker requieren el entorno existente. Compilación, benchmarks, datos y aceptación personal son procedimientos distintos; no se publican workflows automáticos.

## Publicación y privacidad

Destino autorizado: https://github.com/Akczul/Green-Alert-H. El corte publicable tiene historial independiente y revisado; no incorpora los ancestros académicos ni archivos privados. Excluye `.env`, claves, cuentas de servicio, sesiones, bases, uploads, artefactos privados y reportes históricos con datos personales. Los ejemplos y fixtures deben ser sintéticos. `PUBLICACION-H.json` registra su procedencia.

La entrega académica original permanece intacta. La carpeta activa es `D:\Green Alerts`; `D:\Green Alert H` es el destino preparado para renombrar desde fuera de Codex, conservando el proyecto Compose y sus volúmenes. Las líneas del mapa corresponden al commit indicado, aunque cambie el prefijo de ruta.
