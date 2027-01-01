import { useId, useLayoutEffect, useRef } from 'react';

// The browser moves the focus into the dialog, closes it with Escape and moves the focus back.
export default function Dialog({ title, onClose, className, children }) {
  const ref = useRef(null);
  const id = useId();
  // A layout effect, because the focus only moves back if close() runs while the dialog is still in the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // A press on the dark page around the dialog arrives at the dialog itself, but outside of its box.
  const closeOutside = (event) => {
    if (event.target !== ref.current) return;
    const box = ref.current.getBoundingClientRect();
    const isInside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!isInside) onClose();
  };
  // Without this, Escape in a dialog on top would also close the one below.
  const cancel = (event) => {
    if (event.target !== ref.current) return;
    event.preventDefault();
    onClose();
  };

  return (
    <dialog ref={ref} className={className} onCancel={cancel} onPointerDown={closeOutside} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}
