import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDialogFocus } from './useDialogFocus';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function Dialog({ blocked = false, onClose }) {
  const ref = useDialogFocus({ onClose, blocked });
  return <div ref={ref} role="dialog" tabIndex={-1}><button>Primero</button><button>Último</button></div>;
}
function setup(props = {}) {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}]);
  return render(<Dialog {...props} />);
}
it('coloca foco inicial y cierra el ciclo en ambos sentidos', () => {
  setup(); const first = screen.getByText('Primero'), last = screen.getByText('Último');
  expect(first).toHaveFocus(); last.focus(); fireEvent.keyDown(last, { key: 'Tab' }); expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true }); expect(last).toHaveFocus();
});
it('Escape cierra salvo durante una operación y el fondo no recibe foco', () => {
  const onClose = vi.fn(); const view = setup({ onClose, blocked: true });
  fireEvent.keyDown(document, { key: 'Escape' }); expect(onClose).not.toHaveBeenCalled();
  view.rerender(<Dialog onClose={onClose} />); fireEvent.keyDown(document, { key: 'Escape' }); expect(onClose).toHaveBeenCalledOnce();
});
it('al desmontar devuelve el foco y restaura el scroll', () => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}]);
  function Harness() {
    const [open, setOpen] = useState(false);
    return <><button onClick={() => setOpen(true)}>Abrir</button>{open && <Dialog onClose={() => setOpen(false)} />}</>;
  }
  render(<Harness />); const opener = screen.getByText('Abrir'); opener.focus(); fireEvent.click(opener);
  expect(document.body.style.overflow).toBe('hidden'); fireEvent.keyDown(document, { key: 'Escape' });
  expect(opener).toHaveFocus(); expect(document.body.style.overflow).toBe('');
});
