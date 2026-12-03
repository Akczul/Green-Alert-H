# GreenAlert H

Plataforma ciudadana para registrar y consultar problemáticas ambientales. Integra React, Express/MySQL/Redis, FastAPI/MongoDB, Spring Boot/Cassandra/Apache Druid y React Native Android. Son tres backends; FastAPI conserva el cálculo y machine learning como servicio monolítico.

## Empezar

- [Instalación, recuperación del entorno y cambio de carpeta](docs/instalacion-greenalert-h.md).
- [Configuración privada de proveedores](docs/credenciales-servicios.md): usar ejemplos y archivos locales ignorados; ningún secreto debe ir al frontend.
- [Integración y orden de arranque](docs/integracion-final.md).
- [Cierre SMTP, ML y pipelines](docs/cierre-smtp-ml/README.md).
- [Pruebas y límites comprobados](docs/cierre-smtp-ml/04-verificacion.md).
- [Mapa de 26 funciones, archivos, líneas y demostraciones](docs/cierre-smtp-ml/05-mapa-tecnico.md).
- [Matriz original de 227 criterios](docs/auditoria-final-local/05-matriz-cumplimiento-final.md).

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

Suites afectadas aprobadas: 486 Express, 64 React, 63 móvil, 48 casos Python únicos y 11 Java. Consultar condiciones y logs en el cierre; son ejecuciones separadas. La compilación APK nueva se interrumpió durante un bloqueo de Docker/WSL y sigue pendiente; la APK anterior se conserva localmente. No se declara aceptación física nueva.

La matriz registra 191/226 aplicables completos (84,51 %) y 188/223 obligatorios (84,30 %), con parciales/no verificados sin crédito. No equivale a una calificación docente.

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
