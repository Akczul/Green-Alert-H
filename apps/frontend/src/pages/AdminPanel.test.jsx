import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import AdminPanel from './AdminPanel';
const mocks=vi.hoisted(()=>({admin:vi.fn(),categories:vi.fn(),ia:vi.fn()}));
vi.mock('../services/api',()=>({getAdminStats:mocks.admin,getStatsCategoria:mocks.categories,getStatsIA:mocks.ia}));
vi.mock('../context/AuthContext',()=>({useAuth:()=>({user:{rol:'admin',nivel_admin:'global'}})}));
vi.mock('../utils/animations.jsx',()=>({CountUp:({target})=>target}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
it('el panel interpreta el sobre real de categorías y limita a seis sin rechazar la promesa',async()=>{
  mocks.admin.mockResolvedValue({data:{data:{usuarios:{total:1},reportes:{total:7}}}});
  mocks.categories.mockResolvedValue({data:{data:{data:Array.from({length:7},(_,i)=>({codigo:'c'+i,nombre:'Categoría '+i,total_reportes:1})),total:7}}});
  mocks.ia.mockResolvedValue({data:{data:null}});
  render(<MemoryRouter><AdminPanel/></MemoryRouter>);
  expect(await screen.findByRole('heading',{name:'Reportes por categoría'})).toBeInTheDocument();
  expect(screen.getByText('Categoría 0')).toBeInTheDocument();expect(screen.getByText('Categoría 5')).toBeInTheDocument();
  expect(screen.queryByText('Categoría 6')).not.toBeInTheDocument();
});
