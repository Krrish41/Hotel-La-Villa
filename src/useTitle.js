import { useEffect } from 'react';

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} - Hotel La Villa` : 'Hotel La Villa';
  }, [title]);
}
