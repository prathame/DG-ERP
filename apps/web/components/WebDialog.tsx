import { motion } from 'motion/react';
import { DialogContents, type DialogFrameProps } from '../../../packages/design/dialog';
export function WebDialog(props: DialogFrameProps) {
  return (
    <motion.div
      role="presentation"
      className="platform-dialog-backdrop platform-dialog-web"
      style={{ zIndex: props.zIndex }}
      initial={props.reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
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
    </motion.div>
  );
}
