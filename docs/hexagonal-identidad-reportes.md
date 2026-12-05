# Cierre hexagonal de identidad y reportes

Corte local de código: `3f08d028f79a31f60c70b7c94ec38f545ed7f7f2`. Código publicado equivalente: `7345bd77a47d8d0365d173e80072bad902ce03f4` en `Akczul/Green-Alert-H`. Fecha local: 4 de diciembre de 2026.

G03 y A01–A04 se acreditan para el backend Express: **17 módulos de negocio**, dominio común, **9 controladores** de compatibilidad y **9 routers**. Los controladores conservan todas sus exportaciones (29 en identidad y 22 en reportes) y contienen solo reexportaciones a composición.

Los casos reciben DTO y puertos mediante fábricas; no importan Express, modelos, SDK ni entorno. Los adaptadores traducen HTTP o implementan persistencia/proveedores. `src/bootstrap` ensambla las dependencias. Los modelos SQL y ocho servicios técnicos heredados permanecen como infraestructura; las reglas textuales, clasificación y puntuación de evidencias pasaron al dominio/aplicación. Los formatos, plantillas, algoritmos y proveedores existentes se conservan.

## Referencias del código

Rutas relativas a la raíz del checkout; los rangos corresponden exclusivamente al commit anterior.

| Responsabilidad | Archivo | Fábrica | Líneas |
| --- | --- | --- | --- |
| Acceso local | `apps/backend/src/modules/identidad/application/acceso-local.js` | `createAccesoLocal` | 3–35 |
| Sesión y MFA | `apps/backend/src/modules/identidad/application/autenticar-sesion.js` | `createAutenticacionSesion` | 7–67 |
| Mensajes de cuenta | `apps/backend/src/modules/identidad/application/mensajes-cuenta.js` | `createMensajesCuenta` | 4–41 |
| Cambio de avatar | `apps/backend/src/modules/identidad/application/gestionar-avatar.js` | `createGestionAvatar` | 3–15 |
| Perfil y contraseña | `apps/backend/src/modules/identidad/application/cuenta-personal.js` | `createCuentaPersonal` | 6–301 |
| Acceso a proveedores existente | `apps/backend/src/modules/identidad-federada/application/acceso-proveedor.js` | `createAccesoProveedor` | 4–57 |
| Puertos de persistencia | `apps/backend/src/modules/identidad/adapters/outbound/auth-persistencia.js` | `createAuthPersistencia` | 2–16 |
| Adaptador HTTP de identidad | `apps/backend/src/modules/identidad/adapters/inbound/http-auth.js` | `createAuthHttp` | 6–99 |
| Estadísticas y exportación | `apps/backend/src/modules/reportes-analitica/application/consultas.js` | `createAnaliticaReportes` | 3–89 |
| Clasificación de imagen existente | `apps/backend/src/modules/reportes-analitica/application/clasificar-imagen.js` | `createClasificarImagen` | 2–114 |
| Formato XLSX | `apps/backend/src/modules/reportes-analitica/adapters/outbound/xlsx-reportes.js` | `createXlsxReportes` | 3–102 |
| HTTP de exportación | `apps/backend/src/modules/reportes-analitica/adapters/inbound/http-export.js` | `createExportReportesHttp` | 2–14 |
| Puntuación de evidencias | `apps/backend/src/modules/reportes-gestion/application/evaluar-evidencias.js` | `createEvaluarEvidencias` | 2–41 |
| Consultas y mantenimiento | `apps/backend/src/modules/integracion/application/consultas-http.js` | `createConsultasIntegracion` | 6–21 |
| Salud de servicio | `apps/backend/src/modules/operacion/application/consultar-salud.js` | `createConsultarSalud` | 2–7 |

Composición de identidad: `apps/backend/src/bootstrap/auth.js`. Exportación/estadísticas: `apps/backend/src/bootstrap/analitica-reportes.js`. Las implementaciones de SQL, colas, JWT, MFA, correo, imágenes y almacenamiento se inyectan desde estos puntos, conservando una sola instancia compartida donde corresponde.

## Pruebas y límites

- **706/706** backend; **222** son guardas arquitectónicas incluidas en ese total. El inventario abarca los 67 archivos de dominio/aplicación, todos los controladores/routers y las fachadas heredadas. Detecta dependencias invertidas, globales de infraestructura, objetos HTTP en núcleos y lógica nueva fuera de módulos; incluye casos negativos que deben fallar.
- MySQL temporal: **33** contratos de lectura; **38** de creación (37 equivalentes y un rechazo de seguridad ya documentado); **27** comprobaciones de permisos, sesiones, carreras y revocación. No se regeneraron fixtures. El runner de seguridad incorporó la migración 023 que faltaba en su esquema temporal.
- OpenAPI: 96 operaciones y **71** fixtures históricos contra sus esquemas; no cambian las rutas.
- Despliegue: solo backend reconstruido, 11 fuentes comparadas por SHA-256; login demo HTTPS con MFA administrativa, ciudadano, políticas, permisos y logout aprobados. **14 servicios saludables**. No hubo cambios de fuentes móviles ni recompilación APK.

Evidencia resumida: [arquitectura-hexagonal.json](cierre-smtp-ml/evidencias/arquitectura-hexagonal.json). Logs completos locales: `D:/SUSTENTACION-GREENALERT/auditoria-final-local/hexagonal-*`. Las pruebas de identidad usan dobles o cuentas demo autorizadas: no sustituyen una aceptación humana nueva de Google/Microsoft. Estas guardas no son una prueba formal de todas las rutas de ejecución.
