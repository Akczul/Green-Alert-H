import { useCallback, useEffect, useState } from 'react';
import { entrenarModeloAmbiental, consultarEntrenamientos, consultarEntrenamiento,
  consultarModeloAmbiental, resumirModelosAmbientales, predecirReportesAmbientales } from '../../services/api';

const number = value => Number.isFinite(value) ? new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 }).format(value) : 'No disponible';
const sourceName = kind => kind === 'synthetic' ? 'Demostración sintética' : 'Historial MySQL';
const stages = { validado: 'Entrada validada', extraccion_validada: 'Preparando datos', preprocesamiento: 'Construyendo variables',
  entrenamiento_paralelo: 'Ajustando candidatos en paralelo', evaluacion_y_ajuste_final: 'Evaluando y ajustando el modelo',
  persistido: 'Modelo guardado', interrumpido: 'Interrumpido por reinicio', fallido: 'Entrenamiento fallido' };

export default function MachineLearningPanel() {
  const [source, setSource] = useState('synthetic');
  const [jobs, setJobs] = useState([]);
  const [summary, setSummary] = useState([]);
  const [job, setJob] = useState(null);
  const [model, setModel] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [horizon, setHorizon] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pollVersion, setPollVersion] = useState(0);
  const running = job && ['queued', 'running'].includes(job.status);
  const refresh = useCallback(async signal => {
    const [history, totals] = await Promise.all([consultarEntrenamientos(signal), resumirModelosAmbientales(signal)]);
    setJobs(history.data.data); setSummary(totals.data.data);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch(e => { if (!controller.signal.aborted) setError(e.response?.data?.message || 'No se pudo cargar el historial de modelos.'); });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!job?.run_id) return;
    const controller = new AbortController();
    let timer, attempts = 0;
    async function poll() {
      try {
        const row = (await consultarEntrenamiento(job.run_id, controller.signal)).data.data;
        if (controller.signal.aborted) return;
        setJob(row);
        if (row.status === 'completed') {
          const result = await consultarModeloAmbiental(row.model_id, controller.signal);
          if (!controller.signal.aborted) { setModel(result.data.data); await refresh(controller.signal); }
        } else if (row.status === 'failed') {
          setError(`El trabajo no terminó (${row.error_code || 'TRAINING_FAILED'}). Puede iniciar otro entrenamiento.`);
          await refresh(controller.signal);
        } else if (++attempts < 120) timer = setTimeout(poll, 1000);
        else setError('El trabajo sigue activo. Consulte su estado desde el historial; no es necesario enviarlo de nuevo.');
      } catch (e) { if (!controller.signal.aborted) setError(e.response?.data?.message || 'No se pudo consultar el trabajo. Vuelva a seleccionarlo en el historial.'); }
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [job?.run_id, refresh, pollVersion]);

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
  const metrics = model?.results?.metrics;
  return <section className="min-w-0 space-y-4 border-t border-gray-700 pt-5" aria-labelledby="ml-heading">
    <div><h3 id="ml-heading" className="text-lg font-semibold text-white">Estimación de reportes semanales</h3>
      <p className="mt-1 text-sm text-gray-400">Aprende patrones de reportes por zona para apoyar la planificación. No mide contaminación ni predice emergencias.</p></div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 text-sm text-gray-300">Datos de entrenamiento
        <select value={source} onChange={e => setSource(e.target.value)} disabled={busy || running} className="mt-1 block w-full rounded-lg border border-gray-600 bg-gray-800 p-2 text-white">
          <option value="synthetic">Demostración sintética · 104 semanas</option><option value="mysql">MySQL · solo superadministrador</option>
        </select></label>
      <button disabled={busy || running} onClick={train} className="rounded-lg bg-emerald-700 px-4 py-2 text-white disabled:opacity-50">Entrenar modelo</button>
    </div>
    <p className="text-xs leading-relaxed text-amber-200">Los datos sintéticos están separados de MySQL y sirven para demostrar el algoritmo. El historial MySQL requiere 20 semanas como mínimo; su origen no garantiza validez ambiental.</p>
    {job && <p role="status" className="text-sm text-gray-300">{sourceName(job.source_kind)} · {stages[job.stage] || job.status}</p>}
    {running && <button className="text-sm text-emerald-300 underline" onClick={() => { setError(''); setPollVersion(v => v + 1); }}>Actualizar estado</button>}
    {error && <p role="alert" className="rounded-lg bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
    {metrics && <div aria-live="polite" className="space-y-4 rounded-xl border border-gray-700 bg-gray-800/60 p-4">
      <p className="text-sm font-semibold text-emerald-300">{sourceName(model.source_kind)} · {model.algorithm_version}</p>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[['Error absoluto medio', metrics.mae], ['Referencia: semana anterior', metrics.baseline_lag1_mae], ['RMSE', metrics.rmse], ['R²', metrics.r2]].map(([label, value]) =>
          <div key={label}><dt className="text-xs text-gray-400">{label}</dt><dd className="mt-1 font-semibold text-white">{number(value)}</dd></div>)}
      </dl>
      <p className="text-xs text-gray-400">Entrenamiento: {metrics.train_samples} muestras hasta {metrics.train_through}. Evaluación: {metrics.test_samples} muestras entre {metrics.test_from} y {metrics.test_through}. Error expresado en reportes por semana.</p>
      <p className="text-xs text-amber-200">{model.results.warning}</p>
      <details className="text-xs text-gray-400"><summary className="cursor-pointer">Cómo se entrenó</summary>
        <p className="mt-2">Regresión Ridge y escalado aprendido con el pasado. Selección temporal de alpha: {number(model.results.selection?.selected_alpha)}. Ajustes de selección: {model.results.selection?.cv_fit_count ?? 'Modelo anterior'}. Procesos utilizados: {model.parameters.compute?.used_worker_pids?.length ?? 'No registrado'}. Evaluación de un paso con observaciones anteriores; la estimación futura usa predicción recursiva.</p>
      </details>
      <div className="flex flex-wrap items-end gap-3"><label className="text-sm text-gray-300">Semanas a estimar
        <select className="ml-2 rounded-lg border border-gray-600 bg-gray-900 p-2" value={horizon} onChange={e => setHorizon(Number(e.target.value))}>
          {[1, 2, 3, 4, 8].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
        <button disabled={busy || running} onClick={predict} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-50">Estimar semanas siguientes</button></div>
    </div>}
    {forecast && <div aria-live="polite" className="max-h-72 overflow-auto rounded-lg border border-gray-700">
      <table className="w-full text-left text-sm text-gray-300"><caption className="p-3 text-left text-xs text-amber-200">{forecast.warning}</caption>
        <thead><tr><th className="p-2">Zona</th><th className="p-2">Semana UTC</th><th className="p-2">Reportes estimados</th></tr></thead>
        <tbody>{forecast.zones.flatMap(zone => zone.predictions.map(point => <tr key={`${zone.zone_id}/${point.week}`} className="border-t border-gray-700">
          <td className="p-2">{zone.zone_id}</td><td className="p-2">{point.week}</td><td className="p-2">{number(point.expected_reports)}</td></tr>))}</tbody></table></div>}
    <details className="text-sm text-gray-300"><summary className="cursor-pointer">Historial y comparación de mis modelos ({jobs.length})</summary>
      <ul className="mt-3 max-h-52 space-y-2 overflow-auto">{jobs.map(row => <li key={row.run_id}>
        <button disabled={busy || running} className="w-full rounded-lg bg-gray-800 p-3 text-left text-xs disabled:opacity-50" onClick={() => { setModel(null); setForecast(null); setError(''); setJob({ ...row }); setPollVersion(v => v + 1); }}>
          {sourceName(row.source_kind)} · {new Date(row.created_at).toLocaleString('es-CO')} · {row.status}</button></li>)}</ul>
      {!jobs.length && <p className="mt-2 text-xs">Aún no hay entrenamientos en su ámbito.</p>}
      {summary.map(row => <p key={`${row.source_kind}/${row.version}`} className="mt-3 text-xs text-gray-400">{sourceName(row.source_kind)} · {row.version}: {row.runs} ejecuciones; MAE promedio {number(row.mean_mae)}, referencia {number(row.mean_baseline_mae)}. Agregación MongoDB de hasta 100 ejecuciones recientes; no compara datasets equivalentes automáticamente.</p>)}
    </details>
  </section>;
}
