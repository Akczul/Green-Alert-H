import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VerificarEmail from './VerificarEmail';
import { verificarEmailOtp } from '../services/api';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({
  user: { email: 'persona@example.test', email_verificado: false }, refreshUser: vi.fn(),
}) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../services/api', () => ({ verificarEmailOtp: vi.fn(), enviarVerificacionOtp: vi.fn() }));
vi.mock('../components/NebulaBackground', () => ({ default: () => null }));
beforeEach(() => vi.clearAllMocks());
const setup = () => render(<MemoryRouter><VerificarEmail /></MemoryRouter>);

it('nombra cada dígito y conserva avance, retroceso y pegado por teclado', () => {
  setup();
  const digits = screen.getAllByRole('textbox');
  expect(digits).toHaveLength(6);
  digits.forEach((digit, i) => expect(digit).toHaveAccessibleName(`Dígito ${i + 1} de 6 del código de verificación`));
  fireEvent.change(digits[0], { target: { value: '1' } });
  expect(digits[1]).toHaveFocus();
  fireEvent.keyDown(digits[1], { key: 'Backspace' });
  expect(digits[0]).toHaveFocus();
  fireEvent.paste(digits[0], { clipboardData: { getData: () => '123456' } });
  expect(digits.map(digit => digit.value).join('')).toBe('123456');
  expect(screen.getByRole('button', { name: 'Verificar correo' })).toBeEnabled();
});

it('anuncia un error de verificación y lo asocia a los seis controles', async () => {
  verificarEmailOtp.mockRejectedValueOnce({ response: { data: { message: 'Código sintético inválido.' } } });
  setup();
  fireEvent.paste(screen.getAllByRole('textbox')[0], { clipboardData: { getData: () => '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verificar correo' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Código sintético inválido.');
  screen.getAllByRole('textbox').forEach(digit => {
    expect(digit).toHaveAttribute('aria-invalid', 'true');
    expect(digit).toHaveAttribute('aria-describedby', 'verification-error');
  });
});
