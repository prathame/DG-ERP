import { motion } from 'motion/react';
import { DialogContents, type DialogFrameProps } from '../../../../packages/design/dialog';
export function MobileDialog(props: DialogFrameProps) {
  const sheet = props.size === 'sm' || props.size === 'md';
  return (
    <motion.div
      role="presentation"
      className="platform-dialog-backdrop platform-dialog-mobile"
      style={{ zIndex: props.zIndex }}
      initial={props.reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={props.onClose}
    >
      <motion.div
        ref={props.panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={props.titleId}
        data-sheet={sheet}
        initial={props.reducedMotion ? false : { y: 24 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.18 }}
        className={`workspace-dialog platform-dialog-panel ${props.className || ''}`}
        onClick={event => event.stopPropagation()}
      >
        <DialogContents {...props} />
      </motion.div>
    </motion.div>
  );
}
