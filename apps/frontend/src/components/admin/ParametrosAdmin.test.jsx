import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ParametrosAdmin from './ParametrosAdmin';
import { getAdminParametros, cambiarParametroAdmin } from '../../services/api';
vi.mock('../../services/api', () => ({ getAdminParametros: vi.fn(), cambiarParametroAdmin: vi.fn() }));
const item = { clave: 'usuarios.pagina_por_defecto', valor: 20, revision: 3, min: 10, max: 100 };
beforeEach(() => {
  vi.clearAllMocks();
  getAdminParametros.mockResolvedValue({ data: { data: { items: [item] } } });
  cambiarParametroAdmin.mockResolvedValue({});
});
describe('parámetros administrativos', () => {
  it('envía valor y revisión, informa auditoría y vuelve a cargar', async () => {
    const user = userEvent.setup(); render(<ParametrosAdmin />);
    const input = await screen.findByRole('spinbutton', { name: 'Usuarios por página' });
    await user.clear(input); await user.type(input, '30');
    await user.click(screen.getByRole('button', { name: 'Guardar usuarios' }));
    await waitFor(() => expect(cambiarParametroAdmin).toHaveBeenCalledWith(item.clave, 30, 3));
    expect(await screen.findByRole('status')).toHaveTextContent('registrado en auditoría');
  });
  it('no permite valores fuera del límite y muestra conflicto del servidor', async () => {
    const user = userEvent.setup(); render(<ParametrosAdmin />);
    const input = await screen.findByRole('spinbutton');
    await user.clear(input); await user.type(input, '101');
    expect(screen.getByRole('button')).toBeDisabled();
    await user.clear(input); await user.type(input, '30');
    cambiarParametroAdmin.mockRejectedValue({ response: { data: { message: 'El parámetro cambió.' } } });
    await user.click(screen.getByRole('button'));
    expect(await screen.findByRole('alert')).toHaveTextContent('El parámetro cambió.');
  });
});
