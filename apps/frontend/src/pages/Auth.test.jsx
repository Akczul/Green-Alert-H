import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Auth from './Auth';
import { getMicrosoftAuthUrl } from '../services/api';
const authMocks = vi.hoisted(() => ({ login: vi.fn(), register: vi.fn() }));
vi.mock('../services/api', () => ({ getGoogleAuthUrl: vi.fn(), getFacebookAuthUrl: vi.fn(), getMicrosoftAuthUrl: vi.fn() }));

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    user: null,
    loading: false,
    login: authMocks.login,
    register: authMocks.register,
    loginWithGoogle: vi.fn(),
    loginWithFacebook: vi.fn(),
  })),
}));

vi.mock('../context/ToastContext', () => ({
  useToast: vi.fn(() => ({ showToast: vi.fn() })),
}));

vi.mock('@react-oauth/google', () => ({
  useGoogleLogin: vi.fn(() => vi.fn()),
}));

vi.mock('../components/NebulaBackground', () => ({
  default: () => <div data-testid="nebula-bg" />,
}));

vi.mock('../components/PasswordStrengthIndicator', () => ({
  default: () => <div data-testid="password-strength" />,
}));

const renderAuth = (path = '/login') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Auth />
    </MemoryRouter>
  );

describe('Auth', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renderiza el fondo nebula', () => {
    renderAuth('/login');
    expect(screen.getByTestId('nebula-bg')).toBeInTheDocument();
  });

  it('muestra boton de Iniciar sesion en modo login', () => {
    renderAuth('/login');
    expect(screen.getByRole('button', { name: /iniciar sesión/i })).toBeInTheDocument();
  });

  it('muestra boton de Crear cuenta en modo register', () => {
    renderAuth('/register');
    expect(screen.getByRole('button', { name: /crear cuenta/i })).toBeInTheDocument();
  });

  it('muestra campo de correo electronico', () => {
    renderAuth('/login');
    expect(screen.getByPlaceholderText(/correo/i)).toBeInTheDocument();
  });

  it('muestra campo de contrasena', () => {
    renderAuth('/login');
    expect(screen.getByPlaceholderText('••••••••')).toBeInTheDocument();
  });
  it('oculta MFA hasta verificar las credenciales de una cuenta administrativa', async () => {
    authMocks.login.mockRejectedValueOnce({ response: { status: 403, data: { message: 'MFA administrativa requerida: introduce un código vigente.' } } });
    renderAuth('/login');
    expect(screen.queryByLabelText('Código del autenticador para administradores')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'admin@example.test' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-de-prueba' } });
    expect(screen.queryByLabelText('Código del autenticador para administradores')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión', exact: true }));
    expect(await screen.findByLabelText('Código del autenticador para administradores')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'ciudadano@example.test' } });
    expect(screen.queryByLabelText('Código del autenticador para administradores')).not.toBeInTheDocument();
  });
  it('una contraseña incorrecta no revela el campo administrativo', async () => {
    authMocks.login.mockRejectedValueOnce({ response: { status: 401, data: { message: 'Credenciales inválidas.' } } });
    renderAuth('/login');
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'user@example.test' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-invalida' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión', exact: true }));
    await waitFor(() => expect(authMocks.login).toHaveBeenCalled());
    expect(screen.queryByLabelText('Código del autenticador para administradores')).not.toBeInTheDocument();
  });

  it('muestra opciones de OAuth (Google y Facebook)', () => {
    renderAuth('/login');
    expect(screen.getByText('Google')).toBeInTheDocument();
    expect(screen.getByText('Facebook')).toBeInTheDocument();
  });
  it('asocia las etiquetas de acceso a sus campos', () => {
    renderAuth('/login');
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password');
  });
  it.each(['/login', '/register'])('mantiene el control de visibilidad de contraseña en el teclado: %s', (path) => {
    renderAuth(path);
    const toggle = screen.getByRole('button', { name: 'Ver contraseña', exact: true });
    expect(toggle.tabIndex).toBe(0);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Ocultar contraseña', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(path === '/login' ? 'Contraseña' : 'Contraseña *')).toHaveAttribute('type', 'text');
  });
  it('asocia todos los campos del registro a etiquetas accesibles', () => {
    renderAuth('/register');
    for (const label of ['Nombre *','Apellido *','Correo electrónico *','Contraseña *','Confirmar contraseña *']) expect(screen.getByLabelText(label)).toBeInTheDocument();
  });
  it('Microsoft usa su ruta OIDC y admite el campo url del contrato del servidor', async () => {
    renderAuth('/login');
    getMicrosoftAuthUrl.mockResolvedValueOnce({ data: { data: { url: window.location.href.split('#')[0]+'#microsoft-prueba' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Microsoft' }));
    await waitFor(() => expect(window.location.hash).toBe('#microsoft-prueba'));
    expect(getMicrosoftAuthUrl).toHaveBeenCalledTimes(1);
    window.location.hash = '';
  });
});
