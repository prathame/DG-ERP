import { useRef, useEffect, useId } from 'react';
import { useReducedMotion } from 'motion/react';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { useFocusTrap } from '../../lib/useFocusTrap';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { WebDialog } from '../../../apps/web/components/WebDialog';
import { DesktopDialog } from '../../../apps/desktop/src/components/DesktopDialog';
import { MobileDialog } from '../../../apps/mobile/src/components/MobileDialog';
import type { DialogProps } from '../../../packages/design/dialog';

let bodyLocks = 0;
let originalOverflow = '';

/** Shared modal behavior; each platform owns its presentation. */
export function AppModal({ size = 'lg', zIndex = 50, ...props }: DialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const reducedMotion = !!useReducedMotion();
  useEscapeKey(
    () => {
      props.onClose();
      return true;
    },
    true,
    false,
    panelRef,
  );
  useFocusTrap(panelRef);
  useEffect(() => {
    if (bodyLocks++ === 0) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      if (--bodyLocks === 0) document.body.style.overflow = originalOverflow;
    };
  }, []);
  const Frame = isMobileAppShell() ? MobileDialog : isElectronAppShell() ? DesktopDialog : WebDialog;
  return (
    <Frame {...props} size={size} zIndex={zIndex} titleId={titleId} panelRef={panelRef} reducedMotion={reducedMotion} />
  );
}
