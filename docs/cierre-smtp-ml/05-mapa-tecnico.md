# Mapa técnico para sustentación

Commit local de código: `a4e1713019a9befe6de4c8be792dde341a3b8a9c`. Rutas exactas bajo `D:\Green Alerts`. Fragmentos extraídos de ese commit; se limita su longitud, no el rango completo de la función.

## Inventario de métodos

Las categorías se solapan; no se suman. Cuenta AST de funciones nombradas, con operaciones del cuerpo propio; excluye atribuir callbacks/lambdas al padre. async/await acredita sintaxis, no una medición individual de paralelismo.

| Backend | Funciones únicas con mecanismo | Categorías |
| --- | --- | --- |
| Express | 307 | async_await: 307; bloqueo_mysql_y_lote_acotado: 1; crypto_libuv: 2; promesas_independientes: 9; transaccion_sql: 7 |
| FastAPI | 40 | async_await: 35; bloqueo_jobs: 1; calculo_ml_distribuido: 1; concurrencia_async: 5; envio_a_procesos: 2; grupo_cpu_coordinado: 2; pool_procesos_configuracion: 1; proteccion_capacidad: 5 |
| Spring Boot | 6 | atomicos: 1; cas_cassandra_lwt: 1; coordinacion_futuros: 1; envio_pool_hilos: 1; exclusion_mutua: 2; hilos_driver_configuracion: 1; pool_hilos_configuracion: 1 |

En ML, el núcleo distribuido es `fit_candidate_block` (un método); `train_parallel` coordina y `ComputeRuntime.execute/execute_many` envían cálculos al pool. Hay 12 ajustes por ejecución de selección; no son 12 métodos diferentes. `__init__` configura el pool.

## Visualización React

**Respuesta oral:** Entrenamos, consultamos métricas y estimamos semanas desde la aplicación.

**Explicación técnica:** API Express con cookies/CSRF; polling de estado, historial y resultados recibidos. La UI identifica el origen sintético y no inventa precisión.

Archivo: `D:/Green Alerts/apps/frontend/src/components/dashboard/MachineLearningPanel.jsx`. Función/clase: `MachineLearningPanel`. Líneas **11–113**. Fragmento desde línea 57:

```javascript
  async function train() {
    setBusy(true); setError(''); setModel(null); setForecast(null);
    try { setJob((await entrenarModeloAmbiental(source)).data.data); await refresh(); }
    catch (e) { setError(e.response?.data?.message || 'No se pudo iniciar el entrenamiento.'); }
    finally { setBusy(false); }
  }
  async function predict() {
    setBusy(true); setError('');
    try { setForecast((await predecirReportesAmbientales(model.run_id, horizon)).data.data.results); }
    catch (e) { setError(e.response?.data?.message || 'No se pudo generar la estimación.'); }
    finally { setBusy(false); }
  }
```

**Prueba:** `apps/frontend/src/components/dashboard/MachineLearningPanel.test.jsx; ml-react-navegador.json`.

**Demostración:** Entrenar, estimar cuatro semanas, recargar y recuperar el modelo del historial.

## Enlace privado de recuperación

**Respuesta oral:** El enlace conserva el token en memoria y lo retira de la barra del navegador.

**Explicación técnica:** Acepta fragmento #token= para que no viaje en la petición GET ni en los logs HTTP. Mantiene enlaces previos y envía el token solo en el POST de cambio.

Archivo: `D:/Green Alerts/apps/frontend/src/pages/ResetPassword.jsx`. Función/clase: `ResetPassword`. Líneas **45–206**. Fragmento desde línea 47:

```javascript
  const navigate       = useNavigate();
  const { showToast }  = useToast();
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') ?? new URLSearchParams(location.search).get('token') ?? '');
  const passwordPolicy=usePasswordPolicy({resetToken:token,enabled:!!token});
  useEffect(() => {
    if (location.hash || location.search) navigate('/reset-password', { replace: true });
  }, [location.hash, location.search, navigate]);

  const [newPassword,     setNewPassword]     = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors,          setErrors]          = useState({});
  const [loading,         setLoading]         = useState(false);
```

**Prueba:** `apps/frontend/src/pages/ResetPassword.test.jsx`.

**Demostración:** Abrir el correo en este PC y realizar personalmente el cambio; no compartir el enlace.

## SMTP seguro

**Respuesta oral:** Exigimos STARTTLS y certificado válido antes de autenticar.

**Explicación técnica:** Nodemailer usa smtp.gmail.com:587, requireTLS, TLS >=1.2, SNI y timeouts. No se fijan IP de Gmail.

Archivo: `D:/Green Alerts/apps/backend/src/services/email.service.js`. Función/clase: `smtpOptions`. Líneas **5–10**. Fragmento desde línea 5:

```javascript
export const smtpOptions = ({ host, port, user, pass }) => ({
  host, port, secure: port === 465, requireTLS: port !== 465,
  auth: { user, pass }, tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true, servername: host },
  connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true,
});
```

**Prueba:** `apps/backend/tests/unit/smtp-reset-security.test.js`.

**Demostración:** Ejecutar verificar-smtp.mjs con destinatario privado autorizado.

## Solicitud de recuperación

**Respuesta oral:** La respuesta no revela si existe el correo ni espera al servidor SMTP.

**Explicación técnica:** Una cola volátil acotada procesa solo cuentas locales; token aleatorio, hash SHA-256 y 30 minutos. No es una cola durable.

Archivo: `D:/Green Alerts/apps/backend/src/modules/identidad/application/mensajes-cuenta.js`. Función/clase: `createMensajesCuenta.recuperar`. Líneas **27–39**. Fragmento desde línea 28:

```javascript
      const normalized=typeof email==='string'?email.trim().toLowerCase():'';
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))throw new FalloCaso('validation','Correo electronico invalido.');
      const accepted=cola.enqueue(async()=>{
        const user=await usuarios.porCorreo(normalized);
        if(!user?.activo||!/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(user.password_hash??''))return;
        const {rawToken,tokenHash}=tokens.reset();
        await usuarios.guardarReset(user.id_usuario,tokenHash,new Date(clock.now()+RESET_MINUTES*60000));
        await correo.recuperacion(user,rawToken,RESET_MINUTES);
      });
      if(!accepted)logger.saturacion();
      return {data:null,message:'Si el correo existe, recibiras un enlace de recuperacion.'};
    },
```

**Prueba:** `apps/backend/tests/unit/smtp-reset-security.test.js`.

**Demostración:** Solicitar desde Olvidé mi contraseña; no mostrar el enlace privado.

## Consumo de token y sesiones

**Respuesta oral:** Un token permite un único cambio de contraseña y cierra las sesiones.

**Explicación técnica:** CAS SQL, caducidad y cuenta activa en WHERE; cambio, incremento auth_version y revocación de refresh tokens en la misma transacción.

Archivo: `D:/Green Alerts/apps/backend/src/modules/identidad/adapters/outbound/password-reset-store.js`. Función/clase: `createPasswordResetStore.consume`. Líneas **21–39**. Fragmento desde línea 23:

```javascript
      try {
        await connection.beginTransaction();
        const [result] = await connection.execute(`UPDATE usuarios SET password_hash = ?,
          token_reset = NULL, token_reset_exp = NULL, auth_version = auth_version + 1, updated_at = NOW()
          WHERE id_usuario = ? AND token_reset = ? AND token_reset_exp > NOW()
          AND activo = 1 AND deleted_at IS NULL
          AND (? = 0 OR (auth_version = ? AND rol = ?))
          AND (? = 0 OR (rol = 'admin' AND EXISTS (SELECT 1 FROM admin_mfa WHERE id_usuario = ?)))`,
          [passwordHash, id, expectedHash, policyGuard ? 1 : 0, policyGuard?.authVersion ?? 0,
            policyGuard?.role ?? '', policyGuard?.mfaGuaranteed ? 1 : 0, id]);
        if (!result.affectedRows) { await connection.rollback(); return false; }
        await connection.execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id_usuario = ? AND revoked_at IS NULL', [id]);
```

**Prueba:** `scripts/validate-closure-sql.mjs`.

**Demostración:** Dos solicitudes concurrentes en MySQL temporal: exactamente una gana.

## Extracción semanal

**Respuesta oral:** Contamos reportes validados por semana y cuadrícula.

**Explicación técnica:** MySQL, semanas completas UTC, ceros explícitos y selección de zonas usando solo el tramo anterior al holdout. Exige 20 semanas; los ceros representan ausencia de registros.

Archivo: `D:/Green Alerts/apps/backend/src/modules/integracion/adapters/outbound/mysql-snapshots.js`. Función/clase: `createSnapshots.weekly`. Líneas **3–31**. Fragmento desde línea 11:

```javascript
        FROM reportes WHERE deleted_at IS NULL AND estado IN ('en_proceso','resuelto')
        AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180
        AND created_at >= ? AND created_at < ? GROUP BY week, zone_id ORDER BY week, zone_id LIMIT 20001`,
        [start, end].map(value => value.toISOString().slice(0, 19).replace('T', ' ')));
      if (rows.length > 20000) throw Object.assign(new Error('Demasiadas zonas; acote el conjunto antes de entrenar.'), { statusCode: 413 });
      const first = rows[0] && new Date(`${rows[0].week}T00:00:00Z`);
      const weeks = first ? Math.round((end - first) / (7 * 86400000)) : 0;
      if (weeks < 20) throw Object.assign(new Error('MySQL no contiene al menos 20 semanas de historial. Use la demostración sintética, identificada como tal.'), { statusCode: 422 });
      const split = weeks - Math.max(4, Math.ceil((weeks - 4) * .2));
      const cutoff = new Date(first.getTime() + split * 7 * 86400000).toISOString().slice(0, 10);
      // Selección de zonas exclusivamente en el pasado del holdout; sin mirar objetivos futuros.
      const totals = new Map();
```

**Prueba:** `scripts/validate-closure-sql.mjs`.

**Demostración:** Comparar el historial disponible con el mínimo; no rellenar años ficticios.

## Autorización del entrenamiento

**Respuesta oral:** Express decide quién puede entrenar y qué datos puede utilizar.

**Explicación técnica:** Ciudadano prohibido; MySQL global solo superadmin; demostración sintética explícita para admin/moderador. El ámbito proviene de la sesión, nunca del navegador.

Archivo: `D:/Green Alerts/apps/backend/src/modules/integracion/application/machine-learning.js`. Función/clase: `createMachineLearning.train`. Líneas **16–27**. Fragmento desde línea 20:

```javascript
      if (input.source === 'synthetic') return analytics.request('/internal/v1/demo-training-jobs', { body: {}, ...context });
      // Un administrador limitado no recibe agregados de reportes ajenos a su ámbito.
      if (!esSuperadmin(user)) throw Object.assign(new Error('El conjunto MySQL global requiere superadministrador.'), { statusCode: 403 });
      const end = new Date(clock.now());
      const histories = await snapshots.weekly(end);
      return analytics.request('/internal/v1/training-jobs', { body: { run_id: uuid(), source_kind: 'mysql',
        source_revision: `mysql-weekly-snapshot-${end.toISOString()}`, histories }, ...context });
    },
```

**Prueba:** `apps/backend/tests/unit/machine-learning.test.js`.

**Demostración:** Demo admin: sintético funciona y MySQL global devuelve 403.

## Preparación ML

**Respuesta oral:** Convertimos series históricas en variables causales y reservamos el futuro.

**Explicación técnica:** Validación Pydantic, alineación, orden semana-zona, lags 1/2, media 4, estacionalidad, tendencia y zona. Holdout externo temporal y tres ventanas expansivas internas.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/training.py`. Función/clase: `prepare_training`. Líneas **21–53**. Fragmento desde línea 43:

```python
    # Tres ventanas expansivas, todas anteriores al holdout externo.
    boundaries = [train_weeks // 2, train_weeks * 2 // 3, train_weeks * 5 // 6, train_weeks]
    folds = [(boundaries[i] * len(zones), boundaries[i + 1] * len(zones)) for i in range(3)]
    if any(start < 2 or end <= start for start, end in folds):
        raise ValueError("Semanas insuficientes para evaluación temporal")
    dataset_hash = hashlib.sha256(json.dumps({"histories": histories,
        "source_kind": payload["source_kind"]}, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    return {"x": np.asarray(x, dtype=np.float64), "y": np.asarray(y, dtype=np.float64),
            "previous": np.asarray(previous, dtype=np.float64), "stop": stop, "folds": folds,
            "dates": dates, "split": split, "zones": zones, "run_id": payload["run_id"],
            "source_kind": payload["source_kind"], "dataset_hash": dataset_hash}
```

**Prueba:** `apps/analytics/tests/test_ml.py`.

**Demostración:** Mostrar folds, hash del dataset y que alterar el último objetivo no cambia alpha elegido.

## Cálculo ML paralelo

**Respuesta oral:** Los procesos ajustan y evalúan candidatos Ridge del mismo procedimiento de selección.

**Explicación técnica:** Cuatro alphas por tres folds producen 12 ajustes CPU. Cada proceso recibe un bloque de alphas y BLAS se limita a un hilo. El ajuste Ridge individual y el ajuste final no se presentan como paralelos.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/training.py`. Función/clase: `fit_candidate_block`. Líneas **61–76**. Fragmento desde línea 64:

```python
    scores = []
    with threadpool_limits(limits=1):
        for alpha in alphas:
            folds = []
            for start, end in prepared["folds"]:
                model = _estimator(alpha).fit(prepared["x"][:start], prepared["y"][:start])
                prediction = np.maximum(0, model.predict(prepared["x"][start:end]))
                folds.append({"mae": float(mean_absolute_error(prepared["y"][start:end], prediction)),
                              "train_samples": start, "validation_samples": end - start})
            weighted = sum(f["mae"] * f["validation_samples"] for f in folds) / sum(f["validation_samples"] for f in folds)
            scores.append({"alpha": float(alpha), "mae": weighted, "folds": folds})
    return {"scores": scores, "worker_pid": os.getpid(), "fits": len(alphas) * len(prepared["folds"]),
```

**Prueba:** `apps/analytics/tests/test_ml.py; apps/analytics/scripts/benchmark_ml.py`.

**Demostración:** Mostrar dos PIDs, intervalos solapados y resultados idénticos del benchmark.

## Coordinación ML

**Respuesta oral:** Repartimos los candidatos, recogemos sus resultados y elegimos el mejor.

**Explicación técnica:** Usa el pool CPU existente, particiones acotadas y estados de avance. Sin pools anidados ni tareas HTTP como sustituto del paralelismo del algoritmo.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/training.py`. Función/clase: `train_parallel`. Líneas **128–145**. Fragmento desde línea 136:

```python
    partitions = [tuple(ALPHAS[i::workers]) for i in range(workers)]
    await progress("entrenamiento_paralelo")
    blocks = await runtime.execute_many(fit_candidate_block, [(prepared, part) for part in partitions])
    await progress("evaluacion_y_ajuste_final")
    result = await runtime.execute(finalize_training, prepared, blocks)
    diagnostics = {"mechanism": "ProcessPoolExecutor: ajustes Ridge de seleccion temporal",
        "configured_workers": runtime.workers, "used_worker_pids": sorted({b["worker_pid"] for b in blocks}),
        "cv_fit_count": sum(b["fits"] for b in blocks), "blas_threads_per_worker": 1,
        "blocks": [{k: v for k, v in b.items() if k != "scores"} for b in blocks]}
    return result, diagnostics
```

**Prueba:** `apps/analytics/tests/test_ml.py`.

**Demostración:** Abrir Cómo se entrenó: 12 ajustes y dos procesos.

## Evaluación y persistencia del modelo

**Respuesta oral:** Evaluamos una vez en el holdout y guardamos coeficientes reutilizables.

**Explicación técnica:** Alpha se elige por MAE CV del pasado; se compara MAE/RMSE/R² contra lag1 en holdout, luego se reajusta todo. JSON en unidades originales, sin pickle.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/training.py`. Función/clase: `finalize_training`. Líneas **79–113**. Fragmento desde línea 80:

```python
    """Selecciona con CV pasada, evalúa en holdout una vez y reajusta para inferencia."""
    candidates = sorted((score for block in blocks for score in block["scores"]), key=lambda s: s["alpha"])
    selected = min(candidates, key=lambda score: (score["mae"], score["alpha"]))
    x, y, stop = prepared["x"], prepared["y"], prepared["stop"]
    with threadpool_limits(limits=1):
        model = _estimator(selected["alpha"]).fit(x[:stop], y[:stop])
        predictions = np.maximum(0, model.predict(x[stop:]))
        metrics = {
            "mae": float(mean_absolute_error(y[stop:], predictions)),
            "rmse": float(math.sqrt(mean_squared_error(y[stop:], predictions))),
            "r2": float(r2_score(y[stop:], predictions)) if len(set(y[stop:])) > 1 else None,
            "baseline_lag1_mae": float(mean_absolute_error(y[stop:], prepared["previous"][stop:])),
```

**Prueba:** `apps/analytics/tests/test_ml.py`.

**Demostración:** Leer métricas recibidas en React; R² no es porcentaje de aciertos.

## Referencia secuencial

**Respuesta oral:** Comparamos el mismo trabajo en uno y en dos procesos.

**Explicación técnica:** Mismos datos, alphas, folds, escalado, selección, evaluación y reajuste. El benchmark incluye preparación y transporte y conserva las tres repeticiones.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/training.py`. Función/clase: `train_sequential`. Líneas **116–119**. Fragmento desde línea 117:

```python
    """Referencia comparable: mismas alphas, ventanas, evaluación y ajuste final."""
    prepared = prepare_training(payload)
    return finalize_training(prepared, [fit_candidate_block(prepared, ALPHAS)])
```

**Prueba:** `apps/analytics/scripts/benchmark_ml.py`.

**Demostración:** Mostrar ambas medianas, incluyendo el caso grande más lento.

## Predicción

**Respuesta oral:** Estimamos conteos semanales por zona desde el modelo guardado.

**Explicación técnica:** Horizonte 1 a 8 semanas, predicción recursiva, validación de zona/versión/rango. El holdout mide un paso observado, no acredita precisión multisemana.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/ml.py`. Función/clase: `forecast_job`. Líneas **26–51**. Fragmento desde línea 39:

```python
            target = last + timedelta(weeks=i)
            x = features(counts, target, model["anchor"], h["zone_id"], model["zones"])
            prediction = max(0.0, float(np.dot(x, model["coefficients"]) + model["intercept"]))
            if not math.isfinite(prediction) or prediction > 1_000_000:
                raise ValueError("Predicción fuera del rango operativo")
            counts.append(prediction)
            predictions.append({"week": target.isoformat(), "expected_reports": prediction})
        output.append({"zone_id": h["zone_id"], "predictions": predictions})
    synthetic = "synthetic" in (model["source_kind"], payload["source_kind"])
    return {"model_id": model["model_id"], "model_version": model["model_version"],
            "training_source_kind": model["source_kind"], "inference_source_kind": payload["source_kind"],
            "synthetic": synthetic,
```

**Prueba:** `apps/analytics/tests/test_ml.py; tests/test_http.py`.

**Demostración:** Elegir cuatro semanas en React y mostrar dieciséis filas sintéticas.

## Capacidad CPU y errores

**Respuesta oral:** Un timeout no libera CPU que todavía sigue trabajando.

**Explicación técnica:** Semaphore, grupo <=workers, gather return_exceptions y shield. Se esperan todos los hijos antes de liberar cupo; BrokenProcessPool produce 503.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/runtime.py`. Función/clase: `ComputeRuntime.execute_many`. Líneas **37–78**. Fragmento desde línea 52:

```python
            except BaseException:
                if futures:
                    await asyncio.gather(*futures, return_exceptions=True)
                raise
            results = await asyncio.gather(*futures, return_exceptions=True)
            for result in results:
                if isinstance(result, BaseException):
                    raise result
            return results

        task = asyncio.create_task(group())

```

**Prueba:** `apps/analytics/tests/test_runtime.py; tests/test_ml.py`.

**Demostración:** Mostrar el test de timeout/capacidad y configuración Docker de dos workers.

## Trabajos en segundo plano

**Respuesta oral:** La aplicación recibe un ID y consulta el avance sin bloquear Express.

**Explicación técnica:** Un entrenamiento activo, persistencia de estado/entrada agregada en Mongo y respuesta 202. Reintentos del mismo ID y hash son idempotentes.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/jobs.py`. Función/clase: `TrainingJobs.submit`. Líneas **44–64**. Fragmento desde línea 59:

```python
            except DuplicateKeyError:
                raise ServiceError(409, "RUN_CONFLICT", "Identificador ya utilizado") from None
            task = asyncio.create_task(self._run(payload, scope))
            self.tasks.add(task)
            task.add_done_callback(self.tasks.discard)
            return public_job(document)
```

**Prueba:** `apps/analytics/tests/test_jobs.py; tests/test_http.py`.

**Demostración:** Entrenar y consultar estado/historial desde React.

## Recuperación de trabajos

**Respuesta oral:** Después de un reinicio no fingimos que terminó un cálculo interrumpido.

**Explicación técnica:** Si el modelo ya se guardó y coincide el hash, repara el estado completed; en otro caso registra PROCESS_INTERRUPTED. No reentrena silenciosamente.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/jobs.py`. Función/clase: `TrainingJobs.initialize`. Líneas **25–36**. Fragmento desde línea 28:

```python
        # Un solo coordinador Uvicorn. Un reinicio nunca aparenta haber terminado un entrenamiento.
        async for job in self.collection.find({"status": {"$in": ["queued", "running"]}}):
            run = await self.repository.find(job["run_id"], job["scope"])
            if run and run["input_hash"] == job["input_hash"]:
                # Recupera una caída después de guardar el modelo y antes de confirmar el job.
                state = {"status": "completed", "stage": "persistido", "model_id": job["run_id"], "updated_at": now()}
            else:
                state = {"status": "failed", "stage": "interrumpido", "error_code": "PROCESS_INTERRUPTED", "updated_at": now()}
            await self.collection.update_one({"run_id": job["run_id"]}, {"$set": state})
```

**Prueba:** `apps/analytics/tests/test_jobs.py`.

**Demostración:** Mostrar ambos casos del test de recuperación.

## Pipeline MongoDB

**Respuesta oral:** Agrupamos resultados guardados para comparar ejecuciones propias.

**Explicación técnica:** $match por scope/kind; sort/limit 100; group por origen y versión; project y sort. No mezcla sintético con MySQL ni suma dimensiones artificiales. Índice scope_kind_time.

Archivo: `D:/Green Alerts/apps/analytics/greenalert_analytics/repository.py`. Función/clase: `RunRepository.summary`. Líneas **52–63**. Fragmento desde línea 52:

```python
    async def summary(self, scope):
        """Comparación de las últimas 100 ejecuciones; nunca mezcla sintético y MySQL."""
        pipeline = [{"$match": {"scope": scope, "kind": "training"}},
            {"$sort": {"executed_at": -1, "run_id": 1}}, {"$limit": 100},
            {"$group": {"_id": {"source_kind": "$source_kind", "version": "$algorithm_version"},
                "runs": {"$sum": 1}, "mean_mae": {"$avg": "$results.metrics.mae"},
                "mean_baseline_mae": {"$avg": "$results.metrics.baseline_lag1_mae"},
                "latest_run_id": {"$first": "$run_id"}, "latest_at": {"$first": "$executed_at"}}},
            {"$project": {"_id": 0, "source_kind": "$_id.source_kind", "version": "$_id.version",
                "runs": 1, "mean_mae": 1, "mean_baseline_mae": 1, "latest_run_id": 1, "latest_at": 1}},
            {"$sort": {"source_kind": 1, "version": 1}}]
        return await (await self.collection.aggregate(pipeline, maxTimeMS=2000)).to_list(length=100)
```

**Prueba:** `apps/analytics/tests/test_http.py`.

**Demostración:** Abrir Historial y comparación; contrastar el promedio con Mongo real.

## Outbox concurrente

**Respuesta oral:** Entregamos hasta cuatro eventos a la vez y reintentamos los pendientes.

**Explicación técnica:** GET_LOCK serializa drenadores; Promise.allSettled acota E/S; mismo eventId, backoff y confirmación posterior. Entrega al menos una vez, no exactamente una vez.

Archivo: `D:/Green Alerts/apps/backend/src/modules/integracion/adapters/outbound/outbox.js`. Función/clase: `createOutbox.drain`. Líneas **5–43**. Fragmento desde línea 16:

```javascript
        // Paralelismo acotado sobre eventos independientes; cada publicación conserva su ID.
        for (let offset = 0; offset < rows.length; offset += 4) {
          const outcomes = await Promise.allSettled(rows.slice(offset, offset + 4).map(async row => {
            const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
            const event = { ...payload, eventId: row.event_id, reportId: row.report_uuid,
              schemaVersion: 1, sourceRevision: Number(row.id), zone: null };
            // MySQL emite microsegundos; el contrato admite precisión de milisegundos.
            event.occurredAt = new Date(event.occurredAt).toISOString();
            try {
              await publish(event, row.event_id);
              await connection.execute('UPDATE integration_outbox SET delivered_at=UTC_TIMESTAMP(3), last_error=NULL WHERE id=?', [row.id]);
              delivered++;
```

**Prueba:** `scripts/validate-closure-sql.mjs --events-real`.

**Demostración:** Mostrar ACK perdido, segundo intento created=false y una fila de historial.

## Idempotencia Cassandra

**Respuesta oral:** El mismo evento no se duplica aunque se repita su entrega.

**Explicación técnica:** LWT IF NOT EXISTS en registro canónico; conflicto si cambia contenido. Logged batch repara proyecciones por reporte y día.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/adapter/CassandraEventStore.java`. Función/clase: `CassandraEventStore.save`. Líneas **26–40**. Fragmento desde línea 26:

```java
    @Override public boolean save(EnvironmentalEvent event) {
        String payload = encode(event);
        boolean created = session.execute(insertId.bind(event.eventId(), payload)).wasApplied();
        if (!created) {
            Row row = session.execute(selectId.bind(event.eventId())).one();
            if (row == null || !decode(row).equals(event)) throw new EventConflict();
        }
        // Reintentar también repara una caída entre el registro canónico y sus proyecciones.
        var utc = event.occurredAt().atZone(ZoneOffset.UTC);
        var batch = BatchStatement.builder(DefaultBatchType.LOGGED)
            .addStatement(insertReport.bind(event.reportId(), YearMonth.from(utc).toString(), event.occurredAt(), event.eventId(), payload))
            .addStatement(insertDay.bind(utc.toLocalDate(), shard(event.eventId()), event.occurredAt(), event.eventId(), payload)).build();
```

**Prueba:** `apps/backend/scripts/verificar-pipeline-eventos.mjs`.

**Demostración:** Repetir los mismos IDs; cambiar contenido devuelve 409.

## Pool de hilos Spring

**Respuesta oral:** Cuatro trabajadores y una cola limitada procesan los lotes de eventos.

**Explicación técnica:** ThreadPoolTaskExecutor configurable/acotado, nombres de hilo y espera de terminación. Es concurrencia de operaciones CQL de E/S.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/config/Infrastructure.java`. Función/clase: `Infrastructure.eventExecutor`. Líneas **33–43**. Fragmento desde línea 34:

```java
    ThreadPoolTaskExecutor eventExecutor(Settings s) {
        var executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(s.workers());
        executor.setMaxPoolSize(s.workers());
        executor.setQueueCapacity(s.queueCapacity());
        executor.setThreadNamePrefix("events-io-");
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(25);
        return executor;
    }
```

**Prueba:** `apps/events/evidence/resultado-real.json; pruebas Java actuales`.

**Demostración:** Mostrar workers=4 y queueCapacity=128, diferenciándolo de los procesos Python.

## Procesamiento de lotes Spring

**Respuesta oral:** El lote tiene referencia secuencial y ejecución concurrente.

**Explicación técnica:** submit por evento, Future.get con deadline compartido y cancelación de pendientes; los IDs originales permiten recuperar fallos parciales.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/application/EventService.java`. Función/clase: `EventService.batch`. Líneas **47–68**. Fragmento desde línea 50:

```java
        var futures=new ArrayList<Future<Receipt>>();
        try {
            for(var event:events) futures.add(executor.submit(() -> register(event)));
            var receipts=new ArrayList<Receipt>();
            long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(30);
            for(var future:futures) receipts.add(future.get(Math.max(1,deadline-System.nanoTime()),TimeUnit.NANOSECONDS));
            return receipts;
        } catch(ExecutionException e) {
            if(e.getCause() instanceof RuntimeException runtime) throw runtime;
            throw new IllegalStateException("Lote parcial; reintentar con mismos IDs",e);
        } catch(InterruptedException e) {
            Thread.currentThread().interrupt(); throw new IllegalStateException("Lote interrumpido; reintentar",e);
```

**Prueba:** `apps/events/src/test; docs/cierre-smtp-ml/evidencias/benchmark-spring.json`.

**Demostración:** Mostrar replay actual: 48,931 ms secuencial / 23,752 ms concurrente, tres repeticiones y cero eventos nuevos.

## Control de concurrencia de eventos

**Respuesta oral:** Los contadores de actividad son atómicos y la reconciliación excluye escrituras nuevas.

**Explicación técnica:** Read lock, CAS Cassandra, AtomicInteger y finally para liberar recursos. Un pico de ocho requests no significa ocho workers del pool.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/application/EventService.java`. Función/clase: `EventService.register`. Líneas **31–46**. Fragmento desde línea 33:

```java
        var lock=projectionLock.readLock();
        if(!lock.tryLock()) throw new RejectedExecutionException("Reconciliación en curso; reintentar");
        int current=active.incrementAndGet();
        peak.accumulateAndGet(current,Math::max);
        long start=System.nanoTime();
        try {
            boolean created=store.save(event);
            metrics.counter("events.accepted","result",created?"created":"replayed").increment();
            return new Receipt(event.eventId(),created);
        } finally {
            metrics.timer("events.persistence").record(System.nanoTime()-start,TimeUnit.NANOSECONDS);
            active.decrementAndGet(); lock.unlock();
```

**Prueba:** `apps/events/src/test; scripts/validate-closure-sql.mjs --events-real`.

**Demostración:** Mostrar rechazo/reintento al reconciliar y conservación del eventId.

## Reconciliación explícita

**Respuesta oral:** Reconstruimos un día de indicadores desde Cassandra cuando se solicita.

**Explicación técnica:** Semáforo de un cupo, write lock, máximo 10.000 eventos/día y liberación en finally. No es streaming ni tiempo real.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/application/EventService.java`. Función/clase: `EventService.reconcile`. Líneas **69–80**. Fragmento desde línea 75:

```java
            acquired=lock.tryLock(10,TimeUnit.SECONDS);
            if(!acquired) throw new RejectedExecutionException("Escrituras activas; reintentar reconciliación");
            return analytics.replace(day,store.day(day,10000));
        } catch(InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException("Reconciliación interrumpida",e); }
        finally { if(acquired) lock.unlock(); reconcileSlot.release(); }
    }
```

**Prueba:** `apps/events/src/test/java/org/greenalert/events/application/ReconciliationTest.java`.

**Demostración:** Reconciliar el día sintético y contrastar resultados.

## Ingestión Druid

**Respuesta oral:** Publicamos el snapshot completo del día y conservamos su taskId.

**Explicación técnica:** JSON inline; tipo/categoría/severidad/zona; segmentos DAY y rollup HOUR; count events y sum reportsCreated; reemplazo del intervalo, no append.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/adapter/DruidAnalytics.java`. Función/clase: `DruidAnalytics.replace`. Líneas **24–62**. Fragmento desde línea 39:

```java
            "granularitySpec",Map.of("type","uniform","segmentGranularity","DAY","queryGranularity","HOUR","rollup",true,"intervals",List.of(interval)));
        var io=Map.of("type","index","inputSource",Map.of("type","inline","data",lines),
            "inputFormat",Map.of("type","json"),"appendToExisting",false,"dropExisting",true);
        var spec=Map.of("type","index","spec",Map.of("dataSchema",dataSchema,"ioConfig",io,
            "tuningConfig",Map.of("type","index","maxRowsInMemory",10000)),
            "context",Map.of("forceTimeChunkLock",true));
        String task = request(settings.druidTaskUrl(), "/druid/indexer/v1/task", spec).path("task").asText();
        if (task.isBlank()) throw new IllegalStateException("Druid no devolvió taskId");
        long deadline=System.nanoTime()+Duration.ofSeconds(settings.druidTaskTimeoutSeconds()).toNanos();
        while (System.nanoTime()<deadline) {
            String state;
            try { state=request(settings.druidTaskUrl(),"/druid/indexer/v1/task/"+task+"/status",null).path("status").path("status").asText(); }
```

**Prueba:** `apps/events/src/test/java/org/greenalert/events/adapter/DruidAnalyticsTest.java`.

**Demostración:** Mostrar task SUCCESS y conteos exactos después de dos reconciliaciones.

## Visibilidad después de publicar

**Respuesta oral:** Una tarea terminada no basta: comprobamos que el snapshot nuevo sea consultable.

**Explicación técnica:** Polling de solo lectura sin caché compara SUM(events) diario con el snapshot append-only. Deadline acotado; PUBLISHED_NOT_VISIBLE conserva taskId para diagnóstico.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/adapter/DruidAnalytics.java`. Función/clase: `DruidAnalytics.awaitVisible`. Líneas **64–80**. Fragmento desde línea 72:

```java
            try {
                JsonNode rows=request(settings.druidQueryUrl(),"/druid/v2/sql",query);
                if(rows.isArray() && rows.size()==1 && rows.get(0).path("n").asLong(-1)==expected) return;
            } catch(IllegalStateException e) { /* Consulta de solo lectura: reintento acotado sin reingerir. */ }
            try { Thread.sleep(500); }
            catch(InterruptedException e) { Thread.currentThread().interrupt(); throw new DruidTaskException(task,"PUBLISHED_NOT_VISIBLE"); }
        }
        throw new DruidTaskException(task,"PUBLISHED_NOT_VISIBLE");
    }
```

**Prueba:** `DruidAnalyticsTest.reconciliacionEsperaHastaQueElSnapshotNuevoSeaConsultable; cierre-outbox-visible-final.log`.

**Demostración:** Mostrar la regresión que devuelve un conteo viejo antes del nuevo.

## Consulta de indicadores

**Respuesta oral:** Consultamos conteos horarios y filtros con parámetros SQL.

**Explicación técnica:** Rangos UTC por horas completas, agrupación categoría/severidad/zona, SQL parametrizado y límite 10.001 para detectar exceso.

Archivo: `D:/Green Alerts/apps/events/src/main/java/org/greenalert/events/adapter/DruidAnalytics.java`. Función/clase: `DruidAnalytics.indicators`. Líneas **82–94**. Fragmento desde línea 88:

```java
        if (severity!=null) { sql.append(" AND \"severity\" = ?"); params.add(Map.of("type","VARCHAR","value",severity.toString())); }
        if (zone!=null) { sql.append(" AND \"zone\" = ?"); params.add(Map.of("type","VARCHAR","value",zone)); }
        sql.append(" GROUP BY 1,2,3,4 ORDER BY 1,2,3,4 LIMIT 10001");
        JsonNode rows=request(settings.druidQueryUrl(),"/druid/v2/sql",Map.of("query",sql.toString(),"parameters",params,"context",Map.of("timeout",5000)));
        if(rows.size()>10000) throw new IllegalArgumentException("Demasiados agregados; acotar rango o filtros");
        return rows;
    }
```

**Prueba:** `apps/backend/scripts/diagnosticar-indicadores.mjs`.

**Demostración:** Comparar consulta directa y la misma consulta a través de Spring.

## Pantallas, scripts e infraestructura

React: `D:/Green Alerts/apps/frontend/src/components/dashboard/MachineLearningPanel.jsx`, componente `MachineLearningPanel`; API en `src/services/api.js`. Pruebas: `MachineLearningPanel.test.jsx`, `ResetPassword.test.jsx`, `useFCM.test.js`.

SMTP IPv6: `compose.apps.yml`, red `mail-egress`; `apps/backend/scripts/diagnosticar-smtp-red.mjs`. No hay un backend adicional.

Pipeline local de integración continua: `scripts/verificar-sustentacion.mjs`, comandos `npm run test:cierre -- --plan` y `--only=<paso>`. No es el pipeline de datos ni el pipeline ML. No publica workflows.
