import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MachineLearningPanel from './MachineLearningPanel';
import * as api from '../../services/api';

vi.mock('../../services/api', () => ({ entrenarModeloAmbiental: vi.fn(), consultarEntrenamientos: vi.fn(),
  consultarEntrenamiento: vi.fn(), consultarModeloAmbiental: vi.fn(), resumirModelosAmbientales: vi.fn(), predecirReportesAmbientales: vi.fn() }));
const reply = data => ({ data: { data } });
const job = { run_id: 'model-1', model_id: 'model-1', status: 'completed', stage: 'persistido', source_kind: 'synthetic' };
const model = { run_id: 'model-1', source_kind: 'synthetic', algorithm_version: 'ridge-v2', parameters: { compute: { used_worker_pids: [1, 2] } },
  results: { warning: 'Validación sintética; no acredita precisión predictiva real.', selection: { cv_fit_count: 12, selected_alpha: 1 },
    metrics: { mae: 2, baseline_lag1_mae: 3, rmse: 2.5, r2: .8, train_samples: 80, test_samples: 20, train_through: '2025-01-06', test_from: '2025-01-13', test_through: '2025-06-02' } } };
beforeEach(() => {
  vi.resetAllMocks(); api.consultarEntrenamientos.mockResolvedValue(reply([])); api.resumirModelosAmbientales.mockResolvedValue(reply([]));
});
it('entrena, consulta el modelo guardado e infiere con advertencia sintética y métricas reales recibidas', async () => {
  api.entrenarModeloAmbiental.mockResolvedValue(reply({ ...job, status: 'queued' }));
  api.consultarEntrenamiento.mockResolvedValue(reply(job)); api.consultarModeloAmbiental.mockResolvedValue(reply(model));
  api.predecirReportesAmbientales.mockResolvedValue(reply({ results: { warning: 'Datos sintéticos', zones: [{ zone_id: '1.0000:-76.6500', predictions: [{ week: '2026-01-05', expected_reports: 42 }] }] } }));
  render(<MachineLearningPanel />);
  fireEvent.click(screen.getByRole('button', { name: 'Entrenar modelo' }));
  expect(await screen.findByText('Error absoluto medio')).toBeInTheDocument();
  expect(api.entrenarModeloAmbiental).toHaveBeenCalledWith('synthetic');
  expect(screen.getByText(model.results.warning)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Estimar semanas siguientes' }));
  expect(await screen.findByText('42')).toBeInTheDocument();
  expect(api.predecirReportesAmbientales).toHaveBeenCalledWith('model-1', 1);
});
it('muestra insuficiencia de datos y no inventa un modelo ni métricas', async () => {
  api.entrenarModeloAmbiental.mockRejectedValue({ response: { data: { message: 'Historial insuficiente: 20 semanas' } } });
  render(<MachineLearningPanel />); fireEvent.change(screen.getByRole('combobox', { name: 'Datos de entrenamiento' }), { target: { value: 'mysql' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrenar modelo' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Historial insuficiente');
  expect(screen.queryByText('Error absoluto medio')).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Entrenar modelo' })).toBeEnabled());
});
