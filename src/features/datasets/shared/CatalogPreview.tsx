import { createContext, useEffect, useState, type ReactNode } from 'react';

export const CatalogPreviewContext = createContext(false);

// Keep both the catalog and the inspector usable on wide desktops, switching
// back to a sheet on a narrower screen without losing the selected record.
export function CatalogPreview({ children }: { children: ReactNode }) {
  const [media] = useState(() => window.matchMedia('(min-width: 120rem)'));
  const [wide, setWide] = useState(media.matches);
  useEffect(() => {
    const sync = () => setWide(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [media]);
  return <CatalogPreviewContext.Provider value={wide}>{children}</CatalogPreviewContext.Provider>;
}
