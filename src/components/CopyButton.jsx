import { useState } from 'react';

export default function CopyButton({ text, name }) {
  const [label, setLabel] = useState('Copy');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setLabel('Copied');
    } catch {
      setLabel('Not copied');
    }
  };
  return (
    <button type="button" className="link" onClick={copy} aria-label={`${label}: ${name} ${text}`}>
      {label}
    </button>
  );
}
