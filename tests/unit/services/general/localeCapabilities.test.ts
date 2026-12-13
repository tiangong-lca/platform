import {
  buildLocaleCapabilityRow,
  getContentReadingCapabilityStatus,
  getLocaleCapability,
  LOCALE_CAPABILITY_MATRIX,
} from '@/services/general/localeCapabilities';
import { LOCALE_REGISTRY, SUPPORTED_APP_LOCALES } from '@/services/general/localeRegistry';
import {
  REFERENCE_RESOURCE_MANIFEST,
  REQUIRED_REFERENCE_RESOURCE_IDS,
} from '@/services/referenceResources/manifest';

describe('localeCapabilities', () => {
  it('derives one complete capability row for every registered app locale', () => {
    expect(LOCALE_CAPABILITY_MATRIX.map(({ appLocale }) => appLocale)).toEqual(
      SUPPORTED_APP_LOCALES,
    );
    for (const row of LOCALE_CAPABILITY_MATRIX) {
      expect(row.referenceResources.map(({ resourceId }) => resourceId)).toEqual(
        REQUIRED_REFERENCE_RESOURCE_IDS,
      );
      expect(row.contentAuthoring).toBe('native');
      expect(row.contentReading).toBe('native');
    }
  });

  it('exposes each reference status from the resource manifest', () => {
    const german = getLocaleCapability('de-DE');
    expect(german.contentLanguage).toBe('de');
    expect(german.serviceQuery).toEqual({
      status: 'declared-fallback',
      resolvedLanguage: 'en',
      disclosure: 'diagnostic',
    });
    expect(german.referenceResources).toHaveLength(REQUIRED_REFERENCE_RESOURCE_IDS.length);
    for (const capability of german.referenceResources) {
      const resource = REFERENCE_RESOURCE_MANIFEST.find(
        ({ resourceId }) => resourceId === capability.resourceId,
      )!;
      expect(capability.status).toBe(resource.localizations.de.status);
    }
    expect(
      german.referenceResources
        .filter(({ status }) => status !== 'native')
        .every(({ ownerIssue }) => ownerIssue === '#634'),
    ).toBe(true);
  });

  it('derives native delivery evidence from the localization manifest', () => {
    const english = getLocaleCapability('en-US');

    for (const capability of english.referenceResources) {
      const resource = REFERENCE_RESOURCE_MANIFEST.find(
        ({ resourceId }) => resourceId === capability.resourceId,
      )!;
      expect(capability.status).toBe('native');
      expect(capability.deliveryStatus).toBe(resource.localizations.en.deliveryStatus);
    }
  });

  it('derives unsupported authoring and completed native resources from owner registries', async () => {
    let isolatedCapabilities: typeof import('@/services/general/localeCapabilities') | undefined;

    vi.resetModules();
    vi.doMock('@/services/general/contentLanguageRegistry', async () => {
      const actual = await vi.importActual<
        typeof import('@/services/general/contentLanguageRegistry')
      >('@/services/general/contentLanguageRegistry');
      return {
        ...actual,
        getContentLanguageDefinition: (languageCode?: string | null) => {
          const definition = actual.getContentLanguageDefinition(languageCode);
          return definition?.languageCode === 'en'
            ? {
                ...definition,
                authoring: { ...definition.authoring, enabled: false },
              }
            : definition;
        },
      };
    });
    vi.doMock('@/services/referenceResources/resolver', () => ({
      resolveReferenceResource: (resourceId: string, requestedLanguage: string) => ({
        status: 'native',
        resourceId,
        requestedLanguage,
        resolvedLanguage: requestedLanguage,
        usedFallback: false,
        deliveryStatus: 'official',
      }),
    }));

    try {
      isolatedCapabilities = await import('@/services/general/localeCapabilities');
    } finally {
      vi.doUnmock('@/services/general/contentLanguageRegistry');
      vi.doUnmock('@/services/referenceResources/resolver');
      vi.resetModules();
    }

    const english = isolatedCapabilities?.getLocaleCapability('en-US');
    expect(english?.contentAuthoring).toBe('unsupported');
    expect(
      english?.referenceResources.every(
        ({ deliveryStatus, ownerIssue }) =>
          deliveryStatus === 'official' && ownerIssue === undefined,
      ),
    ).toBe(true);
  });

  it('keeps fallback and unreviewed native reference ownership visible', async () => {
    let isolatedCapabilities: typeof import('@/services/general/localeCapabilities') | undefined;

    vi.resetModules();
    vi.doMock('@/services/referenceResources/resolver', () => ({
      resolveReferenceResource: (resourceId: string, requestedLanguage: string) =>
        resourceId === 'cpc'
          ? {
              status: 'development-base',
              resourceId,
              requestedLanguage,
              resolvedLanguage: 'en',
              usedFallback: true,
              ownerIssue: '#634',
              diagnostic: 'Development fallback fixture.',
            }
          : {
              status: 'native',
              resourceId,
              requestedLanguage,
              resolvedLanguage: requestedLanguage,
              usedFallback: false,
              deliveryStatus: 'legacy-unverified',
            },
    }));

    try {
      isolatedCapabilities = await import('@/services/general/localeCapabilities');
    } finally {
      vi.doUnmock('@/services/referenceResources/resolver');
      vi.resetModules();
    }

    const english = isolatedCapabilities?.getLocaleCapability('en-US');
    expect(english?.referenceResources.find(({ resourceId }) => resourceId === 'cpc')).toEqual(
      expect.objectContaining({
        status: 'development-base',
        deliveryStatus: undefined,
        ownerIssue: '#634',
      }),
    );
    expect(
      english?.referenceResources
        .filter(({ resourceId }) => resourceId !== 'cpc')
        .every(
          ({ deliveryStatus, ownerIssue }) =>
            deliveryStatus === 'legacy-unverified' && ownerIssue === '#634',
        ),
    ).toBe(true);
  });

  it('fails closed when an app locale has no matching content capability', async () => {
    vi.resetModules();
    vi.doMock('@/services/general/contentLanguageRegistry', async () => {
      const actual = await vi.importActual<
        typeof import('@/services/general/contentLanguageRegistry')
      >('@/services/general/contentLanguageRegistry');
      return {
        ...actual,
        getContentLanguageDefinition: () => undefined,
      };
    });

    try {
      await expect(import('@/services/general/localeCapabilities')).rejects.toThrow(
        'references unknown content language',
      );
    } finally {
      vi.doUnmock('@/services/general/contentLanguageRegistry');
      vi.resetModules();
    }
  });

  it('does not invent a row for an unregistered locale', () => {
    expect(getLocaleCapability('es-ES')).toBeUndefined();
  });

  it('supports a future UI locale with an explicitly declared content fallback', () => {
    const futureLocale = {
      ...LOCALE_REGISTRY[1],
      canonicalLocale: 'es-ES',
      languageCode: 'es',
      contentCapability: {
        status: 'declared-fallback',
        contentLanguage: 'en',
      },
    } as any;

    expect(buildLocaleCapabilityRow(futureLocale)).toEqual(
      expect.objectContaining({
        appLocale: 'es-ES',
        contentLanguage: 'en',
        contentReading: 'declared-fallback',
        contentAuthoring: 'unsupported',
      }),
    );
  });

  it('keeps an explicitly unsupported future content boundary unsupported', () => {
    const futureLocale = {
      ...LOCALE_REGISTRY[1],
      canonicalLocale: 'es-ES',
      languageCode: 'es',
      contentCapability: { status: 'unsupported' },
    } as any;

    expect(buildLocaleCapabilityRow(futureLocale)).toEqual({
      appLocale: 'es-ES',
      uiCatalog: 'native',
      contentReading: 'unsupported',
      contentAuthoring: 'unsupported',
      serviceQuery: { status: 'unsupported', disclosure: 'none' },
      referenceResources: [],
    });
  });

  it('fails closed when a future UI locale omits or misdeclares its content capability', () => {
    const baseFutureLocale = {
      ...LOCALE_REGISTRY[1],
      canonicalLocale: 'es-ES',
      languageCode: 'es',
    };

    expect(() =>
      buildLocaleCapabilityRow({
        ...baseFutureLocale,
        contentCapability: undefined,
      } as any),
    ).toThrow('has no declared content capability');
    expect(() =>
      buildLocaleCapabilityRow({
        ...baseFutureLocale,
        contentCapability: {
          status: 'native',
          contentLanguage: 'es',
        },
      } as any),
    ).toThrow('references unknown content language es');
    expect(() =>
      buildLocaleCapabilityRow({
        ...baseFutureLocale,
        contentCapability: {
          status: 'unsupported',
          contentLanguage: 'en',
        },
      } as any),
    ).toThrow('cannot name a content language when typed content is unsupported');
  });

  it.each([
    {
      expected: 'native',
      fixture: { languageCode: 'de', reading: { enabled: true, priority: ['de', 'en'] } },
    },
    {
      expected: 'declared-fallback',
      fixture: { languageCode: 'de', reading: { enabled: true, priority: ['en'] } },
    },
    {
      expected: 'unsupported',
      fixture: { languageCode: 'de', reading: { enabled: false, priority: [] } },
    },
  ] as const)(
    'derives $expected content-reading capability from a registry fixture',
    ({ expected, fixture }) => {
      expect(getContentReadingCapabilityStatus(fixture)).toBe(expected);
    },
  );
});
