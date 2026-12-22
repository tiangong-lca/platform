import { resolveBrandProfile } from '../../../config/brandProfile';
import { LOCALE_REGISTRY } from '../../../src/services/general/localeRegistry';

describe('brand profiles', () => {
  it('defaults to TianGong and fails closed on an unknown brand', () => {
    expect(resolveBrandProfile().id).toBe('tiangong');
    expect(resolveBrandProfile('  ').id).toBe('tiangong');
    expect(resolveBrandProfile(' ATLAS ').id).toBe('atlas');
    expect(() => resolveBrandProfile('atals')).toThrow('Unsupported APP_BRAND');
    expect(() => resolveBrandProfile('../atlas')).toThrow('Unsupported APP_BRAND');
  });

  it('provides every registered locale with independent Atlas copy', () => {
    const original = resolveBrandProfile('tiangong');
    const atlas = resolveBrandProfile('atlas');
    for (const { canonicalLocale } of LOCALE_REGISTRY) {
      expect(original.title[canonicalLocale]).toBeTruthy();
      expect(atlas.title[canonicalLocale]).toContain('ATLAS');
      expect(atlas.slogan[canonicalLocale]).not.toBe(original.slogan[canonicalLocale]);
      expect(atlas.presentation?.copy[canonicalLocale].headline).toBeTruthy();
      expect(atlas.localizedName[canonicalLocale]).toBe('ATLAS');
    }
    expect(atlas.theme.light.colorPrimary).toBe('#765A12');
    expect(atlas.theme.dark.colorPrimary).toBe('#E8BC47');
    expect(atlas.theme.dark.colorPrimary).not.toBe(atlas.theme.light.colorPrimary);
    expect(atlas.desktop.appId).not.toBe(original.desktop.appId);
    expect(atlas.links.terms).toBe(original.links.terms);
    expect(atlas.links.source).toBe(original.links.source);
  });

  it('configures ATLAS warm-gold palette, deep-navy manifest surfaces, and split/workspace presentation', () => {
    const atlas = resolveBrandProfile('atlas');
    expect(atlas.layout).toMatchObject({
      layout: 'mix',
      fixedHeader: true,
      fixSiderbar: true,
      splitMenus: true,
    });
    expect(atlas.presentation?.login).toBe('split');
    expect(atlas.presentation?.welcome).toBe('workspace');
    expect(atlas.assets.manifestThemeColor).toBe('#061629');
    expect(atlas.assets.manifestBackgroundColor).toBe('#061629');
    expect(atlas.theme.light).toEqual({
      colorPrimary: '#765A12',
      logo: '/brands/atlas/icon.svg',
    });
    expect(atlas.theme.dark).toEqual({
      colorPrimary: '#E8BC47',
      logo: '/brands/atlas/icon.svg',
    });
  });

  it('preserves TianGong theme and menu defaults', () => {
    const tiangong = resolveBrandProfile('tiangong');
    expect(tiangong.presentation).toBeUndefined();
    expect(tiangong.theme.light).toEqual({ colorPrimary: '#5C246A', logo: '/logo.svg' });
    expect(tiangong.theme.dark).toEqual({ colorPrimary: '#9e3ffd', logo: '/logo_dark.svg' });
  });
});
