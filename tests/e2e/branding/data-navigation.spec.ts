import { test, expect, type Locator, type Page } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { getLocaleMessage, selectAppLocaleThroughUi } from '../i18n/contracts';
import { installDatasetListFixture, TEAM_ID, USER_ID } from '../dataset-lists/fixture';
import { LOCALE_REGISTRY } from '../../../src/services/general/localeRegistry';

const brand = process.env.E2E_BRAND;
const message = (id: string) => getLocaleMessage('en-US', id);
const scopes = ['tgdata', 'codata', 'mydata', 'tedata'] as const;
const supportingKinds = ['flowproperties', 'unitgroups', 'sources', 'contacts'] as const;
const supportingIcons = {
  sources: 'paperclip',
  contacts: 'users',
  flowproperties: 'sliders-horizontal',
  unitgroups: 'repeat-2',
};

test.skip(
  !brand || process.env.E2E_QUALIFICATION !== 'true',
  'Navigation proof requires an explicitly selected brand and the closed semantic backend.',
);

// Keep the data fixture's records while explicitly controlling this test's system role.
// The shared fixture otherwise always projects a data product manager membership.
async function installNavigationFixture(page: Page, systemRole?: 'admin' | 'data_product_manager') {
  await installDatasetListFixture(page);
  await page.route('**/rest/v1/rpc/qry_membership_get_mine', async (route) => {
    expect(new URL(route.request().url()).origin).toBe('https://semantic-harness.invalid');
    await route.fulfill({
      json: [
        ...(systemRole
          ? [
              {
                role: systemRole,
                user_id: USER_ID,
                team_id: '00000000-0000-0000-0000-000000000000',
              },
            ]
          : []),
        { role: 'member', user_id: USER_ID, team_id: TEAM_ID },
      ],
    });
  });
}

function topHeader(page: Page) {
  return page.getByTestId('pro-layout-global-header');
}
function sideMenu(page: Page) {
  return page.locator('aside').filter({ visible: true }).first();
}
function sidebarToggle(page: Page) {
  return sideMenu(page).locator('button[aria-controls="dataset-sidebar"]');
}
function supportingGroup(menu: Locator) {
  return menu.getByRole('button', { name: message('menu.supportingData'), exact: true });
}
function scopeLink(menu: Locator, scope: (typeof scopes)[number]) {
  return menu.getByRole('link', { name: message(`menu.${scope}`), exact: true });
}
async function expectSupportingIcons(menu: Locator, scope: string) {
  const links = menu.locator(
    supportingKinds.map((kind) => `a[href^="#/${scope}/${kind}"]`).join(', '),
  );
  await expect(links).toHaveCount(4);
  for (const [index, kind] of supportingKinds.entries()) {
    await expect(links.nth(index)).toHaveAttribute(
      'href',
      new RegExp(`^#/${scope}/${kind}(?:\\?|$)`),
    );
    const icon = menu.locator(`a[href^="#/${scope}/${kind}"] svg.lucide-${supportingIcons[kind]}`);
    await expect(icon).toHaveCount(1);
    await expect(icon).toBeVisible();
  }
}
async function clickTopScope(page: Page, scope: (typeof scopes)[number]) {
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  const link = scopeLink(topHeader(page), scope);
  await expect(link).toHaveCount(1);
  await expect(link).toHaveText(message(`menu.${scope}`));
  await link.scrollIntoViewIfNeeded();
  await link.click();
}
async function expectRoute(page: Page, path: string) {
  await expect.poll(() => new URL(page.url()).hash).toBe(`#${path}`);
}
async function expectSelectedObject(page: Page, path: string) {
  await expect(sideMenu(page).locator(`a[aria-current="page"][href="#${path}"]`)).toBeVisible();
}
async function noPageOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
}
async function expectNavigationGeometry(page: Page, collapsed: boolean, headerStart?: number) {
  const sidebar = sideMenu(page);
  const header = topHeader(page);
  await expect(sidebarToggle(page)).toHaveAttribute('aria-expanded', String(!collapsed));
  await expect(header.locator('.tg-global-header-logo img')).toBeVisible();
  await expect(header.locator('.tg-global-header-logo span')).toBeVisible();
  await expect
    .poll(async () => {
      const [side, content] = await Promise.all([
        sidebar.boundingBox(),
        page.locator('main').boundingBox(),
      ]);
      return side && content ? Math.abs(side.x + side.width - content.x) : Infinity;
    })
    .toBeLessThanOrEqual(2);
  if (headerStart !== undefined) {
    await expect
      .poll(async () => Math.abs((await header.locator('nav').boundingBox())!.x - headerStart))
      .toBeLessThanOrEqual(2);
  }
}
async function expectHeaderWithoutSidebar(page: Page) {
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(sidebarToggle(page)).toHaveCount(0);
  const header = topHeader(page);
  const logo = header.locator('.tg-global-header-logo');
  await expect(logo.locator('img')).toBeVisible();
  await expect(logo.locator('span')).toBeVisible();
  await expect
    .poll(async () => {
      const [brandBox, menuBox] = await Promise.all([
        logo.boundingBox(),
        header.locator('nav').boundingBox(),
      ]);
      return brandBox && menuBox ? Math.abs(menuBox.x - brandBox.x - brandBox.width) : Infinity;
    })
    .toBeLessThanOrEqual(9);
}
for (const width of [1440, 1024]) {
  test(`${brand} top scopes stay stable while sidebar collapse releases content space at ${width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 960 });
    await installNavigationFixture(page);
    await signInViaUi(page);
    await page.goto('/#/tgdata/processes');
    const header = topHeader(page);
    const sidebar = sideMenu(page);
    const collapse = sidebarToggle(page);
    const headerStart = (await header.locator('nav').boundingBox())!.x;
    await expectNavigationGeometry(page, false, headerStart);
    const expanded = (await sidebar.boundingBox())!.width;
    const contentWidth = (await page.locator('main').boundingBox())!.width;
    await collapse.click();
    await expectNavigationGeometry(page, true, headerStart);
    await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeLessThan(expanded - 2);
    await expect
      .poll(async () => (await page.locator('main').boundingBox())!.width - contentWidth)
      .toBeGreaterThan(100);
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`${brand}-${width}-header-alignment-collapsed.png`),
    });
    await clickTopScope(page, 'codata');
    await expectRoute(page, '/codata/processes');
    await expectNavigationGeometry(page, true, headerStart);
    await header
      .getByRole('button', { name: message('layout.user.link.help'), exact: true })
      .click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await collapse.click();
    await expectNavigationGeometry(page, false, headerStart);
    await expect
      .poll(async () => Math.abs((await sidebar.boundingBox())!.width - expanded))
      .toBeLessThanOrEqual(2);
    await noPageOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`${brand}-${width}-header-alignment.png`) });
    for (const route of ['/welcome', '/account']) {
      await page.goto(`/#${route}`);
      await expectRoute(page, route);
      await expect(page.locator('main h1')).toBeVisible();
      await expectHeaderWithoutSidebar(page);
      await header.locator('.tg-global-header-avatar-trigger').click();
      await expect(page.getByRole('menu')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu', { includeHidden: true })).toHaveCount(0);
      await noPageOverflow(page);
    }
  });
  test(`${brand} split navigation preserves object and browser history at ${width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 960 });
    await installNavigationFixture(page);
    await signInViaUi(page);
    await page.goto('/#/tgdata/flows');
    await expectSelectedObject(page, '/tgdata/flows');
    await expect(scopeLink(sideMenu(page), 'mydata')).toHaveCount(0);
    await clickTopScope(page, 'codata');
    await expectRoute(page, '/codata/flows');
    await expectSelectedObject(page, '/codata/flows');
    await clickTopScope(page, 'mydata');
    await expectRoute(page, '/mydata/flows');
    await expectSelectedObject(page, '/mydata/flows');
    await page.goBack();
    await expectRoute(page, '/codata/flows');
    await expectSelectedObject(page, '/codata/flows');
    await page.goForward();
    await expectRoute(page, '/mydata/flows');
    await expectSelectedObject(page, '/mydata/flows');
    await page.goto('/#/tedata/contacts');
    await expectSelectedObject(page, '/tedata/contacts');
    const group = supportingGroup(sideMenu(page));
    await expect(group).toBeVisible();
    await expect(group.locator('a')).toHaveCount(0);
    await expect(group.locator('svg.lucide-folder-kanban')).toBeVisible();
    await expect(sideMenu(page).locator('button[aria-expanded]')).toHaveCount(2);
    await expect(sidebarToggle(page)).toHaveCount(1);
    await expectSupportingIcons(sideMenu(page), 'tedata');
    await clickTopScope(page, 'tgdata');
    await expectRoute(page, '/tgdata/contacts');
    await expectSelectedObject(page, '/tgdata/contacts');
    await noPageOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`${brand}-${width}-split-navigation.png`) });
  });
  test(`${brand} team context restricts top scopes and reaches nested supporting data at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 960 });
    await installNavigationFixture(page, 'data_product_manager');
    await signInViaUi(page);
    await page.goto(`/#/tgdata/sources?tid=${TEAM_ID}`);
    for (const scope of ['mydata', 'tedata'] as const)
      await expect(scopeLink(topHeader(page), scope)).toHaveCount(0);
    for (const kind of supportingKinds)
      await expect(
        sideMenu(page).locator(`a[href="#/tgdata/${kind}?tid=${TEAM_ID}"]`),
      ).toBeVisible();
    await clickTopScope(page, 'codata');
    await expectRoute(page, `/codata/sources?tid=${TEAM_ID}`);
    await expectSelectedObject(page, `/codata/sources?tid=${TEAM_ID}`);
    await noPageOverflow(page);
  });
}
test(`${brand} supporting icons retain labels and destinations in the collapsed rail`, async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await installNavigationFixture(page);
  await signInViaUi(page);
  await page.goto('/#/tgdata/processes');
  const group = supportingGroup(sideMenu(page));
  await expectSupportingIcons(sideMenu(page), 'tgdata');
  await group.click();
  await expect(sideMenu(page).locator('a[href="#/tgdata/flowproperties"]')).toHaveCount(0);
  await sideMenu(page).locator('a[href="#/tgdata/flows"]').click();
  await expectRoute(page, '/tgdata/flows');
  await expect(sideMenu(page).locator('a[href="#/tgdata/flowproperties"]')).toHaveCount(0);
  await clickTopScope(page, 'codata');
  await expectRoute(page, '/codata/flows');
  await expectSupportingIcons(sideMenu(page), 'codata');
  await clickTopScope(page, 'tgdata');
  await expectRoute(page, '/tgdata/flows');
  await expectSupportingIcons(sideMenu(page), 'tgdata');
  const collapse = sidebarToggle(page);
  await collapse.click();
  await expect(collapse).toHaveAttribute('aria-expanded', 'false');
  await expectSupportingIcons(sideMenu(page), 'tgdata');
  await collapse.blur();
  await page.mouse.move(1438, 1, { steps: 8 });
  await expect(page.getByRole('tooltip').filter({ visible: true })).toHaveCount(0);
  for (const kind of supportingKinds) {
    const link = sideMenu(page).locator(`a[href="#/tgdata/${kind}"]`);
    await link.hover();
    const bounds = (await link.boundingBox())!;
    await page.mouse.move(bounds.x + bounds.width / 2 + 1, bounds.y + bounds.height / 2, {
      steps: 3,
    });
    await expect(page.getByRole('tooltip')).toHaveText(message(`menu.tgdata.${kind}`));
    await page.mouse.move(1438, 1, { steps: 8 });
    await expect(page.getByRole('tooltip').filter({ visible: true })).toHaveCount(0);
  }
  await sideMenu(page).locator('a[href="#/tgdata/sources"]').click();
  await expectRoute(page, '/tgdata/sources');
  await collapse.click();
  await expectSupportingIcons(sideMenu(page), 'tgdata');
  await noPageOverflow(page);
});
test(`${brand} reopening the sidebar reveals the current supporting item and remembers the width`, async ({
  page,
}) => {
  await page.setViewportSize({ width: 1145, height: 985 });
  await installNavigationFixture(page);
  await signInViaUi(page);
  await page.goto('/#/mydata/models');
  const sidebar = sideMenu(page);
  const toggle = sidebarToggle(page);
  const group = supportingGroup(sidebar);
  await expect(sidebar.getByRole('navigation')).toHaveAccessibleName(message('menu.mydata'));
  await group.click();
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await sidebar.locator('a[href="#/mydata/flowproperties"]').click();
  await expectRoute(page, '/mydata/flowproperties');
  await toggle.click();
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  await expectSelectedObject(page, '/mydata/flowproperties');
  await group.click();
  await expect(group).toHaveAttribute('aria-current', 'true');
  await toggle.click();
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expectSelectedObject(page, '/mydata/flowproperties');
  await toggle.click();
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expectSelectedObject(page, '/mydata/flowproperties');
  await noPageOverflow(page);
});

test(`${brand} mobile navigation keeps all scopes and supporting data keyboard reachable`, async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installNavigationFixture(page);
  await signInViaUi(page);
  await page.goto('/#/tgdata/processes');
  const trigger = page.locator('.tg-pro-layout-mobile-menu-action');
  await expect(trigger).toBeVisible();
  await expect(topHeader(page).locator('nav')).toBeHidden();
  await trigger.focus();
  await trigger.press('Enter');
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  for (const scope of scopes) await expect(scopeLink(drawer, scope)).toBeVisible();
  await scopeLink(drawer, 'mydata').press('Enter');
  await expectRoute(page, '/mydata/processes');
  await expect(drawer).toBeHidden();
  await trigger.click();
  await expectSupportingIcons(drawer, 'mydata');
  await expect(supportingGroup(drawer).locator('svg.lucide-folder-kanban')).toBeVisible();
  await drawer.locator('a[href="#/mydata/sources"]').press('Enter');
  await expectRoute(page, '/mydata/sources');
  await expect(drawer).toBeHidden();
  await trigger.click();
  await expect(drawer.locator('a[aria-current="page"][href="#/mydata/sources"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await noPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath(`${brand}-390-mobile-navigation.png`) });
  await page.goto(`/#/tgdata/contacts?tid=${TEAM_ID}`);
  await trigger.click();
  for (const scope of ['mydata', 'tedata'] as const)
    await expect(scopeLink(drawer, scope)).toHaveCount(0);
  await expect(
    drawer.locator(`a[aria-current="page"][href="#/tgdata/contacts?tid=${TEAM_ID}"]`),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});
for (const role of ['standard_user', 'data_product_manager', 'admin'] as const) {
  test(`${brand} navigation retains ${role} permissions and account tools`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    await installNavigationFixture(page, role === 'standard_user' ? undefined : role);
    await signInViaUi(page);
    await page.goto('/#/tgdata/processes');
    const header = topHeader(page);
    await expect(
      header.getByRole('link', { name: message('menu.dataProcessing'), exact: true }),
    ).toHaveCount(role === 'data_product_manager' ? 1 : 0);
    await expect(header.locator('a[href="#/dashboard/national-carbon"]')).toHaveCount(0);
    await header.locator('.tg-global-header-avatar-trigger').press('Enter');
    const account = page.getByRole('menu');
    await expect(
      account.getByRole('menuitem', { name: message('menu.account.center'), exact: true }),
    ).toBeVisible();
    await expect(
      account.getByRole('menuitem', { name: message('menu.account.team'), exact: true }),
    ).toBeVisible();
    await expect(
      account.getByRole('menuitem', { name: message('menu.manageSystem'), exact: true }),
    ).toHaveCount(role === 'admin' ? 1 : 0);
    await page.keyboard.press('Escape');
    if (role !== 'data_product_manager') {
      await page.goto('/#/data-processing');
      await expect(page.getByTestId('access-denied')).toBeVisible();
    }
  });
}
test(`${brand} anonymous data deep links still require login`, async ({ page }) => {
  await page.goto('/#/tgdata/processes');
  await expect.poll(() => new URL(page.url()).hash.split('?')[0]).toBe('#/user/login');
  expect(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('redirect')).toBe(
    '/tgdata/processes',
  );
  await expect(page.getByTestId('docs-capture-login-submit')).toBeVisible();
  await expect(page.locator('.tg-global-header-avatar-trigger')).toHaveCount(0);
  await expect(topHeader(page)).toHaveCount(0);
});
test(`${brand} split navigation follows the active language without changing the current route`, async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await installNavigationFixture(page);
  await signInViaUi(page);
  await page.goto('/#/tgdata/processes');
  await page.evaluate(() => {
    (window as any).__navigationDocumentMarker = 'retained';
  });
  for (const { canonicalLocale: locale } of LOCALE_REGISTRY) {
    await selectAppLocaleThroughUi(page, locale);
    await expectRoute(page, '/tgdata/processes');
    expect(await page.evaluate(() => (window as any).__navigationDocumentMarker)).toBe('retained');
    for (const scope of scopes)
      await expect(topHeader(page).locator(`a[href^="#/${scope}/"]`)).toHaveText(
        getLocaleMessage(locale, `menu.${scope}`),
      );
    const group = sideMenu(page).getByRole('button', {
      name: getLocaleMessage(locale, 'menu.supportingData'),
      exact: true,
    });
    await expect(group).toBeVisible();
    const source = sideMenu(page).locator('a[href="#/tgdata/sources"]');
    if (!(await source.isVisible())) await group.click();
    await expect(source).toHaveText(getLocaleMessage(locale, 'menu.tgdata.sources'));
    await noPageOverflow(page);
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`${brand}-${locale}-navigation.png`) });
  }
});
