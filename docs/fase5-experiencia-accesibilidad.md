# Fase 5 — experiencia, accesibilidad y móvil

Alcance: A18, U16, U17, U18, U20, U24, U25, DOC40 y DOC41. Corte de trabajo: 5 de diciembre de 2026, desde la publicación `8ebdd2e`. La [evidencia consolidada](evidencias/fase5-ux.json) identifica las ejecuciones, sus límites y el commit del código comprobado. Los porcentajes vigentes están en la [matriz](auditoria-final-local/05-matriz-cumplimiento-final.md).

## Recorridos y alcance por rol

| Perfil | Web comprobada con respuestas sintéticas | Móvil habilitado y comprobación automatizada |
| --- | --- | --- |
| Visitante | Inicio, acceso, registro, verificación de correo, recuperación y consulta pública | Configuración de servidor y acceso: suites existentes de React Native |
| Ciudadano | Dashboard, consulta/detalle, alta con categoría, descripción, ubicación manual y adjunto; perfil, configuración y salida | Consulta → detalle → volver, navegación a cuenta; creación y autenticación en las suites existentes |
| Moderador | Recorridos comunes y moderación: filtros, asignación y comentario obligatorio de cierre | Recorridos comunes de consulta, creación y cuenta; la moderación avanzada permanece en web |
| Entidad | Panel institucional, filtros, listado asignado, detalle y regreso | Listado presentado como asignado, detalle y cuenta; la gestión institucional avanzada permanece en web |
| Administrador de ámbito | Recorridos comunes, moderación, panel y listado administrativo; acceso MFA progresivo | Recorridos comunes; administración avanzada en web |
| Superadministrador | Lo anterior y confirmación administrativa sobre usuario sintético | Recorridos comunes; usuarios, roles, parámetros y auditoría se administran en web |

El navegador ejecuta React real y todas las respuestas `/api` son fixtures en memoria. Bloquea proveedores y recursos externos; no crea usuarios, reportes, correos ni modificaciones en las bases existentes. La sesión simulada sirve para comprobar presentación y navegación: no acredita permisos del servidor, OAuth, entrega de correo ni la aceptación personal de MFA. Esas integraciones conservan las evidencias de sus fases anteriores.

## Ajustes y estados

- Contraste: botones del dashboard y etiquetas de categoría de moderación conservan el diseño y mejoran la legibilidad. El indicador ambiental de AUREL tiene un rol compatible con su nombre accesible.
- Formularios: filtros institucionales y de moderación tienen nombre accesible. Cada dígito de verificación de correo tiene etiqueta y relación con su error; la cuadrícula se adapta a 320 px. Los controles para mostrar contraseñas participan en Tab y exponen su estado.
- Diálogos: asignación, cierre de estado, evidencia ampliada, detalle institucional y chat usan el ciclo de foco compartido. Tab queda contenido, Escape cierra cuando no existe una operación bloqueante y el foco vuelve al disparador. Se conservan las confirmaciones administrativas y de eliminación de reportes.
- Navegación: títulos de tarjetas como enlaces reales en cuadrícula y lista, salto al contenido, menús con estado expandido y cierre con Escape, retorno del foco y cierre de sesión. La bienvenida del asistente permite pulsar el contenido que queda debajo; sus dos botones siguen siendo interactivos.
- Estados: carga, vacío, error y confirmación disponen de `status`, `alert` o regiones vivas según corresponda. Los avisos globales ya utilizan `role="log"`. El retiro administrativo explica que se conserva el historial.
- Objetivos táctiles: con puntero grueso, botones y enlaces de navegación tienen al menos 44 × 44 px; los controles de formulario compatibles tienen altura mínima de 44 px y los botones nativos mantienen 48 px. Se comprueban 320, 390 y 1365 px, ausencia de desbordamiento horizontal y reglas axe aplicables.

## Reproducción acotada

Requisitos ya utilizados: Node, dependencias de cada aplicación, Chrome/Chromium, Playwright y axe-core. Playwright y axe son herramientas de prueba; no se incorporan al bundle ni requieren cuentas externas. En este equipo se utilizaron Playwright del runtime de Codex y axe-core 4.14.1 instalado en `.local/ux-tools`. En otro equipo deben instalarse como herramientas locales y ajustarse las rutas; no usar directorios privados de otra persona.

```powershell
npm.cmd --prefix apps/frontend test -- --run
npm.cmd --prefix apps/frontend run lint
npm.cmd --prefix apps/mobile test
npm.cmd --prefix apps/mobile run typecheck
node apps/mobile/node_modules/jest/bin/jest.js --config scripts/mobile-ux.jest.cjs --runInBand

# ARTIFACT_NODE_MODULES: directorio node_modules que contiene playwright.
# ARTIFACT_BROWSER: ejecutable Chrome/Chromium; opcional si está en la ruta predeterminada.
# GREENALERT_AXE_PATH: ruta absoluta de axe.min.js.
$env:GREENALERT_BROWSER_BASE='https://localhost:8443'
$env:GREENALERT_BROWSER_OUTPUT='D:\SUSTENTACION-GREENALERT\auditoria-final-local\fase5-desplegado'
node scripts/verify-a11y.cjs

# Regresión acotada de tarjetas: vistas grid/lista, Enter y regreso, cinco roles y visitante.
$env:GREENALERT_REPORT_KEYBOARD_ONLY='true'
node scripts/verify-a11y.cjs
Remove-Item Env:GREENALERT_REPORT_KEYBOARD_ONLY
```

La entrada `verify-a11y.cjs` ejecuta por defecto el nuevo recorrido sin persistencia. El runner histórico que escribe objetos sintéticos solo se habilita expresamente con `GREENALERT_ALLOW_SYNTHETIC_PERSISTENCE=true`; no se utilizó en esta fase. Las capturas completas y logs permanecen en el directorio de sustentación; se publican resultados saneados y una selección sintética. Los hallazgos de versiones intermedias se conservan como diagnóstico y no se contabilizan como pruebas finales aprobadas.

Resultado final: **71 pruebas React, 64 móviles existentes y ocho adicionales aprobadas**, tipos y lint aprobados. Navegador: **86 estados completos más 24 comprobaciones incrementales de tarjetas**, sin infracciones axe, errores de JavaScript ni desbordamiento horizontal en el alcance comprobado. Se reconstruyó únicamente el frontend y los 14 servicios persistentes conservaron salud correcta.

Capturas sintéticas: [acceso a 320 px](evidencias/fase5-ui/publico-acceso-320.png), [verificación a 320 px](evidencias/fase5-ui/publico-verificacion-320.png), [diálogo de asignación](evidencias/fase5-ui/moderador-dialogo-asignacion.png), [panel institucional](evidencias/fase5-ui/entidad-adaptable-320.png), [chat adaptable](evidencias/fase5-ui/ciudadano-chat-320.png) y [confirmación administrativa](evidencias/fase5-ui/superadmin-dialogo-usuario.png).

## APK y aceptación personal pendiente

Se conserva la [APK arm64 de evaluación](https://github.com/Akczul/Green-Alert-H/releases/tag/h-evaluacion-20261203-f613ba91), hash `f613ba910d48f8043319b5842b7b7941568390acfeeb98e945f03eefa54b6574`. Sus fuentes de producción y árbol móvil no cambiaron; las nuevas pruebas están fuera de `apps/mobile`. No se recompiló. La [instalación vigente](instalacion-greenalert-h.md#apk-android-de-evaluación-vigente) explica firma debug, servidor de ejemplo y configuración de laboratorio.

Sin teléfono físico disponible, A18 conserva cumplimiento parcial. Falta exclusivamente aceptación humana de la versión vigente:

1. Instalar la APK verificada en Android arm64 y configurar el servidor accesible desde ese teléfono. Acceder con una cuenta de prueba autorizada; no compartir credenciales administrativas.
2. Recorrer lista → detalle → volver, crear un reporte de prueba con permiso de ubicación y cámara/galería, consultar propios, cuenta y cerrar sesión. Repetir el alcance habilitado para cada rol de la tabla, usando las funciones avanzadas en web.
3. En Android, activar **Ajustes → Accesibilidad → TalkBack**. Verificar nombres, orden de lectura, acciones, anuncios de carga/error, retorno y controles; repetir con texto ampliado y orientación horizontal. Registrar dispositivo, versión Android, fecha y resultados, sin contraseñas ni códigos.

Las 64 pruebas móviles existentes, los ocho casos adicionales con componentes nativos y los cálculos de contraste son evidencia automatizada; no sustituyen TalkBack, tacto, cámara/GPS físicos ni una evaluación humana exhaustiva. Cero infracciones de axe en los estados comprobados tampoco certifica conformidad integral WCAG 2.2 AA.

## Referencias para sustentación

El [mapa de fase 5](evidencias/fase5-mapa-lineas.json) conserva archivo, función, líneas, fragmento, prueba y commit del código. Mostrar `useDialogFocus`, abrir asignación o chat, recorrer con Tab y cerrar con Escape; después mostrar las etiquetas del OTP a 320 px y las pruebas de lista/detalle/regreso en React Native. Los resultados y pendientes se presentan por separado.
