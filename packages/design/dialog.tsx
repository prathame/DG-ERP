import type { ReactNode, RefObject } from 'react';
import { X } from 'lucide-react';
export type DialogProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  bodyClassName?: string;
  zIndex?: number;
};
export type DialogFrameProps = DialogProps & {
  titleId: string;
  panelRef: RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
};
export function DialogHeading({ title, subtitle, titleId, onClose, closeDisabled }: DialogFrameProps) {
  return (
    <header className="platform-dialog-heading">
      <div>
        <h3 id={titleId}>{title}</h3>
        {subtitle && <div className="platform-dialog-subtitle">{subtitle}</div>}
      </div>
      <button
        type="button"
        onClick={onClose}
        disabled={closeDisabled}
        aria-label="Close"
        className="platform-dialog-close"
      >
        <X size={18} />
      </button>
    </header>
  );
}
export function DialogContents(props: DialogFrameProps) {
  return (
    <>
      <DialogHeading {...props} />
      <div className={`platform-dialog-body ${props.bodyClassName || ''}`}>{props.children}</div>
      {props.footer && <footer className="platform-dialog-footer">{props.footer}</footer>}
    </>
  );
}
