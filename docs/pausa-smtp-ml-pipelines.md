# Punto de pausa: SMTP, aprendizaje automático y pipelines

**Documento histórico.** La intervención se reanudó el 2 de diciembre. Consultar el [cierre actualizado](cierre-smtp-ml/README.md) y sus resultados; los pendientes descritos debajo corresponden al momento de la pausa.

Pausa solicitada por el usuario el **1 de diciembre de 2026**, para continuar el 2 de diciembre. **Trabajo en curso: no es un cierre ni una aceptación completa.** Base inicial: `6d59eb9da73d4fea15f68d4bb64a7e211161a50c`, posterior a `652647a`. El commit de pausa se consigna en el TXT externo generado después del commit.

## Restricciones que siguen vigentes

Trabajar en `D:\Green Alerts`, sin worktrees, copias completas ni contacto con GitHub. Git solo local. Preservar `D:\ENTREGA-GREENALERT`, bases y volúmenes operativos, cuentas, Google/Microsoft, Firebase, Cloudinary y MFA. Artefactos nuevos en `D:\SUSTENTACION-GREENALERT\preparacion-sustentacion`. No revelar `.env`, contraseñas, semillas MFA ni tokens. No ejecutar los scripts antiguos de entrega.

## Cambios preparados y desplegados parcialmente

- **FastAPI monolítico:** nueva regresión `StandardScaler + Ridge`, versión `weekly-count-ridge-temporal-v2`. Cuatro alphas y tres ventanas temporales expansivas: 12 ajustes de selección, evaluación externa y reajuste final. El holdout no selecciona alpha. Persistencia de coeficientes en JSON; inferencia de modelos OLS anteriores conservada.
- **Paralelismo dentro del algoritmo:** `training.fit_candidate_block` distribuye los ajustes CV entre procesos del pool existente. `train_parallel` coordina preparación, selección y evaluación. Sin pools anidados; BLAS limitado a un hilo. Referencia `train_sequential` equivalente. `ComputeRuntime.execute_many` conserva capacidad hasta que todos los hijos terminan, incluso ante timeout. Workers configurables de 1 a 4; Compose usa dos por defecto y cuota de dos CPU configurable. Revisar compatibilidad workers/cuota si se cambia la configuración.
- **Trabajos y MongoDB:** `TrainingJobs` acepta un entrenamiento activo, devuelve HTTP 202, guarda estados/entrada agregada y marca interrupciones al reiniciar. Historial por ámbito y agregación `$match → $sort → $limit → $group → $project → $sort`, separando sintético/MySQL y versiones.
- **Express:** autorización, extracción semanal MySQL, mínimo 20 semanas, selección de zonas anterior al holdout. MySQL global solo para superadministrador; demostración sintética para admin/moderador. El navegador no suministra roles ni snapshots. Inferencia utiliza el snapshot guardado del mismo ámbito.
- **React:** panel de entrenamiento, estados, métricas recibidas, historial e inferencia dentro de Análisis ambiental. Datos sintéticos expresamente identificados; sin porcentajes de precisión inventados. Falta aceptación visual y funcional HTTPS del recorrido completo.
- **Recuperación:** STARTTLS obligatorio y verificación TLS para SMTP 587, remitente GreenAlert, timeouts y logs sanitizados. Cola volátil acotada para evitar respuesta dependiente de existencia de usuario/SMTP. Recuperación limitada a cuentas con contraseña local. Token aleatorio de 32 bytes, hash SHA-256, 30 minutos. Nuevo consumo CAS SQL y revocación de refresh sessions en una transacción, incremento auth_version. Enlaces nuevos usan fragmento `#token=`; React lo retira de la barra y conserva compatibilidad con enlaces previos de query.

No se cambiaron credenciales de proveedores, cuentas ni factores MFA. No se aplicaron migraciones sobre la base operativa. Se reconstruyeron y recrearon únicamente analytics, backend-prod y frontend. La imagen de comprobación Maven es temporal de desarrollo, no otro backend operativo.

## Evidencias ya obtenidas

Los logs y JSON de ejecución están en `D:\SUSTENTACION-GREENALERT\auditoria-final-local`.

| Evidencia | Resultado y alcance real |
| --- | --- |
| `cierre-analytics-unit-v2` | 20 pruebas aprobadas: modelo, datos inválidos, causalidad temporal, reproducibilidad, equivalencia en dos procesos, capacidad CPU y contrato de riesgo. |
| `cierre-analytics-http` | 24 aprobadas contra FastAPI/MongoDB reales: entrenamiento, inferencia, jobs, scopes, idempotencia, agregación, índices, límites y timeout. |
| `cierre-sql-v2` | MySQL temporal real: un ganador CAS concurrente, token vencido, revocación, extracción semanal y rollback transaccional outbox. Publicador simulado: no acredita Cassandra/Druid. |
| `cierre-backend-unit` | Subconjunto SMTP/recuperación/integración/plantillas aprobado. |
| `cierre-frontend-tests` | 57 pruebas DOM aprobadas; no equivalen a aceptación visual en navegador. |
| `cierre-frontend-lint-v2` | Sin errores ni warnings de ESLint. Primera ejecución detectó el global AbortController; se corrigió. |
| `cierre-mobile-tests` | 62 pruebas aprobadas; no hubo nueva aceptación física Android. |
| `cierre-java-tests` | 10 aprobadas, Maven offline en imagen de build, sin nuevo despliegue Spring. |
| `cierre-ml-benchmark-v2` | Benchmark completado, tres repeticiones alternando orden, artefactos exactamente iguales y solapamiento medido entre procesos. |

Benchmark en contenedor separado sin red, Linux/Python 3.12.16, dos CPU de cuota, 1536 MiB, dos workers, BLAS 1. Pool precalentado; arranque separado **2,372 s**.

| Registros sintéticos | Semanas / zonas | Mediana secuencial | Mediana paralela | Aceleración |
| --- | --- | --- | --- | --- |
| 416 | 104 / 4 | 0,047157 s | 0,042521 s | 1,109x |
| 52.000 | 520 / 100 | 2,183784 s | 3,199173 s | 0,683x |

El conjunto grande fue más lento: preparación, copias y coordinación superaron el ahorro de los ajustes. Hay variabilidad relevante en los tiempos pequeños; no prometer aceleración general. Las métricas sintéticas no validan predicción ambiental real. Conservar todas las repeticiones, CPU/RSS y hashes del log; no repetir el benchmark sin cambios que lo justifiquen. Un intento previo no comenzó por usar el ID de la imagen antigua; no es una medición.

## Fallos y pendientes precisos

1. **SMTP bloqueado por credenciales:** `smtp.txt` no existía al pausar ni en `D:\GreenAlert-Credenciales` ni en `D:\Credenciales Green Alert`. `.env.integracion` conserva correo de laboratorio: no hay autenticación SMTP, envío, recepción ni recuperación por Gmail acreditados. El usuario autorizó un destinatario en el chat; referencia privada en `.local/cierre-smtp-ml/pendientes-privados.json`. No eligió expresamente la cuenta local que debe recuperar. No crear otra cuenta ni cambiar correos/contraseñas existentes sin resolver ese punto. Variables existentes: EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_FROM, EMAIL_TRANSPORT; FRONTEND_URL debe seguir siendo HTTPS local.
2. **Regresión backend:** ejecución completa `cierre-backend-regresion` terminó con un fallo por inventario de seis rutas ML nuevas ausentes en `frontend-api-contract.test.js`. El inventario ya se actualizó, pero **esa corrección no se volvió a ejecutar antes de la pausa**. Revisar el resumen completo del log y ejecutar primero ese test. Las pruebas nuevas de ML backend se ejecutaron en la regresión completa; no confundir el subconjunto inicial con toda la suite.
3. **Druid:** `cierre-pipeline-real` falló en la consulta inicial de indicadores, HTTP 503; Spring registró SocketTimeoutException hacia Druid. `cierre-pipeline-real-v2` avanzó hasta después de persistir/repetir el lote y efectuar la primera reconciliación, pero falló consultando indicadores con HTTP 503. **No declarar aprobado ese recorrido.** Revisar el stack de ambos logs para la etapa exacta; no repetir ciegamente ni eliminar datos. Broker `/status/health` y `SELECT 1`, y readiness Spring devolvieron 200, pero eso no prueba la consulta del datasource.
4. **Outbox de extremo a extremo:** se añadió `scripts/validate-closure-sql.mjs --events-real`, con MySQL propio temporal y proceso CLI en el backend existente para publicar el evento real. `cierre-sql-eventos-real` falló en el puente hacia el servicio; stderr se suprime por privacidad. Falta diagnóstico sanitizado del paso/HTTP. Coincidió con recreación de backend-prod: no se ha determinado la causa. No desplegar mientras una prueba con docker exec sigue activa.
5. Los tests de eventos reales agregan únicamente hechos **sintéticos** e inmutables en fechas históricas: `2000-01-08`, categoría `cierre_sintetico`, lote de cuatro eventos; y `2000-01-09`, categoría `demo_cierre`, evento procedente del outbox temporal. Puede haber hechos ya persistidos aunque el test fallase después; no borrarlos ni dar por supuesto cero al reintentar. Reconciliar es explícito, no tiempo real. Mantener mismos IDs al recuperar un intento cuando sea posible.
6. Falta comprobar React/Express/FastAPI a través de `https://localhost:8443`: cuenta demo admin ya existente + su MFA, entrenamiento sintético, consulta de estado/modelo, inferencia, historial, ciudadano rechazado y ámbito MySQL restringido. No usar el factor del superadministrador para simular aceptación personal. La guía privada existente sigue en `.local/cuentas-sustentacion/ABRIR-CREDENCIALES-Y-MFA.html`; no regenerar factores.
7. Falta inventario de métodos únicos de concurrencia/paralelismo con rutas y líneas; pipeline local consolidado; mapa técnico y contexto para guion; actualización con evidencias de la matriz de 227 criterios. **No se modificó todavía la matriz ni se concedió cumplimiento nuevo.** La matriz previa permanece en 186/226 general (82,30 %) y 183/223 obligatorio (82,06 %), con 32 parciales, 8 no verificados y 1 no aplica.
8. No hay aceptación SMTP real. No hay nueva aceptación móvil física. Google y Microsoft funcionan según la confirmación del usuario; no se repitió su recorrido ni se modificaron sus integraciones.

## Cómo retomar, sin reiniciar una auditoría

1. Leer este archivo y el TXT externo. Consultar HEAD local y cambios; no Git remoto. Verificar solamente servicios y pruebas pendientes relevantes.
2. Revisar el fallo Druid con la consulta real del datasource, estado/segmentos y diagnóstico sanitizado. Conservar las dos familias de hechos sintéticos ya escritas. Solucionar el defecto o documentar bloqueo externo con precisión. Retomar outbox real y reconciliación secuencialmente, sin builds concurrentes.
3. Ejecutar el contrato frontend/backend corregido; pruebas adicionales justificadas por correcciones. Terminar aceptación HTTPS del panel ML con cuentas demo y MFA existentes; probar controles de autorización. Revisar límites de jobs, recuperación de fallos y recursos. Mantener modelos anteriores compatibles.
4. Si aparece smtp.txt, leerlo sin imprimir valores, respaldar .env privado e incorporar solo EMAIL_* pertinentes: smtp.gmail.com, 587, smtp y STARTTLS ya requerido por código. No modificar Google/Firebase/Cloudinary. Reconstruir solo backend si cambia código; recrearlo para aplicar entorno. Autenticación SMTP, aceptación de envío, recepción manual y recuperación completa son cuatro evidencias diferentes.
5. Generar inventario y mapa de funciones con número de métodos sin contar callbacks como métodos ni confundir async con CPU paralela. Documentar riesgos y límites observados. Actualizar matriz solo en criterios acreditados; producir TXT consolidado para el guion.
6. Commit local final solo después de comprobar las correcciones. Mapas con líneas y snippets deben referenciar ese commit. Conservar el commit de pausa como trabajo en curso.

Proyecto Compose operativo: `ga-android-20261125223033`. Comando base: `docker compose -p ga-android-20261125223033 --env-file .env.integracion -f compose.datos.yml -f compose.apps.yml`. No ejecutar down sobre el stack ni borrar volúmenes. Al pausar se observaron los **14 servicios persistentes healthy**; eso no sustituye las comprobaciones funcionales pendientes de Druid.
