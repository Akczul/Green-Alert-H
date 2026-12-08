import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import ResetPassword from './ResetPassword';
import { resetPasswordToken,getResetPasswordPolicy } from '../services/api';
vi.mock('../services/api', () => ({ resetPasswordToken: vi.fn().mockResolvedValue({}),getResetPasswordPolicy:vi.fn() }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../components/NebulaBackground', () => ({ default: () => null }));
vi.mock('../components/PasswordStrengthIndicator', () => ({ default: () => null }));
beforeEach(() => { vi.clearAllMocks();getResetPasswordPolicy.mockResolvedValue({data:{data:{minLength:15,mfaGuaranteed:false}}}); });
function Location() { const value = useLocation(); return <><output data-testid="location">{value.pathname + value.search + value.hash}</output><output data-testid="email">{value.state?.email}</output></>; }
it('retira el token del fragmento y conserva en memoria lo necesario para restablecer', async () => {
  const token = 'a'.repeat(64);
  render(<MemoryRouter initialEntries={['/reset-password#token=' + token]}><ResetPassword /><Location /></MemoryRouter>);
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/reset-password$/));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Restablecer contraseña'})).not.toBeDisabled());
  const password = 'Una frase privada de prueba 901!';
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
  await waitFor(() => expect(resetPasswordToken).toHaveBeenCalledWith(token, password, password));
  expect(screen.queryByText(token)).not.toBeInTheDocument();
});
it('admite ocho solo tras garantía MFA del servidor y prepara el acceso con el correo exacto', async () => {
  getResetPasswordPolicy.mockResolvedValueOnce({data:{data:{minLength:8,mfaGuaranteed:true}}});
  resetPasswordToken.mockResolvedValueOnce({ data: { data: { email: 'admin+prueba@example.test' } } });
  render(<MemoryRouter initialEntries={['/reset-password#token=' + 'b'.repeat(64)]}><ResetPassword /><Location /></MemoryRouter>);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Restablecer contraseña'})).not.toBeDisabled());
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'rUv9@kP2' } });
  fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'rUv9@kP2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
  expect(screen.getByTestId('email')).toHaveTextContent('admin+prueba@example.test');
  expect(resetPasswordToken).toHaveBeenCalledWith('b'.repeat(64), 'rUv9@kP2', 'rUv9@kP2');
});
it('rechaza contraseñas cortas sin enviar el formulario cuando no hay MFA garantizada', async () => {
  render(<MemoryRouter initialEntries={['/reset-password#token=' + 'c'.repeat(64)]}><ResetPassword /></MemoryRouter>);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Restablecer contraseña'})).not.toBeDisabled());
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'rUv9@kP' } });
  fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'rUv9@kP' } });
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Mínimo 15 caracteres.');
  expect(resetPasswordToken).not.toHaveBeenCalled();
});
it('una respuesta incompleta o sin garantía MFA no rebaja el mínimo a ocho',async()=>{
  getResetPasswordPolicy.mockResolvedValueOnce({data:{data:{minLength:8,mfaGuaranteed:false}}});
  render(<MemoryRouter initialEntries={['/reset-password#token='+'d'.repeat(64)]}><ResetPassword/></MemoryRouter>);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Restablecer contraseña'})).not.toBeDisabled());
  for(const label of ['Nueva contraseña','Confirmar contraseña'])fireEvent.change(screen.getByLabelText(label),{target:{value:'rUv9@kP2'}});
  fireEvent.click(screen.getByRole('button',{name:'Restablecer contraseña'}));
  expect(resetPasswordToken).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toHaveTextContent('15');
});

it('Android conserva la recuperación en HTTPS y no transmite el token a esquemas interceptables',async()=>{
 const ua=vi.spyOn(window.navigator,'userAgent','get').mockReturnValue('Android');
 try{const token='e'.repeat(64);render(<MemoryRouter initialEntries={['/reset-password#token='+token]}><ResetPassword/><Location/></MemoryRouter>);
 await waitFor(()=>expect(screen.getByTestId('location')).toHaveTextContent(/^\/reset-password$/));
 for(const link of screen.getAllByRole('link'))expect(link.getAttribute('href')).not.toMatch(/^co\.greenalert\.mobile:/);
 expect(screen.queryByText(token)).not.toBeInTheDocument();expect(resetPasswordToken).not.toHaveBeenCalled();
 }finally{ua.mockRestore();}
});
