# Resultados comprobados del cierre

Fecha local: **2 de diciembre de 2026**. Los logs UTC pueden corresponder al 3 de diciembre. Los resultados siguientes distinguen pruebas automatizadas, servicios reales con datos sintéticos y aceptación personal.

## Pruebas automatizadas

| Componente | Resultado | Evidencia local |
| --- | --- | --- |
| Express, suite unitaria completa actual | 486 aprobadas, 0 fallidas | `verificacion-local-2026-12-03T03-36-56-837Z/express.log` |
| React, Vitest completo actual | 64 aprobadas en 14 archivos | `verificacion-local-2026-12-03T03-36-56-861Z/frontend.log` |
| React Native, Jest | 63 aprobadas en 6 archivos; tipos aprobados | `cierre-password-8-mobile.log`, `cierre-mobile-typecheck-8.log` |
| FastAPI | 46 aprobadas en suite completa; después 3 runtime, de las cuales 2 nuevas: 48 casos únicos | `cierre-python-final.log`, `cierre-runtime-fallos.log` |
| Spring Boot | 11 aprobadas, 0 fallidas durante construcción Docker | `cierre-build-final-v2.log` |
| Sintaxis Express, ESLint sin warnings y Compose | Aprobados | `cierre-sintaxis-final.log`, `cierre-lint-password-8.log`, `cierre-compose-final.log` |

Logs bajo `D:\SUSTENTACION-GREENALERT\auditoria-final-local`; las carpetas `verificacion-local-*` están bajo `preparacion-sustentacion`. No se presenta como una única ejecución de todas las suites. No se volvieron a ejecutar suites SQL legacy ni proveedores ajenos al alcance.

Regresiones: mínimo de ocho caracteres y bloqueo de contraseñas comunes; MFA oculta antes de verificar credenciales; correo correcto precargado después del reset; `sendMail` asíncrono saneado; prohibición de AUTH sin STARTTLS; recuperación restringida a hashes locales; jobs interrumpidos; pool CPU roto; liberación después de timeout; logout pendiente por permisos FCM; Druid SUCCESS antes de visibilidad SQL.

## Integración real con datos sintéticos

- **HTTPS → Express → FastAPI → MongoDB:** entrenamiento 202, consulta de estado/modelo, 12 ajustes, dos procesos, inferencia de cuatro semanas, historial y agregación. Ciudadano rechazado; admin limitado rechazado para MySQL global. Logout de las sesiones propias comprobado. Evidencia: `integracion-ml.json`.
- **React en navegador real:** entrenamiento, métricas, 16 resultados, historial, recarga y recuperación del modelo, cierre de sesión observado después de corregir la espera FCM. Captura `ml-react-modelo.jpg`; es automatización visual, no aceptación humana del modelo ambiental.
- **MySQL temporal real:** carrera de consumo de reset con un ganador, expiración, revocación, extracción semanal sin fuga del holdout y rollback del trigger/outbox. Outbox real hacia Spring/Cassandra, ACK perdido, replay sin duplicado y dos reconciliaciones Druid con agregados iguales. `pipeline-sql.json`.
- **Cassandra/Druid existentes:** eventos marcados sintéticos en días 2000-01-08/09; misma identidad en reintentos, conflicto inmutable 409, reemplazo diario idempotente. Se conservan los eventos sintéticos de pruebas anteriores; no se eliminan registros. El conteo del día 8 incluye muestras anteriores. No es actualización en tiempo real ni una transacción distribuida.

MongoDB se comprobó además con `explain executionStats` de la agregación extraída del código productivo: IXSCAN sobre `scope_kind_time`, ocho documentos examinados y dos grupos en esa muestra. Tres consultas de solo lectura completaron en milisegundos; el JSON conserva cada duración. No se presenta como prueba de capacidad a gran escala ni se imprimen scope o URI privados. Evidencia: `mongo-pipeline-rendimiento.json`.

## SMTP y aceptación humana

Gmail 587 completó autenticación STARTTLS y aceptó el destinatario autorizado. **El usuario confirmó personalmente que recibió la recuperación, cambió la contraseña y pudo iniciar sesión.** No se accedió a su buzón ni se obtuvo su contraseña nueva. El contraste SQL/HTTP posterior verificó consumo del token, versión de autenticación incrementada, refresh anterior revocado, contraseña anterior rechazada y sesión nueva ciudadana. El 403 del access anterior también puede deberse a caducidad; no se usa por sí solo como prueba de revocación.

El primer envío se dirigió a una dirección sin «c» que el usuario había indicado. Tras su corrección, se autorizó el alias de la cuenta local de prueba, conservando la cuenta Google. La primera recuperación consumió correctamente el token pero el login resultó confuso; ahora se precarga el correo exacto. La aceptación final corresponde al mensaje nuevo y al recorrido confirmado después de las correcciones. No hay intervención SMTP pendiente para este caso.

Google y Microsoft: el usuario confirmó al iniciar esta fase que ambos permiten login real; la consulta actual conserva identidad Microsoft y superadministrador Google activo con MFA. No se repitió consentimiento ni se modificaron proveedores. Esto no acredita una matriz exhaustiva de cada navegador, tenant o vinculación.

## Rendimiento y límites

ML: tres repeticiones comparables, dos procesos y artefactos deterministas iguales. 416 registros: mediana 0,047157 s secuencial / 0,042521 s paralelo (**1,109x**). 52.000: 2,183784 / 3,199173 (**0,683x**, más lento). Preparación, transporte y coordinación tienen coste; no hay mejora universal. Detalles y recursos en `benchmark-ml.json`.

Express: 20 lecturas health/SELECT 1, máximo cuatro simultáneas, tres repeticiones: 97,806 / 90,446 ms (**1,081x**). Spring: replay del mismo lote de cuatro eventos, tres repeticiones: 48,931 / 23,752 ms (**2,060x**), sin eventos nuevos. Ambas son muestras pequeñas de E/S, no CPU paralela ni garantías de capacidad sostenida.

El historial MySQL solo tiene una semana observada elegible: no se entrenó un predictor ambiental validado con datos reales. El modelo de demostración es sintético y está rotulado. Persistencia, inferencia e integración sí se ejecutaron realmente.

## Estado operativo y pendientes

Los 14 servicios persistentes estaban `running/healthy` después de la aceptación y volvieron a ese estado después de recuperar Docker Desktop. Se reutilizaron sus volúmenes; la consulta posterior conserva superadmin Google/MFA, identidad Microsoft y cuenta local. No se modificó la entrega de Moodle. El usuario autorizó posteriormente publicar exclusivamente en `Akczul/Green-Alert-H`; esa excepción está registrada en `AGENTS.md`.

La comparación SHA-256 de siete fuentes críticas dentro de los contenedores Express/FastAPI coincidió con el código local. Al comparar `.env.integracion` con la copia privada anterior a SMTP, todos los campos ajenos a `EMAIL_*` permanecieron iguales; se registran únicamente nombres de campos cambiados, nunca sus valores. Evidencia: `despliegue-verificado.json`.

La compilación APK anterior y su manifiesto se registran en `evidencias/apk-procedencia.json`. La instalación y repetición del recorrido en un Android físico quedan pendientes: abrir la APK nueva, entrar como ciudadano y comprobar que no aparece TOTP; después probar un administrador con su factor existente. No se declara aceptación física nueva.

El intento `cierre-apk-password-8` se interrumpió tras unos 21 minutos: durante CMake, Docker y la distribución WSL dejaron de responder incluso a consultas de estado. Se detuvieron exclusivamente los procesos cliente de ese build y se intentó recuperación mediante reinicio normal de Docker Desktop. No se atribuye sin medición una causa de CPU o memoria. La APK anterior se preservó en `D:\SUSTENTACION-GREENALERT\apk-anterior-2026-12-02`; no corresponde a las fuentes nuevas y no se presenta como recompilada. Reintento de compilación e instalación física quedan pendientes.

La matriz mantiene parciales y no verificados sin concederles crédito. La nueva documentación y el mapa no certifican migración total a arquitectura hexagonal, cobertura de todos los roles/rutas, conformidad WCAG o predicción ambiental en campo.

## Continuación del 3 de diciembre de 2026

Se corrigió la invocación de Ninja: sus opciones globales deben preceder a `-t restat`. Una prueba real de compilador Clang/CMake Android y subherramientas verifica la regresión (`scripts/test-apk-ninja.mjs`). La compilación posterior terminó correctamente, con un solo trabajo nativo, dos CPU, cgroup de memoria y sin OOM. Las fuentes móviles posteriores requieren otra APK; no se confunden ambos artefactos. La aceptación física queda expresamente pendiente por ausencia del usuario y del teléfono.

Contraseñas nuevas: mínimo 15; mínimo 8 únicamente con MFA administrativo obligatorio y factor persistido, comprobados por el servidor. Registro siempre ciudadano y 15. El cambio y recuperación comprueban versión, rol y existencia de MFA en la misma escritura transaccional; invalidan tokens de recuperación pendientes y sesiones anteriores. El inicio de sesión conserva los hashes y contraseñas existentes. El corpus comprometido opcional permanece local, mediante hashes SHA-256, sin consultas de contraseñas a terceros.

Pruebas de esta fase en `D:\SUSTENTACION-GREENALERT\auditoria-final-local`: `cierre-h-password-backend-v2` 490/490; `cierre-h-password-sql` MySQL aislado aprobado; `cierre-h-password-web-completo` 65/65; `cierre-h-password-lint` aprobado; `cierre-h-mobile-final` 64/64; typecheck móvil aprobado. El validador OpenAPI comprueba sintaxis y correspondencia de 96 operaciones, incluyendo seis operaciones ML antes ausentes. Eso todavía no acredita exhaustividad de todos los esquemas.

Se extrajeron casos de uso efectivos para catálogo, notificaciones, atención institucional, gestión de reportes/evidencias, asignaciones automáticas, alertas institucionales/predictivas y chatbot. Los núcleos no importan Express, modelos SQL ni entorno; reciben puertos y conservan los controladores como puentes. La eliminación utiliza comparación de propietario/estado en la escritura; el chatbot limita memoria y no permite eludir su cuota rotando `sessionId`. `cierre-h-hexagonal-regresion-v2`: **513/513**. No cierra todavía G03: permanecen partes de identidad y lecturas/exportación heredadas. Los errores detectados durante la extracción quedaron corregidos y sus ejecuciones fallidas se conservan como antecedentes, no como evidencia aprobada.

Se extrajeron además perfil, cambios y recuperación de contraseña, preferencias y verificación de correo/OTP a `identidad/application/cuenta-personal.js`; DTO público y validadores pasan al dominio. `cierre-h-identidad-regresion-v2`: **519/519**. Se corrigió liberación de conexión ante fallo de `RELEASE_LOCK` y se prueba la saturación/liberación del proveedor de chatbot. OpenAPI Express: 96 operaciones con respuestas tipadas, seguridad explícita y validación estructural ampliada; **71 fixtures históricos**, sin regenerarlos, pasan mediante Ajv. FastAPI incorpora modelos estrictos para jobs, resumen, snapshot y health, preservando campos opcionales ausentes; **26 regresiones Python** aprobadas.

APK definitiva: `f613ba910d48f8043319b5842b7b7941568390acfeeb98e945f03eefa54b6574`, fuentes móviles `fccdac982deb5c5591e4959ef6d85471822390a7`. Compiló en 14 min 14 s; 2 CPU, 2048 MiB, un trabajo Ninja, salida 0 sin OOM. Se contrastaron 22 valores privados configurados contra el bundle extraído: cero coincidencias. [Publicación de evaluación](https://github.com/Akczul/Green-Alert-H/releases/tag/h-evaluacion-20261203-f613ba91), tres assets con digest/tamaño remoto verificados. Copia local en `D:\SUSTENTACION-GREENALERT\apk`; se conservan respaldos anteriores. Instalación, TalkBack y recorridos físicos pendientes por ausencia del usuario/teléfono. No es una APK de producción.
