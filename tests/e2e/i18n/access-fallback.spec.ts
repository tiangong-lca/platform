import { expect, test, type Browser, type Page } from './fixtures';

import {
  DEFAULT_BROWSER_APP_LOCALE,
  LOCALE_REGISTRY,
  type LocaleRegistryEntry,
} from '../../../src/services/general/localeRegistry';
import { LOGIN_PATH } from '../../../src/services/general/publicRoutePolicy';
import {
  MANUAL_LOCALE_STORAGE_KEY,
  UMI_LOCALE_STORAGE_KEY,
} from '../../../src/services/general/runtimeLocale';
import {
  annotateEvidence,
  findRouteAssertion,
  flattenExecutableRouteAssertions,
  getLocaleMessage,
  readStoredAppLocale,
  routeToCandidateUrl,
  type ExecutableRouteAssertion,
} from './contracts';
import { waitForRenderedLoginControl } from './login-route-readiness';
import { installVerifiedProductionReadOnlyGuard } from './production-backend-target';
import {
  assertNoBlockedProductionRequests,
  type ProductionRequestGuard,
} from './production-request-guard';
import {
  assertSemanticBackendSimulatorClosed,
  installSemanticBackendSimulator,
  type SemanticBackendSimulator,
} from './semantic-backend-simulator';

const LOGIN_ASSERTION = findRouteAssertion(LOGIN_PATH);
const ANONYMOUS_PROTECTED_ASSERTIONS = flattenExecutableRouteAssertions().filter(
  ({ target }) => target.kind !== 'declared-static-fallback' && target.session === 'authenticated',
);

if (ANONYMOUS_PROTECTED_ASSERTIONS.length === 0) {
  throw new Error('The route contract must expose at least one authenticated route.');
}

async function installAnonymousBackendGuard(
  context: Parameters<typeof installSemanticBackendSimulator>[0],
): Promise<ProductionRequestGuard | SemanticBackendSimulator> {
  return process.env.E2E_QUALIFICATION === 'true'
    ? installSemanticBackendSimulator(context, 'anonymous')
    : (await installVerifiedProductionReadOnlyGuard(context)).guard;
}

function assertAnonymousBackendGuardClosed(
  guard: ProductionRequestGuard | SemanticBackendSimulator,
): void {
  if ('externalRequests' in guard && 'productionWrites' in guard) {
    assertSemanticBackendSimulatorClosed(guard);
  } else {
    assertNoBlockedProductionRequests(guard);
  }
}

function assertionMessageIds(assertion: ExecutableRouteAssertion): readonly string[] {
  const { target } = assertion;
  if (target.kind === 'declared-static-fallback') {
    return [];
  }
  return [
    ...new Set([
      ...(target.kind === 'role-boundary' ? target.boundary.messageIds : target.visible.messageIds),
      ...assertion.pageOwnedMessageIds,
    ]),
  ];
}

const [LOGIN_MESSAGE_ID] = assertionMessageIds(LOGIN_ASSERTION);
if (!LOGIN_MESSAGE_ID) {
  throw new Error('The canonical login assertion must own a localized visible message.');
}

function loginUrl(baseURL: string): string {
  const url = new URL(baseURL);
  url.hash = LOGIN_PATH;
  return url.toString();
}

function currentHashPath(page: Page): string {
  return new URL(page.url()).hash.slice(1).split('?')[0];
}

async function expectLocalizedLoginContent(
  page: Page,
  localeDefinition: LocaleRegistryEntry,
): Promise<void> {
  await expect(
    page.getByRole('button', {
      name: getLocaleMessage(localeDefinition.canonicalLocale, LOGIN_MESSAGE_ID),
      exact: true,
    }),
  ).toBeVisible();
}

async function expectLocalizedLogin(
  page: Page,
  localeDefinition: LocaleRegistryEntry,
): Promise<void> {
  await waitForRenderedLoginControl(page);
  await expectLocalizedLoginContent(page, localeDefinition);
}

async function selectLoginLocale(
  page: Page,
  localeDefinition: LocaleRegistryEntry,
  persist = true,
): Promise<void> {
  const languageControl = await waitForRenderedLoginControl(page);
  await languageControl.click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem').filter({ hasText: localeDefinition.nativeLabel }).press('Enter');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expectLocalizedLogin(page, localeDefinition);
  if (persist) {
    await expect.poll(() => readStoredAppLocale(page)).toBe(localeDefinition.canonicalLocale);
  }
}

function materializeLegacyAlias(localeDefinition: LocaleRegistryEntry): string {
  const aliasPattern = localeDefinition.aliases.find((alias) => /[_@.]/u.test(alias));
  if (!aliasPattern) {
    throw new Error(`${localeDefinition.canonicalLocale} has no registry-declared legacy alias.`);
  }
  const region =
    localeDefinition.canonicalLocale.split('-').slice(1).join('-') || localeDefinition.languageCode;
  return aliasPattern.replace(/\*/gu, region);
}

async function newContextWithStoredLocale(browser: Browser, baseURL: string, storedLocale: string) {
  const context = await browser.newContext({
    baseURL,
    locale: DEFAULT_BROWSER_APP_LOCALE,
    serviceWorkers: 'block',
  });
  await context.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
    key: UMI_LOCALE_STORAGE_KEY,
    value: storedLocale,
  });
  return context;
}

test('anonymous protected routes fail closed to the canonical localized login', async ({
  baseURL,
  browser,
}, testInfo) => {
  test.setTimeout(10 * 60_000);
  for (const assertion of ANONYMOUS_PROTECTED_ASSERTIONS) {
    annotateEvidence(testInfo, assertion, 'anonymous-protection');
  }
  expect(baseURL).toBeTruthy();

  for (const localeDefinition of LOCALE_REGISTRY) {
    const context = await browser.newContext({
      baseURL: baseURL!,
      locale: localeDefinition.canonicalLocale,
      serviceWorkers: 'block',
    });
    const productionRequestGuard = await installAnonymousBackendGuard(context);
    const page = await context.newPage();
    try {
      for (const assertion of ANONYMOUS_PROTECTED_ASSERTIONS) {
        await test.step(`${localeDefinition.canonicalLocale}: ${assertion.route} -> ${LOGIN_PATH}`, async () => {
          await page.goto(routeToCandidateUrl(baseURL!, assertion.route), {
            waitUntil: 'domcontentloaded',
          });
          await expect.poll(() => currentHashPath(page)).toBe(LOGIN_PATH);
          await expectLocalizedLogin(page, localeDefinition);
          await expect(page.locator('.tg-global-header-avatar-trigger')).toHaveCount(0);
          await expect(page.getByTestId('access-denied')).toHaveCount(0);

          // Login now labels its form fields. For example the contact
          // catalog's Email heading may also occur as the login email label.
          await expect(page.locator('#main-content, [data-slot="data-table"]')).toHaveCount(0);
          for (const messageId of assertionMessageIds(assertion)) {
            await expect(
              page.locator('body :not(form, form *)').and(
                page.getByText(getLocaleMessage(localeDefinition.canonicalLocale, messageId), {
                  exact: true,
                }),
              ),
            ).toHaveCount(0);
          }
        });
      }
    } finally {
      await context.close();
      assertAnonymousBackendGuardClosed(productionRequestGuard);
    }
  }
});

test('browser locale preference selects every registry locale on first render', async ({
  baseURL,
  browser,
}, testInfo) => {
  annotateEvidence(testInfo, LOGIN_ASSERTION, 'locale-fallback-refresh');
  expect(baseURL).toBeTruthy();

  for (const localeDefinition of LOCALE_REGISTRY) {
    const context = await browser.newContext({
      baseURL: baseURL!,
      locale: localeDefinition.canonicalLocale,
      serviceWorkers: 'block',
    });
    const productionRequestGuard = await installAnonymousBackendGuard(context);
    const page = await context.newPage();
    try {
      await page.goto(loginUrl(baseURL!), { waitUntil: 'domcontentloaded' });
      await expectLocalizedLogin(page, localeDefinition);
      expect(await readStoredAppLocale(page)).toBeNull();
      expect(
        await page.evaluate((key) => localStorage.getItem(key), UMI_LOCALE_STORAGE_KEY),
      ).toBeNull();
    } finally {
      await context.close();
      assertAnonymousBackendGuardClosed(productionRequestGuard);
    }
  }

  const context = await browser.newContext({ baseURL: baseURL!, serviceWorkers: 'block' });
  const guard = await installAnonymousBackendGuard(context);
  await context.addInitScript(() => {
    const changed = new URL(window.location.href).searchParams.has('codex-browser-language-change');
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      get: () => (changed ? ['es-ES', 'de-AT', 'fr-CA'] : ['es-ES', 'fr-CA', 'de-AT']),
    });
    Object.defineProperty(window.navigator, 'language', {
      configurable: true,
      get: () => 'en-GB',
    });
  });
  const page = await context.newPage();
  try {
    await page.goto(loginUrl(baseURL!), { waitUntil: 'domcontentloaded' });
    await expectLocalizedLogin(
      page,
      LOCALE_REGISTRY.find(({ languageCode }) => languageCode === 'fr')!,
    );
    const changedUrl = new URL(loginUrl(baseURL!));
    changedUrl.searchParams.set('codex-browser-language-change', '1');
    await page.goto(changedUrl.toString(), { waitUntil: 'domcontentloaded' });
    await expectLocalizedLogin(
      page,
      LOCALE_REGISTRY.find(({ languageCode }) => languageCode === 'de')!,
    );
    expect(await readStoredAppLocale(page)).toBeNull();
    expect(
      await page.evaluate((key) => localStorage.getItem(key), UMI_LOCALE_STORAGE_KEY),
    ).toBeNull();
  } finally {
    await context.close();
    assertAnonymousBackendGuardClosed(guard);
  }
});

test('legacy locale aliases migrate and an invalid stored locale uses the registry default', async ({
  baseURL,
  browser,
}, testInfo) => {
  annotateEvidence(testInfo, LOGIN_ASSERTION, 'locale-fallback-refresh');
  expect(baseURL).toBeTruthy();

  for (const localeDefinition of LOCALE_REGISTRY) {
    const legacyAlias = materializeLegacyAlias(localeDefinition);
    expect(legacyAlias).not.toBe(localeDefinition.canonicalLocale);
    const context = await newContextWithStoredLocale(browser, baseURL!, legacyAlias);
    const productionRequestGuard = await installAnonymousBackendGuard(context);
    const page = await context.newPage();
    try {
      await page.goto(loginUrl(baseURL!), { waitUntil: 'domcontentloaded' });
      await expectLocalizedLogin(page, localeDefinition);
      expect(await readStoredAppLocale(page)).toBeNull();
      expect(await page.evaluate((key) => localStorage.getItem(key), UMI_LOCALE_STORAGE_KEY)).toBe(
        localeDefinition.canonicalLocale,
      );
    } finally {
      await context.close();
      assertAnonymousBackendGuardClosed(productionRequestGuard);
    }
  }

  const defaultDefinition = LOCALE_REGISTRY.find(
    ({ canonicalLocale }) => canonicalLocale === DEFAULT_BROWSER_APP_LOCALE,
  );
  expect(defaultDefinition).toBeDefined();
  const invalidLocale = `${LOCALE_REGISTRY.map(({ canonicalLocale }) => canonicalLocale).join('.')}.invalid`;
  const context = await browser.newContext({ baseURL: baseURL!, serviceWorkers: 'block' });
  const productionRequestGuard = await installAnonymousBackendGuard(context);
  await context.addInitScript(
    ({ key, value }) => {
      window.localStorage.setItem(key, value);
      Object.defineProperty(window.navigator, 'language', {
        configurable: true,
        get: () => value,
      });
      Object.defineProperty(window.navigator, 'languages', {
        configurable: true,
        get: () => [value],
      });
    },
    { key: UMI_LOCALE_STORAGE_KEY, value: invalidLocale },
  );
  const page = await context.newPage();
  try {
    await page.goto(loginUrl(baseURL!), { waitUntil: 'domcontentloaded' });
    await expect.poll(() => readStoredAppLocale(page)).toBeNull();
    await expectLocalizedLoginContent(page, defaultDefinition!);
  } finally {
    await context.close();
    assertAnonymousBackendGuardClosed(productionRequestGuard);
  }
});

test('refresh preserves the login URL state and every selected registry locale', async ({
  baseURL,
  page,
}, testInfo) => {
  annotateEvidence(testInfo, LOGIN_ASSERTION, 'locale-fallback-refresh');
  expect(baseURL).toBeTruthy();
  const url = new URL(baseURL!);
  url.searchParams.set('codex-e2e-query', 'preserved');
  url.hash = `${LOGIN_PATH}?codex-e2e-hash=preserved`;
  const expectedSearch = url.search;
  const expectedHash = url.hash;

  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  for (const localeDefinition of LOCALE_REGISTRY) {
    await selectLoginLocale(page, localeDefinition);
    expect(new URL(page.url()).search).toBe(expectedSearch);
    expect(new URL(page.url()).hash).toBe(expectedHash);

    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(new URL(page.url()).search).toBe(expectedSearch);
    expect(new URL(page.url()).hash).toBe(expectedHash);
    await expectLocalizedLogin(page, localeDefinition);
    expect(await readStoredAppLocale(page)).toBe(localeDefinition.canonicalLocale);
  }

  await page.addInitScript((key) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (storageKey, value) {
      if (storageKey === key) throw new DOMException('Storage denied', 'SecurityError');
      return setItem.call(this, storageKey, value);
    };
  }, MANUAL_LOCALE_STORAGE_KEY);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const lastLocale = LOCALE_REGISTRY[LOCALE_REGISTRY.length - 1]!;
  const nextLocale = LOCALE_REGISTRY.find(
    ({ canonicalLocale }) => canonicalLocale !== lastLocale.canonicalLocale,
  )!;
  await page.evaluate(() => {
    (window as Window & { codexLanguageDocument?: string }).codexLanguageDocument = 'same-document';
  });
  await selectLoginLocale(page, nextLocale, false);
  expect(
    await page.evaluate(
      () => (window as Window & { codexLanguageDocument?: string }).codexLanguageDocument,
    ),
  ).toBe('same-document');
  expect(await readStoredAppLocale(page)).toBe(lastLocale.canonicalLocale);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expectLocalizedLogin(page, lastLocale);

  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('Storage denied', 'SecurityError');
      },
    });
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const browserLocale = LOCALE_REGISTRY.find(
    ({ canonicalLocale }) => canonicalLocale === DEFAULT_BROWSER_APP_LOCALE,
  )!;
  await expectLocalizedLogin(page, browserLocale);
  await selectLoginLocale(page, nextLocale, false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expectLocalizedLogin(page, browserLocale);
});
