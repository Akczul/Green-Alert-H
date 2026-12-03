import { useEffect, useRef } from 'react';

// Ciclo de foco del diálogo: entrada, contención, Escape y retorno al disparador.
export function useDialogFocus({ open = true, onClose, blocked = false }) {
  const ref = useRef(null);
  const callbacks = useRef({ onClose, blocked });
  useEffect(() => { callbacks.current = { onClose, blocked }; }, [onClose, blocked]);
  useEffect(() => {
    if (!open || !ref.current) return;
    const dialog = ref.current, previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const controls = () => [...dialog.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')]
      .filter(el => !el.disabled && el.tabIndex >= 0 && !el.hidden && el.getClientRects().length);
    const focusFirst = () => (controls()[0] || dialog).focus();
    focusFirst();
    const onFocus = e => { if (!dialog.contains(e.target)) focusFirst(); };
    const onKey = e => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        if (!callbacks.current.blocked) callbacks.current.onClose?.();
      }
      if (e.key === 'Tab') {
        const all = controls(), first = all[0], last = all.at(-1);
        if (!all.length) { e.preventDefault(); dialog.focus(); }
        else if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus);
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);
  return ref;
}
