import { useEffect, useRef, type RefObject } from 'react';
import { pushAndroidBackHandler } from './androidBackStack';
import { activeDialog } from './activeDialog';

/** Keyboard Escape and Android back close the foreground managed dialog only. */
export function useEscapeKey(
  onEscape: () => boolean | void,
  enabled = true,
  asRoot = false,
  panelRef?: RefObject<HTMLElement | null>,
) {
  const callback = useRef(onEscape);
  callback.current = onEscape;
  useEffect(() => {
    if (!enabled) return;
    const invoke = () => {
      const foreground = activeDialog();
      if (foreground?.hasAttribute('data-managed-dialog') && foreground !== panelRef?.current) return false;
      return callback.current();
    };
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const managed = activeDialog()?.hasAttribute('data-managed-dialog');
      if (invoke() !== false && managed) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    document.addEventListener('keydown', handler);
    const unregister = pushAndroidBackHandler(() => invoke() === true, { asRoot });
    return () => {
      document.removeEventListener('keydown', handler);
      unregister();
    };
  }, [enabled, asRoot, panelRef]);
}
