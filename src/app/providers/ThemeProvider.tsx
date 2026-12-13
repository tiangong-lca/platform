import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { brandProfile } from '@/../config/brandProfile';
import { readBrowserStorage, writeBrowserStorage } from '@/services/general/browserStorage';

export type ThemeMode = 'light' | 'dark';

export interface ThemeContextValue {
  isDarkMode: boolean;
  theme: ThemeMode;
  setDarkMode: (next: boolean) => void;
  toggleDarkMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function applyDocumentTheme(isDarkMode: boolean, brandId = brandProfile.id): void {
  const root = document.documentElement;
  root.classList.toggle('dark', isDarkMode);
  root.dataset.theme = isDarkMode ? 'dark' : 'light';
  root.dataset.site = brandId;
  root.style.colorScheme = isDarkMode ? 'dark' : 'light';
  const color = isDarkMode ? '#0b0e14' : brandId === 'atlas' ? '#061629' : '#ffffff';
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = color;
}

export function ThemeProvider({
  children,
  initialDarkMode,
}: {
  children: ReactNode;
  initialDarkMode?: boolean;
}) {
  const [isDarkMode, setIsDarkModeState] = useState<boolean>(
    () => initialDarkMode ?? readBrowserStorage('isDarkMode') === 'true',
  );

  useEffect(() => {
    applyDocumentTheme(isDarkMode);
  }, [isDarkMode]);

  const setDarkMode = useCallback((next: boolean) => {
    setIsDarkModeState(next);
    writeBrowserStorage('isDarkMode', String(next));
  }, []);

  const toggleDarkMode = useCallback(() => {
    setIsDarkModeState((prev) => {
      const next = !prev;
      writeBrowserStorage('isDarkMode', String(next));
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      isDarkMode,
      theme: isDarkMode ? 'dark' : 'light',
      setDarkMode,
      toggleDarkMode,
    }),
    [isDarkMode, setDarkMode, toggleDarkMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}

export function useOptionalThemeMode(): ThemeMode {
  return useContext(ThemeContext)?.theme ?? 'light';
}
