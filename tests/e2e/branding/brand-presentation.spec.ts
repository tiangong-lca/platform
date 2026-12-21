import { test, expect } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { APP_LOCALES, getLocaleMessage, selectAppLocaleThroughUi } from '../i18n/contracts';
import { installDatasetListFixture } from '../dataset-lists/fixture';
import { resolveBrandProfile } from '../../../config/brandProfile';

const brand = process.env.E2E_BRAND;
const atlas = brand === 'atlas';
const profile = resolveBrandProfile(brand);

test.skip(
  !brand || process.env.E2E_QUALIFICATION !== 'true',
  'Brand proof requires an explicitly selected brand and the isolated semantic backend.',
);

test('brand login keeps localized identity, theme and mobile controls usable', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#/user/login');
  await expect(page.getByTestId('docs-capture-login-submit')).toBeVisible();
  if (atlas) await expect(page.getByTestId('atlas-introduction')).toBeVisible();
  else await expect(page.getByTestId('atlas-introduction')).toHaveCount(0);
  for (const locale of ['en-US', 'zh-CN', 'de-DE', 'fr-FR'] as const) {
    await selectAppLocaleThroughUi(page, locale);
    await expect(page).toHaveTitle(new RegExp(profile.title[locale]));
    if (atlas)
      await expect(page.getByTestId('atlas-introduction')).not.toContainText(/TianGong|天工/);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('login-dark-mode')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await page.getByTestId('login-dark-mode').click();
    await expect(page.getByTestId('docs-capture-login-submit')).toBeVisible();
    await page.getByTestId('login-dark-mode').click();
    await page.screenshot({
      path: testInfo.outputPath(`${brand}-${locale}-mobile.png`),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 960 });
  }
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.screenshot({ path: testInfo.outputPath(`${brand}-login.png`), fullPage: true });
  expect(errors).toEqual([]);
});

test('brand workspace preserves navigation and shared dataset surfaces', async ({
  page,
}, testInfo) => {
  await signInViaUi(page);
  if (atlas) {
    await expect(page.getByTestId('atlas-workspace')).toBeVisible();
    await expect(page.getByTestId('atlas-workspace-action')).toHaveCount(3);
    await expect(page.getByTestId('pro-layout-global-header')).toBeVisible();
  } else await expect(page.getByTestId('atlas-workspace')).toHaveCount(0);
  await expect(page.getByText('Login successful!', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath(`${brand}-workspace.png`), fullPage: true });
  if (atlas) {
    const darkToggle = page.getByTestId('app-shell-theme-toggle');
    await darkToggle.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.screenshot({
      path: testInfo.outputPath(`${brand}-workspace-dark.png`),
      fullPage: true,
    });
    await darkToggle.click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.mouse.move(0, 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`${brand}-workspace-mobile.png`),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 960 });
  }
  if (atlas)
    await page
      .locator(
        '[data-testid="atlas-workspace-action"][href="/mydata/processes"], [data-testid="atlas-workspace-action"][href="#/mydata/processes"]',
      )
      .click();
  else await page.goto('/#/mydata/processes');
  await expect(page.getByRole('table').first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath(`${brand}-table.png`), fullPage: true });
  await page.goto('/#/welcome');
  if (atlas) {
    await page.locator('button[data-testid="atlas-workspace-action"]').click();
    await expect(page.getByTestId('atlas-workspace')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`${brand}-guide.png`), fullPage: true });
  }
});

test('welcome shows primary tasks, the ecosystem link and four figures in every TianGong locale', async ({
  page,
}) => {
  await signInViaUi(page);
  await page.setViewportSize({ width: 375, height: 812 });
  for (const locale of APP_LOCALES) {
    await selectAppLocaleThroughUi(page, locale);
    await expect(
      page.getByRole('button', {
        name: getLocaleMessage(locale, 'pages.welcome.carbonFootprintGuide.entryLabel'),
        exact: true,
      }),
    ).toHaveCount(1);
    if (!atlas) {
      for (const path of ['/tgdata/processes', '/mydata/models/new']) {
        await expect(page.locator('main a[href="#' + path + '"]')).toBeInViewport({ ratio: 1 });
      }
      const ecosystem = page.getByRole('button', {
        name: getLocaleMessage(locale, 'pages.welcome.overview.actions.dataEcosystem'),
        exact: true,
      });
      await expect(ecosystem).toBeInViewport({ ratio: 1 });
      await expect(ecosystem.locator('[aria-live="polite"]')).toHaveText(/\d/);
      const overview = page.getByRole('region', {
        name: getLocaleMessage(locale, 'pages.welcome.overview.metrics.title'),
        exact: true,
      });
      const numbers = new Intl.NumberFormat(locale);
      const figures = overview.locator('dd');
      await expect(figures).toHaveText(
        [16694, 834, 5619, 311].map((value) => numbers.format(value)),
      );
      await expect(figures.last()).toBeVisible();
      await expect(overview.locator('details')).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

test('field names, column headers and form labels keep their hierarchy in both themes', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1366, height: 900 });
  for (const theme of ['light', 'dark']) {
    await page.goto('/#/tgdata/processes');
    const row = page.locator('main tbody tr[data-row-key]').first();
    await expect(row).toBeVisible();
    const html = page.locator('html');
    if ((await html.getAttribute('data-theme')) !== theme)
      await page.getByTestId('app-shell-theme-toggle').click();
    await expect(html).toHaveAttribute('data-theme', theme);
    const header = page.locator('main th').filter({ hasText: '名称' }).first();
    await expect(header).toHaveCSS('font-size', '14px');
    await expect(header).toHaveCSS('font-weight', '500');
    const name = row.locator('[data-slot="truncated-cell"]').first();
    const version = row.getByText('01.00.000', { exact: true });
    const updated = row.locator('td:nth-last-child(2) [data-slot="truncated-cell"]');
    const family = await name.evaluate((el) => getComputedStyle(el).fontFamily);
    for (const cell of [name, version, updated]) {
      await expect(cell).toHaveCSS('font-size', '14px');
      await expect(cell).toHaveCSS('font-weight', '400');
      await expect(cell).toHaveCSS('font-family', family);
    }
    await expect(version).toHaveCSS('border-width', '0px');
    await expect(version).toHaveCSS('font-variant-numeric', 'tabular-nums');
    await expect(updated).toHaveCSS('font-variant-numeric', 'tabular-nums');
    await row.getByRole('button', { name: '查看', exact: true }).click();
    const detail = page.locator('[data-slot=sheet-content]');
    const term = detail.locator('dt').first();
    const value = detail.locator('dd').first();
    await expect(term).toHaveText('基本名称');
    await expect(detail.locator('[data-slot=sheet-title]')).toHaveCSS('font-size', '18px');
    await expect(detail.locator('[data-slot=card-title]').first()).toHaveCSS('font-size', '16px');
    await expect(term).toHaveCSS('font-weight', '600');
    await expect(value).toHaveCSS('font-weight', '400');
    await expect(value).toHaveCSS('font-size', '14px');
    const foreground = await value.evaluate((el) => getComputedStyle(el).color);
    for (const width of [1366, 375]) {
      await page.setViewportSize({ width, height: 812 });
      await expect(term).toHaveCSS('color', foreground);
      await expect(term).toHaveCSS('font-size', '14px');
      const primary = detail.locator('[data-content-language]').first();
      await expect(primary).toHaveAttribute('lang', 'zh');
      await expect(primary.locator('span')).toHaveCount(1);
      await expect(primary.locator('span')).toHaveCSS('font-size', '14px');
      expect(
        await term.evaluate(
          (el) =>
            el.nextElementSibling!.getBoundingClientRect().top - el.getBoundingClientRect().bottom,
        ),
      ).toBeCloseTo(6, 0);
      expect(await detail.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/#/mydata/processes/new');
    const label = page.locator('main [data-slot=multi-lang-field] label').first();
    await expect(label).toHaveCSS('font-size', '14px');
    await expect(label).toHaveCSS('font-weight', '600');
    await expect(label).toHaveCSS('color', foreground);
  }
});
