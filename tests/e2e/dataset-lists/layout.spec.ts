import { test, expect, type Locator } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { selectAppLocaleThroughUi, getLocaleMessage } from '../i18n/contracts';
import {
  installDatasetListFixture,
  kinds,
  routeNames,
  datasetRow,
  LONG_PROCESS_NAME,
} from './fixture';

async function assertToolbarContained(root: Locator) {
  await expect
    .poll(async () =>
      root.evaluate((element) => {
        const container = element.getBoundingClientRect();
        return Array.from(
          element.querySelectorAll<HTMLElement>(
            '[data-slot="data-table-toolbar"] input, [data-slot="data-table-toolbar"] button',
          ),
        )
          .filter(
            (node) =>
              node.getBoundingClientRect().width > 0 &&
              getComputedStyle(node).visibility !== 'hidden',
          )
          .every((node) => {
            const bounds = node.getBoundingClientRect();
            return bounds.left >= container.left - 1 && bounds.right <= container.right + 1;
          });
      }),
    )
    .toBe(true);
}

async function assertToolbarSingleRow(
  root: Locator,
  toolbarSelector = '[data-slot="data-table-toolbar"]',
) {
  await expect
    .poll(() =>
      root.locator(toolbarSelector).evaluate((toolbar) => {
        const centers = Array.from(toolbar.querySelectorAll<HTMLElement>('input, button'))
          .map((element) => element.getBoundingClientRect())
          .filter((bounds) => bounds.width > 0 && bounds.height > 0)
          .map((bounds) => bounds.y + bounds.height / 2);
        return centers.length >= 2
          ? Math.max(...centers) - Math.min(...centers)
          : Number.POSITIVE_INFINITY;
      }),
    )
    .toBeLessThanOrEqual(6);
}

test.use({ semanticPersona: 'data_product_manager' });
test.skip(
  process.env.E2E_QUALIFICATION !== 'true',
  'Synthetic layout proof requires qualification backend.',
);

test('all seven catalog tables fill the viewport and retain controls across screen sizes', async ({
  page,
}, testInfo) => {
  const queries = await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  for (const size of [
    { width: 1920, height: 1080 },
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    for (const kind of kinds) {
      await page.goto(`/#/tgdata/${routeNames[kind]}`);
      const root = page.locator('[data-slot="data-table"]').first();
      await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
      await expect(root.locator('[data-slot="table-pagination"]')).toBeVisible();
      await expect(root.locator('[data-slot="data-table-toolbar"] input')).toBeVisible();
      await expect(root.locator('.tg-open-data-catalog-source-filter')).toHaveCount(0);
      await expect(
        root.getByRole('button', { name: /^(全部数据|文献数据|企业数据|商业数据)$/ }),
      ).toHaveCount(0);
      const catalogQuery = [...queries].reverse().find((query) => query.kind === kind);
      expect(catalogQuery?.rpc).toBe('search_open_data_catalog');
      expect(catalogQuery?.body).toMatchObject({
        p_source_filter: 'all',
        p_publication_filter: 'all',
      });
      await assertToolbarContained(root);
      if (size.width >= 1366) {
        await assertToolbarSingleRow(root);
      }
      await expect(page.locator('main footer')).toHaveCount(0);
      await expect(root.locator('[data-slot="data-table-toolbar"]')).not.toContainText(
        '开放数据 /',
      );
      const headers = await root.locator('thead th').allTextContents();
      const mobile = size.width < 768;
      const baseByKind: Record<(typeof kinds)[number], string[]> = {
        process: ['序号', '名称', '地理位置', '参考年份', '数据集类型', '版本'],
        flow: ['序号', '名称', '数据集类型', '版本'],
        lifecyclemodel: ['序号', '名称', '版本'],
        flowproperty: ['序号', '名称', '版本'],
        unitgroup: ['序号', '名称', '版本'],
        source: ['序号', '名称', '版本'],
        contact: ['序号', '名称', '版本'],
      };
      const base = baseByKind[kind];
      if (mobile) {
        expect(headers).toEqual(['名称', '操作']);
        const first = root.locator('tbody tr[data-row-key]').first();
        await expect(first.locator('button').first()).toContainText('01.00.000');
      } else if (size.width === 1920) {
        expect(headers.slice(0, base.length)).toEqual(base);
      } else {
        expect(headers).toContain('名称');
        expect(headers).toContain('版本');
        expect(headers.filter((h) => base.includes(h))).toEqual(
          base.filter((h) => headers.includes(h)),
        );
      }
      const tableBody = root.locator('[data-slot="table-container"]');
      await expect
        .poll(() => tableBody.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1);
      expect(headers).not.toContain('分类');
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        .toBe(true);
      const searchBounds = await root
        .locator('[data-slot="data-table-toolbar"] button:has(svg.lucide-search)')
        .boundingBox();
      const cardBounds = await root.boundingBox();
      expect(searchBounds!.x + searchBounds!.width).toBeLessThanOrEqual(
        cardBounds!.x + cardBounds!.width,
      );
      const bounds = await root.locator('[data-slot="table-pagination"]').boundingBox();
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(size.height + 1);
      const body = root.locator('[data-slot="table-container"]');
      expect(await body.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
        true,
      );
      await body.evaluate((element) => {
        element.scrollTop = 300;
      });
      await expect(root.locator('thead')).toBeInViewport({ ratio: 0.2 });
      const top = (await root.locator('thead').boundingBox())!.y;
      expect(Math.abs(top - (await body.boundingBox())!.y)).toBeLessThanOrEqual(1);
      await body.evaluate((element) => {
        element.scrollTop = 0;
      });
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: testInfo.outputPath(`${kind}-${size.width}.png`),
        fullPage: true,
      });
    }
  }
});

test('desktop toolbar stays in one row and brand links move to the global help menu', async ({
  page,
}, testInfo) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 2319, height: 1079 });
  await page.goto('/#/tgdata/processes');
  const root = page.locator('[data-slot="data-table"]').first();
  await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
  await assertToolbarSingleRow(root);
  await expect(page.locator('main footer')).toHaveCount(0);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: testInfo.outputPath('process-wide-compact.png'), fullPage: true });

  await page
    .getByRole('button', {
      name: getLocaleMessage('zh-CN', 'pages.theme.toggleDarkMode'),
      exact: true,
    })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await assertToolbarSingleRow(root);
  await page.mouse.move(0, 0);
  await expect(page.locator('[data-slot="tooltip-content"]:visible')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('process-wide-dark.png'), fullPage: true });

  const help = page.getByRole('button', {
    name: getLocaleMessage('zh-CN', 'layout.user.link.help'),
    exact: true,
  });
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('header button[aria-haspopup=menu][aria-expanded=true]')).toHaveCount(
    1,
  );
  const helpMenu = page.getByRole('menu');
  await expect(helpMenu).toBeVisible();
  await expect(helpMenu.getByRole('menuitem', { name: 'GitHub' })).toHaveAttribute(
    'href',
    /github.com\/tiangong-lca\/platform/,
  );
  await expect(
    helpMenu.getByRole('menuitem', {
      name: getLocaleMessage('zh-CN', 'layout.user.link.help'),
      exact: true,
    }),
  ).toHaveAttribute('href', /^https:\/\//);
  await expect(helpMenu.getByRole('menuitem')).toHaveCount(4);
  await page.screenshot({ path: testInfo.outputPath('global-help-and-about.png'), fullPage: true });
  await page.keyboard.press('Escape');
  await expect(helpMenu).not.toBeVisible();
  await expect(help).toHaveAttribute('aria-expanded', 'false');
});

test('classification combines with paging, full text and reference lookup on the server contract', async ({
  page,
}, testInfo) => {
  const queries = await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/mydata/processes');
  const root = page.locator('[data-slot="data-table"]').first();
  await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
  await root.locator('[data-slot="taxonomy-trigger"]').click();
  const choice = page
    .locator('[data-slot="taxonomy-options"] button')
    .filter({ hasText: '制造业' })
    .first();
  await expect(choice).toBeVisible();
  const beforeDraft = queries.length;
  await choice.click();
  const classificationPopup = page.locator('[data-slot="taxonomy-popup"]');
  await expect(classificationPopup).toBeVisible();
  expect(queries).toHaveLength(beforeDraft);
  await page.keyboard.press('Escape');
  await expect(classificationPopup).not.toBeVisible();
  expect(queries).toHaveLength(beforeDraft);
  await root.locator('[data-slot="taxonomy-trigger"]').click();
  await choice.click();
  await classificationPopup.getByRole('button', { name: '确认', exact: true }).click();
  await expect
    .poll(() => queries[queries.length - 1]?.body.p_filter_condition?.classification?.length)
    .toBe(1);
  expect(queries).toHaveLength(beforeDraft + 1);
  await page.keyboard.press('Escape');
  await root
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.table.pagination.next') })
    .click();
  await expect.poll(() => queries[queries.length - 1]?.body.p_page_current).toBe(2);
  await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(26);
  await expect(root.locator('tbody tr[data-row-key]').first().locator('td').first()).toHaveText(
    '51',
  );
  const search = root.locator('[data-slot="data-table-toolbar"] input');
  await search.fill('水泥');
  await search.press('Enter');
  await expect.poll(() => queries[queries.length - 1]?.rpc).toBe('search_processes');
  expect(queries[queries.length - 1]?.body.filter_condition.classification).toHaveLength(1);
  expect(queries[queries.length - 1]?.body.page_current).toBe(1);
  await expect(root.locator('tbody tr[data-row-key]').first().locator('td').first()).toHaveText(
    '1',
  );
  await root
    .getByRole('combobox', { name: getLocaleMessage('zh-CN', 'pages.search.mode') })
    .click();
  await page
    .getByRole('option', { name: getLocaleMessage('zh-CN', 'pages.search.referenceLookup') })
    .click();
  await search.fill('12130000-0000-4000-8000-000000000001');
  await search.press('Enter');
  await expect
    .poll(() => queries[queries.length - 1]?.rpc)
    .toBe('search_dataset_uuid_mentions_page');
  expect(queries[queries.length - 1]?.body.p_filter_condition.classification).toHaveLength(1);
  await expect(root.locator('tbody tr[data-row-key]').first().locator('td').first()).toHaveText(
    '1',
  );
  await page.screenshot({
    path: testInfo.outputPath('process-classification-reference.png'),
    fullPage: true,
  });
});

test('mixed display pages share the layout and preserve dataset-kind filtering', async ({
  page,
}, testInfo) => {
  const queries = await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type=error]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  for (const route of ['/dataset-display-settings', '/displayed-datasets']) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/#${route}`);
      await page.reload({ waitUntil: 'domcontentloaded' });
      const root = page.locator('[data-slot="data-table"]').first();
      await expect(root.locator('tbody > tr[data-row-key]')).toHaveCount(50);
      const headers = await root.locator('thead th').allTextContents();
      const start = headers.indexOf('序号');
      expect(headers.slice(start, start + 6)).toEqual([
        '序号',
        '名称',
        '地理位置',
        '参考年份',
        '数据集类型',
        '版本',
      ]);
      await root
        .getByRole('button', {
          name: getLocaleMessage('zh-CN', 'pages.table.pagination.next'),
          exact: true,
        })
        .click();
      await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
      await expect(
        root.locator('tbody tr[data-row-key]').first().getByText('51', { exact: true }),
      ).toBeVisible();
      for (const size of [20, 100, 50]) {
        await root
          .getByRole('combobox', {
            name: getLocaleMessage('zh-CN', 'pages.table.pagination.pageSize'),
            exact: true,
          })
          .click();
        await page.getByRole('option', { name: new RegExp(`^${size}\\b`) }).click();
        await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(size);
        await expect(
          root.locator('tbody tr[data-row-key]').first().getByText('1', { exact: true }),
        ).toBeVisible();
      }
      if (route === '/dataset-display-settings') {
        await root.locator('tbody tr[data-row-key]').nth(0).getByRole('checkbox').click();
        await root.locator('tbody tr[data-row-key]').nth(1).getByRole('checkbox').click();
        await expect(
          root.getByRole('button', {
            name: getLocaleMessage('zh-CN', 'pages.datasetDisplay.showSelected').replace(
              '{count}',
              '2',
            ),
            exact: true,
          }),
        ).toBeEnabled();
      }
      await root
        .getByRole('combobox', {
          name: getLocaleMessage('zh-CN', 'pages.validationIssues.table.datasetType'),
        })
        .click();
      await page.getByRole('option', { name: '过程', exact: true }).click();
      await expect.poll(() => queries[queries.length - 1]?.body.p_dataset_kind).toBe('process');
      if (route === '/dataset-display-settings')
        await expect(
          root.getByRole('button', {
            name: getLocaleMessage('zh-CN', 'pages.datasetDisplay.showSelected').replace(
              '{count}',
              '0',
            ),
            exact: true,
          }),
        ).toBeDisabled();
      await expect(
        root.getByRole('button', {
          name: getLocaleMessage('zh-CN', 'pages.table.title.classification'),
          exact: true,
        }),
      ).toBeVisible();
      const search = root.getByRole('textbox', {
        name: getLocaleMessage('zh-CN', 'pages.button.search'),
        exact: true,
      });
      await search.fill('069');
      await search.press('Enter');
      await expect.poll(() => queries[queries.length - 1]?.body.p_query).toBe('069');
      await root
        .getByRole('button', {
          name: getLocaleMessage('zh-CN', 'pages.table.title.classification'),
          exact: true,
        })
        .click();
      const popup = page.locator('[data-slot="taxonomy-popup"]:visible');
      await expect(popup).toBeVisible();
      await expect
        .poll(async () => {
          const bounds = await popup.boundingBox();
          return Boolean(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width);
        })
        .toBe(true);
      await popup.getByRole('button', { name: '制造业', exact: true }).click();
      await popup.getByRole('button', { name: '确认', exact: true }).click();
      await expect
        .poll(() => queries[queries.length - 1]?.body.p_filter_condition?.classification?.length)
        .toBe(1);
      expect(queries[queries.length - 1]?.body.p_query).toBe('069');
      await page.keyboard.press('Escape');
      await search.fill('');
      await search.press('Enter');
      await expect.poll(() => queries[queries.length - 1]?.body.p_query).toBe('');

      await page.keyboard.press('Escape');
      await assertToolbarContained(root);
      await page.mouse.move(0, 0);
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath(`${route.slice(1)}-${width}.png`),
        fullPage: true,
      });
    }
  }
});

test('version drawer and table fullscreen recalculate their own scroll boundary', async ({
  page,
}, testInfo) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/tgdata/processes');
  const root = page.locator('[data-slot="data-table"]').first();
  await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
  await root
    .locator('tbody tr[data-row-key]')
    .first()
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.table.moreActions') })
    .click();
  await page
    .getByRole('menuitem', { name: getLocaleMessage('zh-CN', 'pages.button.allVersion') })
    .click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await expect(drawer.locator('tbody tr')).toHaveCount(50);
  await expect(drawer.locator('[data-slot="table-pagination"]')).toContainText('137');
  const pagination = await drawer.locator('[data-slot="table-pagination"]').boundingBox();
  expect(pagination!.y + pagination!.height).toBeLessThanOrEqual(900);
  await page.screenshot({ path: testInfo.outputPath('process-all-versions.png'), fullPage: true });
  const next = drawer.getByRole('button', {
    name: getLocaleMessage('zh-CN', 'pages.table.pagination.next'),
  });
  for (const version of ['01.00.086', '01.00.036']) {
    await next.click();
    await expect(drawer.locator('tbody tr').first()).toContainText(version);
  }
  await expect(drawer.locator('tbody tr')).toHaveCount(37);
  await expect(drawer.locator('tbody tr').last()).toContainText('01.00.000');
  await expect(next).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await page.mouse.move(0, 0);
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="menu"]:visible')).toHaveCount(0);
  await page
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.table.fullscreen') })
    .click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await expect
    .poll(async () => {
      const rect = await root.locator('[data-slot="table-pagination"]').boundingBox();
      return rect!.y + rect!.height <= 900;
    })
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath('process-fullscreen.png'), fullPage: true });
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await page.setViewportSize({ width: 1152, height: 720 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1152,
    height: 720,
    deviceScaleFactor: 1.25,
    mobile: false,
  });
  await expect.poll(() => page.evaluate(() => innerHeight)).toBe(720);
  await assertToolbarContained(root);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
  await expect
    .poll(async () => {
      const rect = await root.locator('[data-slot="table-pagination"]').boundingBox();
      return rect!.y + rect!.height <= 720 && rect!.x >= 0 && rect!.x + rect!.width <= 1152;
    })
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath('process-zoom-125.png'), fullPage: true });
});

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus)
    await page.screenshot({ path: testInfo.outputPath('failure.png'), fullPage: true });
});

test('nested Flow selectors retain real metadata and usable controls in every source tab', async ({
  page,
}, testInfo) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type=error]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1440, height: 900 });
  const process = datasetRow('process', 0);
  await page.goto(`/#/mydata/processes?id=${process.id}&version=${process.version}&mode=edit`);
  const processDrawer = page.getByRole('dialog', {
    name: getLocaleMessage('zh-CN', 'pages.process.drawer.title.edit'),
    exact: true,
  });
  await expect(processDrawer).toBeVisible();
  await processDrawer
    .getByRole('tab', {
      name: getLocaleMessage('zh-CN', 'pages.process.view.exchanges'),
      exact: true,
    })
    .click();
  await processDrawer
    .locator('[data-slot="process-exchange-editor"]')
    .first()
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.button.create'), exact: true })
    .click();
  const exchangeDrawer = page.getByRole('dialog', {
    name: getLocaleMessage('zh-CN', 'pages.process.exchange.drawer.title.create'),
    exact: true,
  });
  await expect(exchangeDrawer).toBeVisible();
  await exchangeDrawer
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.button.select'), exact: true })
    .first()
    .click();
  const flowDrawer = page.getByRole('dialog', {
    name: getLocaleMessage('zh-CN', 'pages.flow.drawer.title.select'),
    exact: true,
  });
  await expect(flowDrawer).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const tabs = flowDrawer.getByRole('tab');
    for (let index = 0; index < (await tabs.count()); index++) {
      const tab = tabs.nth(index);
      await tab.scrollIntoViewIfNeeded();
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      const table = flowDrawer.locator('[data-slot="data-table"]:visible');
      await expect(table.locator('tbody > tr[data-row-key]')).toHaveCount(50);
      await expect(table.locator('tbody > tr[data-row-key]').first()).toContainText('全球');
      await assertToolbarContained(table);
      const pagination = await table.locator('[data-slot="table-pagination"]').boundingBox();
      const footer = await flowDrawer.locator('[data-slot="dialog-footer"]').boundingBox();
      expect(pagination!.y + pagination!.height).toBeLessThanOrEqual(footer!.y);
      await page.mouse.move(0, 0);
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath(`flow-selector-tab${index}-${width}.png`),
        fullPage: true,
      });
    }
  }
});

test('model results keep the primary row and paginate the complete subproduct collection', async ({
  page,
}, testInfo) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1440, height: 900 });
  const primary = datasetRow('process', 0);
  const others = Array.from({ length: 70 }, (_, index) => datasetRow('process', index + 1));
  await page.route('https://semantic-harness.invalid/rest/v1/lifecyclemodels*', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    await route.fulfill({
      json: [
        {
          ...datasetRow('lifecyclemodel', 0),
          json_tg: {
            xflow: { nodes: [], edges: [] },
            submodels: [
              { id: primary.id, version: primary.version, type: 'primary' },
              ...others.map((row) => ({ id: row.id, version: row.version, type: 'secondary' })),
            ],
          },
        },
      ],
    });
  });
  await page.goto('/#/tgdata/models');
  await page
    .locator('tbody tr[data-row-key]')
    .first()
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.button.view') })
    .click();
  await page
    .locator('[data-slot=model-view-page]')
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.button.model.result') })
    .click();
  const main = page.locator('[data-result-kind=primary]');
  const other = page.locator('[data-result-kind=secondary]');
  await expect(main.locator('tbody tr')).toHaveCount(1);
  await expect(other.locator('tbody tr')).toHaveCount(50);
  await other
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.table.pagination.next') })
    .click();
  await expect(other.locator('tbody tr')).toHaveCount(20);
  const search = other.getByRole('textbox').first();
  await search.fill('069');
  await search.press('Enter');
  await expect(other.locator('tbody tr')).toHaveCount(1);
  await expect(other.locator('tbody tr')).toContainText('069');
  await expect(main.locator('tbody tr')).toHaveAttribute(
    'data-row-key',
    primary.id + ':' + primary.version,
  );
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: testInfo.outputPath('model-results-filtered.png'),
    fullPage: true,
  });
});

test('native toolbar remains contained with long locale labels and the dark theme', async ({
  page,
}, testInfo) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/mydata/processes');
  for (const locale of ['de-DE', 'fr-FR'] as const) {
    await selectAppLocaleThroughUi(page, locale);
    const root = page.locator('[data-slot="data-table"]').first();
    await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
    await assertToolbarContained(root);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: testInfo.outputPath(`process-${locale}.png`), fullPage: true });
  }
  await page
    .getByRole('button', {
      name: getLocaleMessage('fr-FR', 'pages.theme.toggleDarkMode'),
      exact: true,
    })
    .click();
  const root = page.locator('[data-slot="data-table"]').first();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await assertToolbarContained(root);
  await page.mouse.move(0, 0);
  await expect(page.locator('[data-slot="tooltip-content"]:visible')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('process-dark.png'), fullPage: true });
});

test('all analysis modes keep compact controls and metadata across desktop and narrow screens', async ({
  page,
}, testInfo) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.goto('/#/mydata/processes/analysis');
  for (const mode of ['profile', 'compare', 'grouped', 'path'] as const) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page
      .getByRole('tab', {
        name: getLocaleMessage('zh-CN', `pages.process.lca.page.tab.${mode}`),
        exact: true,
      })
      .click();
    for (const width of [1920, 1366, 1280, 1152, 1024, 390]) {
      await page.setViewportSize({ width, height: 1080 });
      const table = page.locator('main table').first();
      const toolbarSelector = '[data-slot=analysis-toolbar]';
      const root = page.locator('main');
      const toolbar = root.locator(toolbarSelector);
      await expect(table.locator('tbody tr')).toHaveCount(50);
      const headers = await table.locator('th').allTextContents();
      expect(headers.slice(1, 7)).toEqual([
        '序号',
        '名称',
        '地理位置',
        '参考年份',
        '数据集类型',
        '版本',
      ]);
      const nameContent = table
        .locator('tbody tr')
        .first()
        .locator('td')
        .nth(2)
        .locator('[data-slot=truncated-cell]');
      await expect.poll(() => nameContent.evaluate((el) => el.clientWidth)).toBeGreaterThan(200);
      if (width < 1280) {
        const name = table.locator('tbody tr').first().locator('td').nth(2);
        const version = name.getByText('01.00.000', { exact: true });
        await expect(version).toBeVisible();
        const box = await version.boundingBox();
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
        const prev = await toolbar.getByRole('button', { name: '上一页' }).boundingBox();
        const next = await toolbar.getByRole('button', { name: '下一页' }).boundingBox();
        expect(prev!.y).toBe(next!.y);
      }
      await expect(toolbar.locator('[data-slot=taxonomy-trigger]')).toBeVisible();
      if (width >= 1366) await assertToolbarSingleRow(root, toolbarSelector);
      await expect
        .poll(() =>
          toolbar.evaluate((element) => {
            const box = element.getBoundingClientRect();
            return [...element.querySelectorAll('input, button')].every((control) => {
              const b = control.getBoundingClientRect();
              return b.left >= box.left - 1 && b.right <= box.right + 1;
            });
          }),
        )
        .toBe(true);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        .toBe(true);
      await toolbar.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      await page.screenshot({ path: testInfo.outputPath(`analysis-${mode}-${width}.png`) });
    }
  }
});

test('metadata stays compact while names and contextual search receive the extra screen width', async ({
  page,
}, testInfo) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  for (const locale of ['zh-CN', 'en-US', 'de-DE', 'fr-FR'] as const) {
    await selectAppLocaleThroughUi(page, locale);
    await page.goto('/#/tgdata/processes');
    const root = page.locator('[data-slot="data-table"]').first();
    await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
    const sizes: Array<{ name: number; search: number }> = [];
    for (const width of [1920, 2319]) {
      await page.setViewportSize({ width, height: 1080 });
      await assertToolbarSingleRow(root);
      await expect
        .poll(async () => {
          const cells = await root
            .locator('tbody tr[data-row-key]')
            .first()
            .locator('td')
            .evaluateAll((elements) => elements.map((el) => el.getBoundingClientRect().width));
          return cells[2] <= 228 && cells[3] <= 124 && cells[5] <= 140 && cells[6] <= 156;
        })
        .toBe(true);
      const geometry = await root.evaluate((element) => {
        const cells = element.querySelector('tbody tr[data-row-key]')!.querySelectorAll('td');
        const toolbar = element
          .querySelector('[data-slot=data-table-toolbar]')!
          .getBoundingClientRect();
        const search = element
          .querySelector('[data-slot=data-table-toolbar] input')!
          .getBoundingClientRect();
        const controls = element
          .querySelector('[data-slot=data-table-toolbar]')!
          .lastElementChild!.getBoundingClientRect();
        const body = element.querySelector('[data-slot="table-container"]')!;
        const table = element
          .querySelector('[data-slot="table-container"] table')!
          .getBoundingClientRect();
        return {
          name: cells[1].getBoundingClientRect().width,
          search: search.width,
          unused: Math.abs(toolbar.right - controls.right),
          tableWidth: table.width,
          bodyWidth: body.clientWidth,
        };
      });
      expect(geometry.unused).toBeLessThanOrEqual(18);
      expect(Math.abs(geometry.tableWidth - geometry.bodyWidth)).toBeLessThanOrEqual(2);
      sizes.push(geometry);
    }
    expect(sizes[1].name).toBeGreaterThan(sizes[0].name);
    expect(sizes[1].search).toBeLessThanOrEqual(360);
    expect(sizes[1].search).toBeGreaterThanOrEqual(sizes[0].search);
    const row = root.locator('tbody tr[data-row-key]').first();
    await page.setViewportSize({ width: 1280, height: 800 });
    // The row index hides at compact widths, but the localized dataset name remains.
    const name = row.locator('[data-slot=truncated-cell]').filter({ hasText: LONG_PROCESS_NAME });
    await name.hover();
    const tip = page.locator('[data-slot=tooltip-content]:visible');
    await expect(tip).toContainText(LONG_PROCESS_NAME);
    await page.mouse.move(4, 4, { steps: 8 });
    await expect(tip).toHaveCount(0);
    // Restore the optional columns before exercising their ellipsis and tooltip.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(row.locator('td')).toHaveCount(8);
    for (const index of [4, 6]) {
      const cell = row.locator('td').nth(index).locator('[data-slot=truncated-cell]');
      const clipped = await cell.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      await cell.hover();
      if (clipped) await expect(tip).toContainText((await cell.innerText()).trim());
      else await expect(tip).toHaveCount(0);
      await page.mouse.move(4, 4, { steps: 8 });
      await expect(tip).toHaveCount(0);
    }
    await page.screenshot({
      path: testInfo.outputPath(`fluid-columns-search-${locale}.png`),
      fullPage: true,
    });
  }
});

test('classification confirmation stages a searched leaf and cancels the first outside click', async ({
  page,
}, testInfo) => {
  const queries = await installDatasetListFixture(page);
  await signInViaUi(page);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/tgdata/processes');
  const root = page.locator('[data-slot="data-table"]').first();
  await expect(root.locator('tbody tr[data-row-key]')).toHaveCount(50);
  const selector = root.locator('[data-slot=taxonomy-trigger]');
  const popup = page.locator('[data-slot="taxonomy-popup"]');
  const before = queries.length;
  await selector.click();
  await popup.getByRole('textbox').fill('水泥');
  await popup
    .locator('[data-slot="taxonomy-options"] button')
    .filter({ hasText: '水泥' })
    .first()
    .click();
  await expect(popup.getByRole('button', { name: '确认', exact: true })).toBeVisible();
  expect(queries).toHaveLength(before);
  await page.locator('main').click({ position: { x: 4, y: 4 } });
  await expect(popup).not.toBeVisible();
  expect(queries).toHaveLength(before);
  await selector.click();
  await popup.getByRole('textbox').fill('水泥');
  await popup
    .locator('[data-slot="taxonomy-options"] button')
    .filter({ hasText: '水泥' })
    .first()
    .click();
  await expect(popup).toBeVisible();
  await expect
    .poll(async () => {
      const bounds = await popup.boundingBox();
      return !!bounds && bounds.x >= 0 && bounds.x + bounds.width <= 1440;
    })
    .toBe(true);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('classification-pending-confirmation.png'),
    // Chromium captureBeyondViewport can briefly emulate a 1px viewport and remount
    // native responsive toolbars. Capture the verified in-viewport popup without
    // mutating the interface whose pending confirmation is being exercised.
    fullPage: false,
  });
  await popup.getByRole('button', { name: '确认', exact: true }).click();
  await expect.poll(() => queries.length).toBe(before + 1);
  expect(
    queries[queries.length - 1]?.body.p_filter_condition.classification[0].path.length,
  ).toBeGreaterThanOrEqual(3);
  await selector.click();
  await popup.getByRole('button', { name: '清空', exact: true }).click();
  expect(queries).toHaveLength(before + 1);
  await popup.getByRole('button', { name: '确认', exact: true }).click();
  await expect.poll(() => queries.length).toBe(before + 2);
  expect(queries[queries.length - 1]?.body.p_filter_condition?.classification ?? []).toHaveLength(
    0,
  );
});

test('compact catalog keeps filtering, keyboard preview and editing reachable', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/mydata/processes');
  const root = page.getByTestId('dataset-page-processes');
  const row = root.locator('tbody tr[data-row-key]').first();
  const preview = row.getByRole('button', { name: /查看 · .*01\.00\.000/ });
  await expect(preview).toBeInViewport({ ratio: 1 });
  expect((await preview.boundingBox())!.y).toBeLessThan(300);
  await preview.focus();
  await preview.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toBeFocused();
  const filters = root.getByRole('button', { name: /^筛选/ });
  await filters.click();
  await root.getByRole('combobox', { name: '数据集类型' }).click();
  await page.getByRole('option', { name: 'LCI结果' }).click();
  await filters.click();
  await expect(filters).toContainText('1');
  await filters.click();
  await root.getByRole('button', { name: '清除筛选' }).click();
  await expect(filters).not.toContainText('1');
  await filters.click();
  await row.getByRole('button', { name: '更多操作' }).click();
  await page.getByRole('menuitem', { name: '编辑', exact: true }).click();
  await expect(page.locator('[data-slot=dataset-form-page]')).toBeVisible();
});

test('process preview keeps the selected section, list query, page and scroll position through editing', async ({
  page,
}) => {
  const queries = await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1247, height: 760 });
  await page.goto('/#/mydata/processes');
  const root = page.getByTestId('dataset-page-processes');
  const search = root.getByRole('textbox', { name: '搜索' });
  const rows = root.locator('tbody tr[data-row-key]');
  const table = root.locator('[data-slot="table-container"]').first();
  await expect(rows).toHaveCount(50);
  await search.fill('水泥');
  await search.press('Enter');
  await expect.poll(() => queries.at(-1)?.keyword).toBe('水泥');
  await root
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.table.pagination.next') })
    .click();
  await expect(rows.first()).toContainText(datasetRow('process', 50).name);
  const row = rows.nth(17);
  await row.scrollIntoViewIfNeeded();
  const top = await table.evaluate((el) => el.scrollTop);
  expect(top).toBeGreaterThan(0);
  await row.getByRole('button', { name: '查看', exact: true }).click();
  const preview = page.getByRole('dialog', { name: '查看过程' });
  await preview.getByRole('tab', { name: '输入/输出' }).click();
  await preview.getByRole('button', { name: '全屏打开' }).click();
  const view = page.locator('[data-slot=dataset-view-page]');
  await expect(view.getByRole('tab', { name: '输入/输出' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await view.getByRole('tab', { name: '管理信息' }).click();
  await view.getByRole('button', { name: '编辑', exact: true }).click();
  const edit = page.locator('[data-slot=dataset-form-page]');
  await expect(edit.getByRole('tab', { name: '管理信息' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(edit.getByRole('button', { name: '复制 ID' })).toHaveText(
    datasetRow('process', 67).id,
  );
  await expect(edit.getByRole('button', { name: '保存过程' })).toBeInViewport({ ratio: 1 });
  await edit.getByRole('button', { name: '返回列表' }).click();
  await expect(search).toHaveValue('水泥');
  await expect(rows.first()).toContainText(datasetRow('process', 50).name);
  await expect.poll(() => table.evaluate((el) => el.scrollTop)).toBeCloseTo(top, 0);
  expect(queries.at(-1)).toMatchObject({ keyword: '水泥', current: 2 });
});

test('process sections follow the available width across preview, view and edit', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1280, height: 812 });
  await page.goto('/#/mydata/processes');
  await page
    .getByTestId('dataset-page-processes')
    .locator('tbody tr[data-row-key]')
    .first()
    .getByRole('button', { name: '查看', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: '查看过程', exact: true });
  const sections = page.getByRole('tablist', { name: '表单分区导航' });
  await expect(sections).toHaveAttribute('aria-orientation', 'horizontal');
  await sheet.getByRole('button', { name: '全屏打开' }).click();
  const view = page.locator('[data-slot=dataset-view-page]');
  await expect(view).toBeVisible();
  await expect(sections).toHaveAttribute('aria-orientation', 'horizontal');
  const toggle = page.locator('aside button[aria-controls=dataset-sidebar]');
  await toggle.click();
  await expect(sections).toHaveAttribute('aria-orientation', 'vertical');
  const info = sections.getByRole('tab', { name: '过程信息' });
  const method = sections.getByRole('tab', { name: '建模和验证' });
  await info.press('ArrowDown');
  await expect(method).toHaveAttribute('aria-selected', 'true');
  await view.getByRole('button', { name: '编辑', exact: true }).click();
  const edit = page.locator('[data-slot=dataset-form-page]');
  await expect(edit).toBeVisible();
  await expect(sections).toHaveAttribute('aria-orientation', 'vertical');
  await expect(method).toHaveAttribute('aria-selected', 'true');
  await toggle.click();
  await expect(sections).toHaveAttribute('aria-orientation', 'horizontal');
  await expect(method).toHaveAttribute('aria-selected', 'true');
  await method.press('ArrowLeft');
  const name = edit.getByRole('textbox', { name: /基本名称/ });
  await name.fill('未保存的输入');
  await page.setViewportSize({ width: 1600, height: 780 });
  await expect(sections).toHaveAttribute('aria-orientation', 'vertical');
  await expect(name).toHaveValue('未保存的输入');
  await expect(name).toBeFocused();
  await expect(edit.getByRole('button', { name: '保存过程' })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 812 });
  await expect(sections).toHaveAttribute('aria-orientation', 'horizontal');
  await expect(name).toHaveValue('未保存的输入');
  await expect(edit.getByRole('button', { name: '表单分区导航' })).toBeVisible();
  expect(await edit.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('process form groups name parts and aligns translated, plain and location controls', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1500, height: 900 });
  const row = datasetRow('process', 1);
  await page.goto('/#/mydata/processes/' + row.id + '/' + row.version);
  const view = page.locator('[data-slot=dataset-view-page]');
  await expect(view.getByText('过程名称', { exact: true })).toBeVisible();
  await view.getByRole('button', { name: '编辑', exact: true }).click();
  const editor = page.locator('[data-slot=dataset-form-page]');
  const field = (name: string) => editor.locator('[data-validation-field="' + name + '"]');
  const box = async (name: string) =>
    field(name)
      .locator('textarea,input,[role=combobox]')
      .first()
      .evaluate((el) => {
        const { x, y, width } = el.getBoundingClientRect();
        return { x, y, width };
      });
  const nameParts = field('baseName').locator('..').locator('[data-validation-field]');
  await expect(nameParts).toHaveCount(4);
  expect(
    await nameParts.evaluateAll((els) => els.map((el) => el.getAttribute('data-validation-field'))),
  ).toEqual([
    'baseName',
    'treatmentStandardsRoutes',
    'mixAndLocationTypes',
    'functionalUnitFlowProperties',
  ]);
  const synonyms = await box('synonyms');
  const identifier = await box('identifierOfSubDataSet');
  expect(synonyms.y).toBe(identifier.y);
  expect(synonyms.width).toBeGreaterThan(identifier.width);
  const year = await box('referenceYear');
  const until = await box('dataSetValidUntil');
  const location = await box('location');
  expect(year.y).toBe(until.y);
  expect(year.y).toBe(location.y);
  expect(location.width).toBeGreaterThan(year.width);
  const treatment = field('treatmentStandardsRoutes');
  await treatment.getByRole('button', { name: 'EN 必填' }).click();
  await expect(treatment.getByRole('textbox')).toHaveAttribute('lang', 'en');
  await expect(treatment.getByRole('textbox')).toBeFocused();
  await expect(editor.getByText('有未保存的修改')).toHaveCount(0);
  await page.setViewportSize({ width: 696, height: 900 });
  expect((await box('referenceYear')).y).toBe((await box('dataSetValidUntil')).y);
  expect((await box('location')).y).toBeGreaterThan((await box('referenceYear')).y);
  await page.setViewportSize({ width: 390, height: 812 });
  expect((await box('dataSetValidUntil')).y).toBeGreaterThan((await box('referenceYear')).y);
  expect((await box('synonyms')).width).toBe((await box('identifierOfSubDataSet')).width);
  expect(await editor.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('contact view and edit keep language, close and section positions without a redundant menu', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  const record = datasetRow('contact', 1);
  await page.goto(
    '/#/mydata/contacts?id=' + record.id + '&version=' + record.version + '&mode=view',
  );
  const sheet = page.getByRole('dialog');
  const geometry = async () => {
    const toolbar = sheet.locator('[data-slot=dataset-actions]');
    const language = toolbar.getByRole('button', { name: /^(数据|编辑)语言/ });
    await expect(language).toBeVisible();
    await expect(sheet.getByText(record.version, { exact: true })).toBeVisible();
    const result = [];
    for (const width of [1500, 680, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(sheet.getByRole('button', { name: '表单分区导航' })).toHaveCount(0);
      const rect = await sheet.evaluate((el) => {
        const header = el.querySelector('[data-slot=dataset-heading]')!;
        const lang = header
          .querySelector('[data-slot=dataset-actions] > :last-child')!
          .getBoundingClientRect();
        const close = header.querySelector(':scope > button')!.getBoundingClientRect();
        const tabs = el.querySelector('[role=tablist]')!.getBoundingClientRect();
        return {
          right: Math.round(el.getBoundingClientRect().right - lang.right),
          top: lang.top,
          close: close.top,
          tabs: tabs.top,
        };
      });
      if (width >= 680) expect(rect.top).toBe(rect.close);
      result.push(rect);
    }
    return result;
  };
  const view = await geometry();
  await sheet.getByRole('button', { name: '编辑', exact: true }).click();
  await expect(sheet.getByRole('button', { name: /^编辑语言/ })).toBeVisible();
  expect(await geometry()).toEqual(view);
});

test('flow preview only offers editing on a personal record and keeps the section on a phone', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 390, height: 812 });
  for (const scope of ['tgdata', 'mydata']) {
    await page.goto('/#/' + scope + '/flows');
    const root = page.getByTestId('dataset-page-flows');
    await root
      .locator('tbody tr[data-row-key]')
      .first()
      .getByRole('button', { name: /查看/ })
      .click();
    const preview = page.getByRole('dialog', { name: '查看流' });
    await preview.getByRole('tab', { name: '流属性' }).click();
    const edit = preview.getByRole('button', { name: '编辑', exact: true });
    if (scope === 'tgdata') {
      await expect(edit).toHaveCount(0);
      await preview.getByRole('button', { name: '关闭', exact: true }).click();
      continue;
    }
    await edit.click();
    const form = page.getByRole('dialog', { name: '编辑流' });
    await expect(form.getByRole('tab', { name: '流属性' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(form.getByRole('tab', { name: '流属性' })).toBeInViewport({ ratio: 1 });
    await expect(form.getByRole('button', { name: '保存', exact: true })).toBeInViewport({
      ratio: 1,
    });
    expect(await form.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test('editing language and field overrides survive navigation on a phone without dirtying a draft', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1247, height: 812 });
  await page.goto('/#/mydata/processes');
  await page
    .getByTestId('dataset-page-processes')
    .locator('tbody tr[data-row-key]')
    .first()
    .getByRole('button', { name: '查看', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: '查看过程', exact: true });
  await sheet.getByRole('button', { name: /^数据语言/ }).click();
  await page
    .getByRole('dialog', { name: '数据语言' })
    .getByRole('button', { name: 'English' })
    .click();
  const title = await sheet.getByTestId('process-view-field-baseName').locator('dd').innerText();
  await sheet.getByRole('button', { name: '编辑', exact: true }).click();
  const form = page.locator('[data-slot=dataset-form-page]');
  const field = form.getByRole('textbox', { name: /基本名称/ });
  await expect(field).toHaveValue(title);
  await expect(field).toHaveAttribute('lang', 'en');
  await page.setViewportSize({ width: 390, height: 812 });
  await form.getByRole('button', { name: /^基本名称的语言选项/ }).click();
  await page.getByRole('menuitem', { name: /简体中文/ }).click();
  await expect(field).toHaveAttribute('lang', 'zh');
  const nav = form.getByRole('button', { name: '表单分区导航' });
  await nav.click();
  await page.getByRole('menuitem', { name: /LCIA/ }).click();
  await expect(form.getByRole('tab', { name: /LCIA/ })).toBeInViewport({ ratio: 1 });
  await nav.click();
  await page.getByRole('menuitem', { name: '过程信息' }).click();
  await expect(field).toHaveAttribute('lang', 'zh');
  await form.getByRole('button', { name: /^编辑语言/ }).click();
  await page.getByRole('button', { name: 'Français', exact: true }).click();
  await expect(field).toHaveAttribute('lang', 'fr');
  await expect(form.getByRole('button', { name: '保存过程' })).toBeInViewport({ ratio: 1 });
  expect(await form.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await form.getByRole('button', { name: '返回列表' }).click();
  await expect(page.getByTestId('dataset-page-processes')).toBeVisible();
});

test('automatic references close on blur and manual comparisons survive navigation', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1247, height: 900 });
  const process = datasetRow('process', 1);
  await page.goto('/#/mydata/processes/' + process.id + '/' + process.version + '/edit');
  const form = page.locator('[data-slot=dataset-form-page]');
  const input = form.getByRole('textbox', { name: /基本名称/ });
  const nameField = form.locator('[data-slot=multi-lang-field]').filter({ hasText: '基本名称' });
  const reference = nameField.locator('abbr');
  const toggleEnglish = async () => {
    await form.getByRole('button', { name: /^编辑语言/ }).click();
    await page.getByRole('checkbox', { name: 'English', exact: true }).click();
    await page.keyboard.press('Escape');
  };
  await expect(input).toHaveValue(process.name);
  await expect(reference).toHaveCount(0);
  await input.clear();
  await expect(reference).toHaveText('EN');
  await input.fill('钢材生产');
  await expect(input).toBeFocused();
  await expect(reference).toHaveText('EN');
  await form.locator('[data-slot=taxonomy-trigger]').click();
  await expect(page.locator('[data-slot=taxonomy-popup]')).toBeVisible();
  await expect(reference).toHaveCount(0);
  await page.keyboard.press('Escape');
  await toggleEnglish();
  await expect(reference).toHaveText('EN');
  await form.getByRole('tab', { name: '管理信息' }).click();
  await form.getByRole('tab', { name: '过程信息' }).click();
  await expect(reference).toHaveText('EN');
  await toggleEnglish();
  await expect(reference).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 812 });
  await input.clear();
  await toggleEnglish();
  await input.fill('钢材制造');
  await input.press('Tab');
  await expect(reference).toHaveText('EN');
  await toggleEnglish();
  await expect(reference).toHaveCount(0);
  await expect(input).toHaveValue('钢材制造');
  await input.clear();
  await input.press('Tab');
  await expect(reference).toHaveText('EN');
});

test('reading languages follow a process into full page without changing the UI locale', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1247, height: 812 });
  await page.goto('/#/tgdata/processes');
  await page
    .getByTestId('dataset-page-processes')
    .locator('tbody tr[data-row-key]')
    .first()
    .getByRole('button', { name: '查看', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: '查看过程', exact: true });
  const base = sheet.getByTestId('process-view-field-baseName');
  const local = base.getByRole('button', { name: '展开全部 基本名称', exact: true });
  await expect(base.locator('[data-content-language]')).toHaveCount(1);
  await expect(base.locator('dd')).toHaveText(LONG_PROCESS_NAME);
  await expect(local).toHaveCSS('opacity', '0');
  await base.hover();
  await expect(local).toHaveCSS('opacity', '1');
  await local.focus();
  await page.keyboard.press('Enter');
  await expect(base.locator('[data-content-language]')).toHaveCount(4);
  await expect(
    sheet.getByTestId('process-view-field-generalComment').locator('[data-content-language]'),
  ).toHaveCount(1);
  await base.getByRole('button', { name: '精简视图' }).click();
  const trigger = sheet.getByRole('button', { name: /^数据语言/ });
  await trigger.click();
  const panel = page.getByRole('dialog', { name: '数据语言', exact: true });
  await panel.getByRole('button', { name: 'English', exact: true }).click();
  await expect(base.locator('dd')).toHaveText('Dataset ' + LONG_PROCESS_NAME);
  await expect(sheet.getByRole('tab', { name: '过程信息' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await trigger.click();
  await panel
    .getByRole('group', { name: '对照语言' })
    .getByRole('checkbox', { name: '简体中文' })
    .click();
  await panel.getByRole('checkbox', { name: 'Français' }).click();
  await expect(base.locator('[data-content-language]')).toHaveCount(3);
  await panel.getByRole('checkbox', { name: 'Français' }).click();
  await page.keyboard.press('Escape');
  await expect(base.locator('[data-content-language] > span:first-child')).toHaveText([
    'Dataset ' + LONG_PROCESS_NAME,
    LONG_PROCESS_NAME,
  ]);
  await sheet.getByRole('button', { name: '全屏打开' }).click();
  const full = page.locator('[data-slot=dataset-view-page]');
  await expect(full.getByRole('heading', { level: 1 })).toHaveText('Dataset ' + LONG_PROCESS_NAME);
  const field = full.getByTestId('process-view-field-baseName');
  await expect(field.locator('[data-content-language] > span:first-child')).toHaveText([
    'Dataset ' + LONG_PROCESS_NAME,
    LONG_PROCESS_NAME,
  ]);
  await page.setViewportSize({ width: 390, height: 812 });
  await expect(field.getByRole('button', { name: '展开全部' })).toHaveCSS('opacity', '1');
  await expect(full.getByRole('button', { name: /^数据语言/ })).toBeInViewport({ ratio: 1 });
  expect(await full.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('model basic information can change reading language without changing the canvas language', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/tgdata/models');
  await page
    .locator('tbody tr[data-row-key]')
    .first()
    .getByRole('button', { name: '查看', exact: true })
    .click();
  const info = page
    .locator('[data-slot=model-view-page]')
    .getByRole('button', { name: '基础信息' });
  await info.click();
  const sheet = page.locator('[data-slot=sheet-content]');
  await sheet.getByRole('button', { name: /^数据语言/ }).click();
  await page
    .getByRole('dialog', { name: '数据语言' })
    .getByRole('button', { name: 'English' })
    .click();
  const title = 'Dataset ' + datasetRow('lifecyclemodel', 0).name;
  await expect(sheet.locator('[data-slot=sheet-title]')).toContainText(title);
  await expect(sheet.locator('dd').first()).toHaveText(title);
  await sheet.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(info).toBeVisible();
});

test('validation report locates the affected language and offscreen controls without editing a process', async ({
  page,
}) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  const row = datasetRow('process', 1);
  await page.goto('/#/mydata/processes/' + row.id + '/' + row.version + '/edit');
  const form = page.locator('[data-slot=dataset-form-page]');
  const base = form.getByRole('textbox', { name: /基本名称/ });
  await expect(base).toHaveValue(row.name);
  await form.getByRole('tab', { name: '管理信息' }).click();
  await form.getByRole('button', { name: '数据校验', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '数据校验问题' });
  await expect(modal).toBeVisible();
  const items = modal.getByRole('listitem');
  const first = items.filter({ hasText: '基本名称' });
  await expect(first).toContainText('EN');
  await expect(first.locator('code')).toBeHidden();
  await expect(items.filter({ hasText: 'quantitativeReference.@type' })).toHaveCount(1);
  await modal.getByRole('button', { name: '技术详情' }).click();
  await expect(first.locator('code')).toBeVisible();
  await first.getByRole('button', { name: '定位' }).click();
  await expect(base).toBeFocused();
  await expect(base).toHaveAttribute('lang', 'en');
  await expect(base).toHaveAttribute('aria-invalid', 'true');
  await expect(base).toHaveAccessibleDescription(/英文内容不能包含中文字符/);
  await form.getByRole('button', { name: /上次校验/ }).click();
  await items
    .filter({ hasText: '技术描述及背景系统' })
    .getByRole('button', { name: '定位' })
    .click();
  const tech = form.getByRole('textbox', { name: /技术描述及背景系统/ });
  await expect(tech).toBeFocused();
  await expect(tech).toBeInViewport();
  await expect(form.getByText('有未保存的修改')).toHaveCount(0);
});

for (const kind of kinds) {
  if (kind === 'process' || kind === 'lifecyclemodel') continue;
  test(
    'validation report locates the editable ' + kind + ' field inside a sheet',
    async ({ page }) => {
      await installDatasetListFixture(page);
      await signInViaUi(page);
      await selectAppLocaleThroughUi(page, 'zh-CN');
      const row = datasetRow(kind, 1);
      await page.goto(
        '/#/mydata/' +
          routeNames[kind] +
          '?id=' +
          row.id +
          '&version=' +
          row.version +
          '&mode=edit',
      );
      await page.getByRole('button', { name: '数据校验', exact: true }).click();
      const modal = page.getByRole('dialog', { name: '数据校验问题' });
      const name = modal
        .getByRole('listitem')
        .filter({ hasText: /英文内容不能包含中文字符/ })
        .first();
      await name.getByRole('button', { name: '定位' }).click();
      await expect(modal).toBeHidden();
      const field = page.locator('textarea:focus');
      await expect(field).toHaveAttribute('lang', 'en');
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toBeInViewport();
    },
  );
}
