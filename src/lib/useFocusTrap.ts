import { useEffect, type RefObject } from 'react';
import { activeDialog } from './activeDialog';
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Only the foreground dialog traps focus; hidden wizard steps are excluded. */
export function useFocusTrap(panelRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.setAttribute('data-managed-dialog', 'true');
    if (activeDialog() === panel) panel.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || activeDialog() !== panel) return;
      const controls = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        el =>
          el.tabIndex >= 0 &&
          el.getClientRects().length > 0 &&
          getComputedStyle(el).visibility !== 'hidden' &&
          !el.closest('[inert]') &&
          !el.matches(':disabled'),
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first) {
        event.preventDefault();
        panel.focus();
        return;
      }
      if (!panel.contains(document.activeElement) || document.activeElement === panel) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      panel.removeAttribute('data-managed-dialog');
      queueMicrotask(() => {
        if (previous?.isConnected) previous.focus();
      });
    };
  }, [panelRef]);
}
