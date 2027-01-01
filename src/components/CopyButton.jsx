import { useState } from 'react';

export default function CopyButton({ text, label: first }) {
  const [label, setLabel] = useState(first);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setLabel('Copied');
    } catch {
      setLabel('Not copied');
    }
  };
  return (
    <button type="button" className="button quiet" onClick={copy}>
      <span aria-live="polite">{label}</span>
    </button>
  );
}
