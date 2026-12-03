import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import ResetPassword from './ResetPassword';
import { resetPasswordToken } from '../services/api';
vi.mock('../services/api', () => ({ resetPasswordToken: vi.fn().mockResolvedValue({}) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../components/NebulaBackground', () => ({ default: () => null }));
vi.mock('../components/PasswordStrengthIndicator', () => ({ default: () => null }));
beforeEach(() => vi.clearAllMocks());
function Location() { const value = useLocation(); return <><output data-testid="location">{value.pathname + value.search + value.hash}</output><output data-testid="email">{value.state?.email}</output></>; }
it('retira el token del fragmento y conserva en memoria lo necesario para restablecer', async () => {
  const token = 'a'.repeat(64);
  render(<MemoryRouter initialEntries={['/reset-password#token=' + token]}><ResetPassword /><Location /></MemoryRouter>);
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/reset-password$/));
  const password = 'Una frase privada de prueba 901!';
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
  await waitFor(() => expect(resetPasswordToken).toHaveBeenCalledWith(token, password, password));
  expect(screen.queryByText(token)).not.toBeInTheDocument();
});
it('admite ocho caracteres y prepara el acceso con el correo exacto devuelto por la recuperación', async () => {
  resetPasswordToken.mockResolvedValueOnce({ data: { data: { email: 'ciudadano+prueba@example.test' } } });
  render(<MemoryRouter initialEntries={['/reset-password#token=' + 'b'.repeat(64)]}><ResetPassword /><Location /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'rUv9@kP2' } });
  fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'rUv9@kP2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
  expect(screen.getByTestId('email')).toHaveTextContent('ciudadano+prueba@example.test');
  expect(resetPasswordToken).toHaveBeenCalledWith('b'.repeat(64), 'rUv9@kP2', 'rUv9@kP2');
});
it('rechaza siete caracteres sin enviar el formulario', () => {
  render(<MemoryRouter initialEntries={['/reset-password#token=' + 'c'.repeat(64)]}><ResetPassword /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'rUv9@kP' } });
  fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'rUv9@kP' } });
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
  expect(screen.getByText('Mínimo 8 caracteres.')).toBeInTheDocument();
  expect(resetPasswordToken).not.toHaveBeenCalled();
});
