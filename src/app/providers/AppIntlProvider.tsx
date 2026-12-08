import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { IntlProvider, useIntl } from 'react-intl';

import deDE from '@/locales/de-DE';
import enUS from '@/locales/en-US';
import frFR from '@/locales/fr-FR';
import zhCN from '@/locales/zh-CN';
import {
  DEFAULT_BROWSER_APP_LOCALE,
  normalizeSupportedAppLocale,
  type SupportedAppLocale,
} from '@/services/general/localeRegistry';
import {
  publishRuntimeIntlChange,
  registerRuntimeLocaleProvider,
  rememberManualRuntimeLocale,
  resolveBrowserRuntimeLocale,
} from '@/services/general/runtimeLocale';

export const APP_LOCALE_MESSAGES: Record<SupportedAppLocale, Record<string, string>> = {
  'en-US': enUS,
  'zh-CN': zhCN,
  'de-DE': deDE,
  'fr-FR': frFR,
};

export interface AppLocaleContextValue {
  locale: SupportedAppLocale;
  setLocale: (next: string) => void;
}

const AppLocaleContext = createContext<AppLocaleContextValue | null>(null);

function RuntimeIntlPublisher({ children }: { children: ReactNode }) {
  const intl = useIntl();

  useEffect(() => {
    publishRuntimeIntlChange(intl);
  }, [intl]);

  return <>{children}</>;
}

export function AppIntlProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale?: SupportedAppLocale;
}) {
  const [locale, setLocaleState] = useState<SupportedAppLocale>(
    () => initialLocale ?? resolveBrowserRuntimeLocale(),
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    registerRuntimeLocaleProvider({ getLocale: () => locale });
  }, [locale]);

  const setLocale = useCallback((next: string) => {
    const normalized = normalizeSupportedAppLocale(next);
    if (!normalized) {
      return;
    }
    rememberManualRuntimeLocale(normalized);
    setLocaleState(normalized);
  }, []);

  const contextValue = useMemo<AppLocaleContextValue>(
    () => ({ locale, setLocale }),
    [locale, setLocale],
  );

  return (
    <AppLocaleContext.Provider value={contextValue}>
      <IntlProvider
        locale={locale}
        defaultLocale={DEFAULT_BROWSER_APP_LOCALE}
        messages={APP_LOCALE_MESSAGES[locale]}
      >
        <RuntimeIntlPublisher>{children}</RuntimeIntlPublisher>
      </IntlProvider>
    </AppLocaleContext.Provider>
  );
}

export function useAppLocale(): AppLocaleContextValue {
  const ctx = useContext(AppLocaleContext);
  if (!ctx) {
    throw new Error('useAppLocale must be used within AppIntlProvider');
  }
  return ctx;
}
