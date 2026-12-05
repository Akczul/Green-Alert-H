import { useEffect, useState } from 'react';
import { getAdminParametros, cambiarParametroAdmin } from '../../services/api';

export default function ParametrosAdmin() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const { data } = await getAdminParametros();
    setItems(data.data.items);
  };
  useEffect(() => { load().catch(() => setError('No se pudieron cargar los parámetros.')); }, []);
  const save = async (item) => {
    setBusy(true); setError(''); setMessage('');
    try {
      await cambiarParametroAdmin(item.clave, Number(item.valor), item.revision);
      await load();
      setMessage('Parámetro guardado y registrado en auditoría. Se aplica a las consultas sin límite explícito.');
    } catch (err) {
      setError(err.response?.data?.message ?? 'No se pudo guardar. Recarga antes de reintentar.');
      await load().catch(() => {});
    } finally { setBusy(false); }
  };
  return (
    <section aria-labelledby="parametros-titulo" className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
      <h2 id="parametros-titulo" className="font-semibold text-gray-200">Parámetros operativos</h2>
      <p className="text-sm text-gray-400">Tamaños de página por defecto. Los controles de seguridad se mantienen obligatorios.</p>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {message && <p role="status" className="text-green-400">{message}</p>}
      {items.map(item => (
        <div key={item.clave} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm text-gray-300">
            {item.clave === 'usuarios.pagina_por_defecto' ? 'Usuarios por página' : 'Eventos de auditoría por página'}
            <input type="number" min={item.min} max={item.max} step="1" value={item.valor} disabled={busy}
              className="bg-gray-800 border border-gray-700 rounded p-2 w-28"
              onChange={event => setItems(rows => rows.map(row => row.clave === item.clave ? { ...row, valor: event.target.value } : row))} />
          </label>
          <button disabled={busy || !Number.isInteger(Number(item.valor)) || Number(item.valor) < item.min || Number(item.valor) > item.max}
            className="btn-secondary text-sm" onClick={() => save(item)}>Guardar {item.clave === 'usuarios.pagina_por_defecto' ? 'usuarios' : 'auditoría'}</button>
        </div>
      ))}
    </section>
  );
}
