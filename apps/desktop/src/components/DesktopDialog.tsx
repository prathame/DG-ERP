import { DialogContents, type DialogFrameProps } from '../../../../packages/design/dialog';
export function DesktopDialog(props: DialogFrameProps) {
  return (
    <div
      role="presentation"
      className="platform-dialog-backdrop platform-dialog-desktop"
      style={{ zIndex: props.zIndex }}
      onClick={props.onClose}
    >
      <div
        ref={props.panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={props.titleId}
        data-size={props.size}
        className={`workspace-dialog platform-dialog-panel ${props.className || ''}`}
        onClick={event => event.stopPropagation()}
      >
        <DialogContents {...props} />
      </div>
    </div>
  );
}
