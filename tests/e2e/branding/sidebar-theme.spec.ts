import { test, expect, type Locator, type Page, type TestInfo } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { getLocaleMessage } from '../i18n/contracts';
import { installDatasetListFixture } from '../dataset-lists/fixture';
import { captureReadableTooltip } from '../dataset-lists/tooltip-readability';

test.use({ semanticPersona: 'data_product_manager' });
test.skip(
  process.env.E2E_BRAND !== 'atlas' || process.env.E2E_QUALIFICATION !== 'true',
  'Atlas navigation proof requires the compiled Atlas bundle and closed semantic backend.',
);

const palettes = {
  light: {
    background: 'rgb(238, 237, 230)',
    selectedBackground: 'rgb(243, 241, 236)',
    hoverBackground: 'rgb(228, 225, 214)',
    contentBackground: 'rgb(247, 245, 239)',
    containerBackground: 'rgb(255, 254, 250)',
  },
  dark: {
    background: 'rgb(16, 35, 55)',
    selectedBackground: 'rgb(59, 46, 11)',
    hoverBackground: 'rgb(26, 48, 71)',
    contentBackground: 'rgb(8, 26, 43)',
    containerBackground: 'rgb(16, 35, 55)',
  },
} as const;
type Mode = keyof typeof palettes;
const message = (id: string) => getLocaleMessage('en-US', id);

async function insideViewport(locator: Locator) {
  await expect(locator).toBeVisible();
  await expect
    .poll(() =>
      locator.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return (
          box.width > 0 &&
          box.height > 0 &&
          box.left >= -1 &&
          box.top >= -1 &&
          box.right <= innerWidth + 1 &&
          box.bottom <= innerHeight + 1
        );
      }),
    )
    .toBe(true);
}

async function noOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
}

async function settled(locator: Locator) {
  await expect
    .poll(() =>
      locator.evaluate((element) =>
        element
          .getAnimations({ subtree: true })
          .every((animation) => !animation.pending && animation.playState !== 'running'),
      ),
    )
    .toBe(true);
}

// Measure the rendered foreground against composited ancestor backgrounds, including
// icon opacity. A nominal CSS color alone cannot prove that a tool remains readable.
async function readable(locator: Locator, minimum = 4.5, foregroundProperty = 'color') {
  // Popups and drawers fade through low-opacity frames. Measure their settled
  // presentation, including animation on ancestors of the text/icon itself.
  await expect
    .poll(() =>
      locator.evaluate((element) => {
        for (let node: Element | null = element; node; node = node.parentElement) {
          if (
            node
              .getAnimations()
              .some((animation) => animation.pending || animation.playState === 'running')
          )
            return false;
        }
        return true;
      }),
    )
    .toBe(true);
  const measure = () =>
    locator.evaluate((element, property) => {
      const parse = (color: string) => {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d')!;
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const values = [...context.getImageData(0, 0, 1, 1).data];
        return [values[0], values[1], values[2], values[3] / 255];
      };
      const over = (front: number[], back: number[]) => {
        const alpha = front[3] + back[3] * (1 - front[3]);
        return [
          ...front
            .slice(0, 3)
            .map((value, index) =>
              alpha ? (value * front[3] + back[index] * back[3] * (1 - front[3])) / alpha : 0,
            ),
          alpha,
        ];
      };
      let background = [0, 0, 0, 0];
      let opacity = 1;
      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        background = over(background, parse(style.backgroundColor));
        opacity *= Number(style.opacity);
      }
      background = over(background, [255, 255, 255, 1]);
      const foreground = parse(getComputedStyle(element).getPropertyValue(property));
      foreground[3] *= opacity;
      const rendered = over(foreground, background);
      const luminance = (color: number[]) =>
        color.slice(0, 3).reduce((sum, value, index) => {
          const normalized = value / 255;
          const linear =
            normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
          return sum + linear * [0.2126, 0.7152, 0.0722][index];
        }, 0);
      const values = [luminance(rendered), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    }, foregroundProperty);
  await expect
    .poll(measure, { message: `Rendered contrast for ${await locator.getAttribute('aria-label')}` })
    .toBeGreaterThanOrEqual(minimum);
}

async function capture(page: Page, panel: Locator, testInfo: TestInfo, name: string) {
  await settled(panel);
  await expect(page.getByText('Login successful!', { exact: true })).toHaveCount(0);
  await noOverflow(page);
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: false });
}

function themeToggle(scope: Page | Locator) {
  return scope.getByRole('button', { name: message('pages.theme.toggleDarkMode'), exact: true });
}

async function expectGlobalContentMode(page: Page, mode: Mode) {
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    palettes[mode].contentBackground,
  );
  await expect(page.locator('[data-slot="table-frame"]').first()).toHaveCSS(
    'background-color',
    palettes[mode].containerBackground,
  );
}
function supportingGroup(sidebar: Locator) {
  return sidebar.getByRole('button', { name: message('menu.supportingData'), exact: true });
}
async function applyMode(page: Page, mode: Mode) {
  const toggle = themeToggle(page);
  if (mode === 'dark') await toggle.click();
  await expect(toggle.locator(`svg.lucide-${mode === 'dark' ? 'sun' : 'moon'}`)).toBeVisible();
  if (mode === 'dark') {
    await expect.poll(() => page.evaluate(() => localStorage.getItem('isDarkMode'))).toBe('true');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(themeToggle(page).locator('svg.lucide-sun')).toBeVisible();
  }
}
async function focusVisible(page: Page, control: Locator) {
  await page.keyboard.press('Tab');
  await control.focus();
  await expect(control).toBeFocused();
  await expect
    .poll(() => control.evaluate((element) => element.matches(':focus-visible')))
    .toBe(true);
  await expect
    .poll(() => control.evaluate((element) => getComputedStyle(element).boxShadow))
    .not.toBe('none');
  await readable(control, 3, '--tw-ring-color');
}
for (const mode of ['light', 'dark'] as const) {
  for (const width of [1440, 1024]) {
    test(`Atlas ${mode} split navigation preserves menus and header controls at ${width}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 960 });
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await installDatasetListFixture(page);
      await signInViaUi(page);
      await applyMode(page, mode);
      await page.goto('/#/tgdata/processes');
      const palette = palettes[mode];
      const sidebar = page.locator('aside');
      const header = page.getByTestId('pro-layout-global-header');
      const collapse = sidebar.locator('button[aria-controls="dataset-sidebar"]');
      const table = page.locator('[data-slot="data-table"]').first();
      await expect(table.locator('tbody > tr')).toHaveCount(50);
      await expect(sidebar).toHaveCSS('background-color', palette.background);
      await expect(header).toHaveCSS('background-color', 'rgb(6, 22, 41)');
      await expectGlobalContentMode(page, mode);
      await expect(header.locator('nav')).toBeVisible();
      await expect(sidebar.locator('a[href="#/mydata/models"]')).toHaveCount(0);
      const selected = sidebar.locator('a[href="#/tgdata/processes"]');
      const flow = sidebar.locator('a[href="#/tgdata/flows"]');
      await expect(selected).toHaveAttribute('aria-current', 'page');
      await expect(selected).toHaveCSS('background-color', palette.selectedBackground);
      await readable(selected);
      await readable(flow);
      await flow.hover();
      await expect(flow).toHaveCSS('background-color', palette.hoverBackground);
      await readable(flow);
      await capture(page, sidebar, testInfo, `${mode}-${width}-object-hover`);
      await page.mouse.move(width - 2, 2, { steps: 8 });
      const avatar = header.locator('.tg-global-header-avatar-trigger');
      await insideViewport(avatar);
      await expect(avatar).toHaveAttribute('aria-label', /\S/u);
      await readable(avatar.locator('svg'), 3);
      if (width === 1440) await readable(avatar.locator('span'));
      const tools = header.locator('button').filter({ visible: true });
      expect(await tools.count()).toBeGreaterThanOrEqual(5);
      for (const tool of await tools.all()) {
        await insideViewport(tool);
        await expect(tool.locator('svg').first()).toBeVisible();
        await readable(tool.locator('svg').first(), 3);
        await focusVisible(page, tool);
      }
      await page.mouse.move(width - 2, 2, { steps: 8 });
      await focusVisible(page, avatar);
      await capture(page, header, testInfo, `${mode}-${width}-header-account-focus`);
      await avatar.blur();
      await expect(supportingGroup(sidebar)).toHaveAttribute('aria-expanded', 'true');
      await sidebar.locator('a[href="#/tgdata/sources"]').click();
      await expect(page).toHaveURL(/#\/tgdata\/sources$/);
      await expect(
        page
          .locator('main')
          .getByRole('heading', { name: message('menu.tgdata.sources'), exact: true }),
      ).toBeVisible();
      await expect(table.locator('tbody > tr')).toHaveCount(50);
      await expect(table).toBeVisible();
      const expandedWidth = (await table.boundingBox())!.width;
      await focusVisible(page, collapse);
      await collapse.press('Enter');
      await expect(collapse).toHaveAttribute('aria-expanded', 'false');
      await expect(collapse).toBeFocused();
      await expect
        .poll(async () => (await table.boundingBox())!.width - expandedWidth)
        .toBeGreaterThan(100);
      const compactSource = sidebar.locator('a[href="#/tgdata/sources"]');
      await expect(compactSource).toBeVisible();
      await expect(compactSource.locator('svg')).toBeVisible();
      await compactSource.hover();
      const label = await captureReadableTooltip(page, message('menu.tgdata.sources'));
      await testInfo.attach(`${mode}-${width}-supporting-label`, {
        body: label.screenshot,
        contentType: 'image/png',
      });
      await readable(compactSource, 3);
      await page.mouse.move(width - 2, 2, { steps: 8 });
      await collapse.focus();
      await collapse.press('Space');
      await expect(collapse).toHaveAttribute('aria-expanded', 'true');
      await expect
        .poll(async () => Math.abs((await table.boundingBox())!.width - expandedWidth))
        .toBeLessThanOrEqual(1);
      if (width === 1440) {
        const toggle = themeToggle(header);
        const help = header.locator(`button[aria-label="${message('layout.user.link.help')}"]`);
        await help.hover();
        await readable(help.locator('svg'), 3);
        await page.mouse.down();
        await expect.poll(() => help.evaluate((element) => element.matches(':active'))).toBe(true);
        await readable(help.locator('svg'), 3);
        await capture(page, header, testInfo, `${mode}-header-tool-active`);
        await page.mouse.move(width - 2, 2, { steps: 8 });
        await page.mouse.up();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toBeHidden();
        await toggle.hover();
        const tooltip = await captureReadableTooltip(page, message('pages.theme.toggleDarkMode'));
        await testInfo.attach(`${mode}-header-tool-tooltip`, {
          body: tooltip.screenshot,
          contentType: 'image/png',
        });
        await page.mouse.move(width - 2, 2, { steps: 8 });
        for (const [name, trigger] of [
          ['help', help],
          ['language', header.locator('.tg-global-language-selector')],
          ['account', avatar],
        ] as const) {
          await trigger.click();
          const menu = page.getByRole('menu').filter({ visible: true });
          await insideViewport(menu);
          await readable(menu.getByRole('menuitem').first());
          await capture(page, menu, testInfo, `${mode}-${name}-dropdown`);
          await page.keyboard.press('Escape');
          await page.mouse.move(width - 2, 2, { steps: 8 });
          await expect(menu).toBeHidden();
        }
        await toggle.click();
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem('isDarkMode')))
          .toBe(String(mode !== 'dark'));
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expectGlobalContentMode(page, mode === 'dark' ? 'light' : 'dark');
        await themeToggle(header).click();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expectGlobalContentMode(page, mode);
        await expect(sidebar).toHaveCSS('background-color', palette.background);
      }
      expect(errors).toEqual([]);
    });
  }
  test(`Atlas ${mode} mobile drawer keeps theme, navigation and tools readable`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    await installDatasetListFixture(page);
    await signInViaUi(page);
    await applyMode(page, mode);
    await page.goto('/#/tgdata/processes');
    await page.setViewportSize({ width: 390, height: 844 });
    await expectGlobalContentMode(page, mode);
    const mobileTrigger = page.locator('.tg-pro-layout-mobile-menu-action');
    await insideViewport(mobileTrigger);
    const header = page.getByTestId('pro-layout-global-header');
    await expect(header).toHaveCSS('background-color', 'rgb(6, 22, 41)');
    const avatar = header.locator('.tg-global-header-avatar-trigger');
    await insideViewport(avatar);
    await expect(avatar).toHaveAttribute('aria-label', /\S/u);
    await readable(avatar.locator('svg'), 3);
    const controls = header.locator('button').filter({ visible: true });
    expect(await controls.count()).toBeGreaterThanOrEqual(6);
    for (const control of await controls.all()) {
      await insideViewport(control);
      await readable(control.locator('svg').first(), 3);
      await focusVisible(page, control);
    }
    await page.mouse.move(389, 1, { steps: 8 });
    await capture(page, header, testInfo, `${mode}-390-mobile-header`);
    await focusVisible(page, mobileTrigger);
    await mobileTrigger.press('Enter');
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await readable(drawer.locator('a[aria-current="page"][href="#/tgdata/processes"]'));
    await expect(drawer.locator('a[aria-current="page"][href="#/tgdata/processes"]')).toHaveCSS(
      'background-color',
      palettes[mode].selectedBackground,
    );
    await capture(page, drawer, testInfo, `${mode}-390-mobile-drawer`);
    await drawer.locator('a[href="#/tgdata/flows"]').click();
    await expect(page).toHaveURL(/#\/tgdata\/flows$/);
    await expect(drawer).toBeHidden();
    await mobileTrigger.click();
    await expect(drawer.locator('a[aria-current="page"][href="#/tgdata/flows"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await insideViewport(mobileTrigger);
    await noOverflow(page);
  });
}
