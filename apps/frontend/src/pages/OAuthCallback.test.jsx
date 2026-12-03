import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import OAuthCallback from './OAuthCallback';
const mocks=vi.hoisted(()=>({complete:vi.fn(),navigate:vi.fn(),toast:vi.fn()}));
vi.mock('../context/AuthContext',()=>({useAuth:()=>({completeOAuthCallback:mocks.complete})}));
vi.mock('../context/ToastContext',()=>({useToast:()=>({showToast:mocks.toast})}));
vi.mock('react-router-dom',()=>({useNavigate:()=>mocks.navigate}));
const rejectedMfa=()=>({response:{status:403,data:{message:'MFA administrativa requerida'}}});
beforeEach(()=>{vi.resetAllMocks();window.history.replaceState({},'', '/auth/callback#oauth_code=intento-sintetico');});
afterEach(()=>{cleanup();window.history.replaceState({},'', '/');});

it('Google pendiente exige formulario TOTP y solo navega al aprobar el segundo factor',async()=>{
  mocks.complete.mockRejectedValueOnce(rejectedMfa()).mockResolvedValueOnce({rol:'admin',nombre:'Demo'});
  render(<OAuthCallback/>);
  await screen.findByRole('heading',{name:'Verificación en dos pasos'});
  expect(mocks.navigate).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Código de 6 dígitos'),{target:{value:'123456'}});
  fireEvent.submit(screen.getByRole('button',{name:'Verificar y continuar'}).closest('form'));
  await waitFor(()=>expect(mocks.navigate).toHaveBeenCalledWith('/dashboard',{replace:true}));
  expect(mocks.complete).toHaveBeenLastCalledWith('intento-sintetico','123456');
});
it('TOTP rechazado conserva desafío y muestra error sin navegar al panel',async()=>{
  mocks.complete.mockRejectedValue(rejectedMfa());render(<OAuthCallback/>);
  const input=await screen.findByLabelText('Código de 6 dígitos');
  fireEvent.change(input,{target:{value:'000000'}});
  fireEvent.submit(screen.getByRole('button',{name:'Verificar y continuar'}).closest('form'));
  await screen.findByRole('alert');expect(input).toHaveValue('');
  expect(mocks.navigate).not.toHaveBeenCalled();
});
it('intento OAuth caducado vuelve al login y no presenta acceso administrativo',async()=>{
  mocks.complete.mockRejectedValue({response:{status:400,data:{message:'Codigo OAuth invalido o expirado.'}}});
  render(<OAuthCallback/>);
  await waitFor(()=>expect(mocks.navigate).toHaveBeenCalledWith('/login',{replace:true}));
  expect(screen.queryByRole('heading',{name:'Verificación en dos pasos'})).toBeNull();
});
