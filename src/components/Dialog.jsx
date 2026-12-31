import { useLayoutEffect, useRef } from 'react';

// The browser moves the focus into the dialog, closes it with Escape and moves the focus back.
export default function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  // A layout effect, because the focus only moves back if close() runs while the dialog is still in the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} onCancel={onClose} aria-labelledby="dialog-title">
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}
