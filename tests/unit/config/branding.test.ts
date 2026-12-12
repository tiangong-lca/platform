import { describe, expect, it } from 'vitest';

import {
  assertBrandPaletteContrast,
  brandScaleSteps,
  createBrandScale,
  createBrandThemePalette,
  renderBrandCss,
} from '@/../config/brandPalette';
import { getBrandTheme, lightBrandTheme, darkBrandTheme } from '@/../config/branding';
import { resolveBrandProfile } from '@/../config/brandProfile';
import { getLocalizedAppTitle, getLocalizedLoginSubtitle } from '@/../config/defaultSettings';

describe('Brand palette & dual-brand profiles', () => {
  it('resolves tiangong and atlas profiles and rejects unknown brands', () => {
    const tg = resolveBrandProfile('tiangong');
    const atlas = resolveBrandProfile(' ATLAS ');
    expect(tg.id).toBe('tiangong');
    expect(atlas.id).toBe('atlas');
    expect(atlas.theme.light.colorPrimary).toBe('#765A12');
    expect(atlas.theme.dark.colorPrimary).toBe('#E8BC47');
    expect(resolveBrandProfile(undefined).id).toBe('tiangong');
    expect(() => resolveBrandProfile('invalid')).toThrow(/Unsupported APP_BRAND/);
  });

  it('generates WCAG AA compliant OKLCH palettes and CSS for both TianGong and ATLAS', () => {
    for (const id of ['tiangong', 'atlas'] as const) {
      const profile = resolveBrandProfile(id);
      const light = createBrandThemePalette(profile.theme.light.colorPrimary, 'light');
      const dark = createBrandThemePalette(profile.theme.dark.colorPrimary, 'dark');
      expect(() => assertBrandPaletteContrast(light, 'light')).not.toThrow();
      expect(() => assertBrandPaletteContrast(dark, 'dark')).not.toThrow();
      expect(Object.keys(createBrandScale(profile.theme.light.colorPrimary))).toHaveLength(
        brandScaleSteps.length,
      );
      const css = renderBrandCss({ light, dark });
      expect(css).toContain(`--brand-light-primary: ${light.primary};`);
      expect(css).toContain(`--brand-dark-primary: ${dark.primary};`);
    }
  });

  it('selects light/dark brand themes and localized app titles', () => {
    expect(getBrandTheme(false)).toEqual(lightBrandTheme);
    expect(getBrandTheme(true)).toEqual(darkBrandTheme);
    expect(getLocalizedAppTitle('en-US')).toBeTruthy();
    expect(getLocalizedAppTitle('invalid')).toBeTruthy();
    expect(getLocalizedLoginSubtitle('zh-CN')).toBeTruthy();
    expect(getLocalizedLoginSubtitle('invalid')).toBeTruthy();
  });
});
