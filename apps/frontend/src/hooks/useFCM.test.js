import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useFCM } from './useFCM';
import { releaseFcmSession } from '../services/fcm-session';
import { getToken } from 'firebase/messaging';

const state = vi.hoisted(() => ({ user: null, messaging: vi.fn(), register: vi.fn(), retire: vi.fn(), toast: vi.fn() }));
vi.mock('../config/firebase', () => ({ getFirebaseMessaging: state.messaging }));
vi.mock('../services/api', () => ({ registrarFcmToken: state.register, retirarFcmToken: state.retire }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: state.toast }) }));
vi.mock('firebase/messaging', () => ({ getToken: vi.fn(async () => 'token-navegador-compartido'), onMessage: vi.fn(() => vi.fn()) }));
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubEnv('VITE_FIREBASE_VAPID_KEY', 'vapid-publica-sintetica');
  vi.stubGlobal('Notification', { permission: 'granted' });
  vi.stubGlobal('localStorage', { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() });
  vi.stubGlobal('navigator', { serviceWorker: { register: vi.fn(async () => ({ active: { state: 'activated' } })) }, userAgent: 'prueba-sintetica' });
  state.messaging.mockResolvedValue({});
  state.register.mockResolvedValue({});
  state.retire.mockResolvedValue({});
  state.user = { id_usuario: 1 };
});

it('retira el token antes de cerrar sesión y conserva el intento si falla la API', async () => {
  renderHook(() => useFCM());
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  state.retire.mockRejectedValueOnce(new Error('API sin conexión'));
  await expect(releaseFcmSession()).rejects.toThrow('API sin conexión');
  await releaseFcmSession();
  expect(state.retire).toHaveBeenCalledTimes(2);
  expect(state.retire).toHaveBeenLastCalledWith('token-navegador-compartido');
  await releaseFcmSession();
  expect(state.retire).toHaveBeenCalledTimes(2);
});

it('espera la activación inicial antes de pedir el token y registrar la cuenta', async () => {
  const worker = new window.EventTarget();
  worker.state = 'installing';
  navigator.serviceWorker.register.mockResolvedValue({ installing: worker });
  renderHook(() => useFCM());
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(getToken).not.toHaveBeenCalled();
  expect(state.register).not.toHaveBeenCalled();
  await act(async () => { worker.state = 'activated'; worker.dispatchEvent(new Event('statechange')); });
  expect(getToken).toHaveBeenCalledOnce();
  expect(state.register).toHaveBeenCalledOnce();
});

it('espera el registro en vuelo y lo retira sin dejar una asociación tardía', async () => {
  let finish;
  state.register.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  renderHook(() => useFCM());
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  const released = releaseFcmSession();
  expect(state.retire).not.toHaveBeenCalled();
  finish({});
  await released;
  expect(state.retire).toHaveBeenCalledOnce();
});

it('logout no espera un permiso sin responder y evita registrar el token cuando se responda tarde', async () => {
  let resolvePermission;
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(() => new Promise(resolve => { resolvePermission = resolve; })) });
  renderHook(() => useFCM());
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  await releaseFcmSession();
  await act(async () => { resolvePermission('granted'); });
  expect(state.register).not.toHaveBeenCalled();
  expect(getToken).not.toHaveBeenCalled();
});

it('logout no espera getToken pendiente y descarta su resultado tardío', async () => {
  let finish;
  getToken.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  renderHook(() => useFCM());
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  await releaseFcmSession();
  await act(async () => { finish('token-tardio'); });
  expect(state.register).not.toHaveBeenCalled();
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it('retira la referencia conservada tras recargar aunque se salga antes del delay', async () => {
  localStorage.getItem.mockReturnValue('token-conservado-antes-de-recargar');
  renderHook(() => useFCM());
  await releaseFcmSession();
  expect(state.register).not.toHaveBeenCalled();
  expect(state.retire).toHaveBeenCalledWith('token-conservado-antes-de-recargar');
  expect(localStorage.removeItem).toHaveBeenCalledWith('ga_fcm_token');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('reasocia el mismo token al iniciar sesión con otra cuenta', async () => {
  localStorage.setItem('ga_fcm_token', 'token-navegador-compartido');
  const { rerender } = renderHook(() => useFCM());
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(state.register).toHaveBeenCalledTimes(1);
  state.user = null;
  rerender();
  state.user = { id_usuario: 2 };
  rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(state.register).toHaveBeenCalledTimes(2);
});
it('recupera un fallo de inicialización sin una promesa rechazada sin manejar', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    state.messaging.mockRejectedValueOnce(new Error('Proyecto no válido'));
    renderHook(() => useFCM());
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(state.register).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('[FCM] Error al inicializar:', 'Proyecto no válido');
  } finally { error.mockRestore(); }
});
