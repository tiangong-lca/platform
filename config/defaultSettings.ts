import {
  LOCALE_REGISTRY,
  normalizeSupportedAppLocale,
  type SupportedAppLocale,
} from '../src/services/general/localeRegistry';
import { lightBrandTheme } from './branding';
import { brandProfile, type BrandLayoutMode } from './brandProfile';

const DEFAULT_LAYOUT: BrandLayoutMode = brandProfile.layout?.layout ?? 'mix';
const DEFAULT_TITLE = brandProfile.title['en-US'];
const DEFAULT_LOGIN_SUBTITLE = brandProfile.slogan['en-US'];
const APP_LAYOUT_OPTIONS = ['side', 'top', 'mix'] as const;

const readSettingEnv = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const readLayoutEnv = (value: string | undefined): BrandLayoutMode => {
  const normalized = readSettingEnv(value)?.toLowerCase();
  if (normalized && APP_LAYOUT_OPTIONS.includes(normalized as BrandLayoutMode)) {
    return normalized as BrandLayoutMode;
  }
  return DEFAULT_LAYOUT;
};

const getLocalizedEnvValue = (
  locale: string | undefined,
  values: Partial<Record<SupportedAppLocale, string | undefined>>,
): string | undefined => {
  const normalizedLocale = normalizeSupportedAppLocale(locale);
  return normalizedLocale ? values[normalizedLocale] : undefined;
};

const localizedBuildEnvironment: Record<string, string | undefined> = {
  APP_TITLE_ZH_CN: process.env.APP_TITLE_ZH_CN,
  APP_TITLE_EN_US: process.env.APP_TITLE_EN_US,
  APP_TITLE_DE_DE: process.env.APP_TITLE_DE_DE,
  APP_TITLE_FR_FR: process.env.APP_TITLE_FR_FR,
  APP_LOGIN_SUBTITLE_ZH_CN: process.env.APP_LOGIN_SUBTITLE_ZH_CN,
  APP_LOGIN_SUBTITLE_EN_US: process.env.APP_LOGIN_SUBTITLE_EN_US,
  APP_LOGIN_SUBTITLE_DE_DE: process.env.APP_LOGIN_SUBTITLE_DE_DE,
  APP_LOGIN_SUBTITLE_FR_FR: process.env.APP_LOGIN_SUBTITLE_FR_FR,
};

const appTitleEnvValues = Object.fromEntries(
  LOCALE_REGISTRY.map(({ canonicalLocale, environment }) => [
    canonicalLocale,
    readSettingEnv(localizedBuildEnvironment[environment.titleKey]) ??
      brandProfile.title[canonicalLocale],
  ]),
) as Partial<Record<SupportedAppLocale, string | undefined>>;

const loginSubtitleEnvValues = Object.fromEntries(
  LOCALE_REGISTRY.map(({ canonicalLocale, environment }) => [
    canonicalLocale,
    readSettingEnv(localizedBuildEnvironment[environment.loginSubtitleKey]) ??
      brandProfile.slogan[canonicalLocale],
  ]),
) as Partial<Record<SupportedAppLocale, string | undefined>>;

export const getLocalizedAppTitle = (locale?: string): string =>
  getLocalizedEnvValue(locale, appTitleEnvValues) ?? DEFAULT_TITLE;

export const getLocalizedLoginSubtitle = (locale?: string): string =>
  getLocalizedEnvValue(locale, loginSubtitleEnvValues) ?? DEFAULT_LOGIN_SUBTITLE;

export const defaultAppTitle = DEFAULT_TITLE;
export const defaultLoginSubtitle = DEFAULT_LOGIN_SUBTITLE;

export const defaultSettings = {
  layout: readLayoutEnv(process.env.APP_LAYOUT),
  splitMenus: readLayoutEnv(process.env.APP_LAYOUT) === 'mix',
  siderWidth: brandProfile.layout?.siderWidth ?? 256,
  colorPrimary: lightBrandTheme.colorPrimary,
  title: defaultAppTitle,
  logo: lightBrandTheme.logo,
};

export default defaultSettings;
