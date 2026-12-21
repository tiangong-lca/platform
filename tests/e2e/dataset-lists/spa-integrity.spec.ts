import { signInViaUi } from '../i18n/auth';
import { APP_LOCALES, getLocaleMessage, selectAppLocaleThroughUi } from '../i18n/contracts';
import { expect, test } from '../i18n/fixtures';
import { datasetRow, installDatasetListFixture } from './fixture';

test.use({ semanticPersona: 'data_product_manager' });
test.skip(
  process.env.E2E_QUALIFICATION !== 'true',
  'Uses only the intercepted local qualification backend.',
);
test.beforeEach(async ({ page }) => {
  await installDatasetListFixture(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await expect(page.locator('[data-sonner-toast]').first()).toBeHidden();
});

test('comparison uses both pages and never relabels a previous result', async ({ page }) => {
  const queries: string[] = [];
  const impactId = '2299222a-bbd8-474f-9d4f-4dd1f18aea7c';
  await page.route(
    'https://semantic-harness.invalid/functions/v1/lca_query_results*',
    async (route) => {
      const b = route.request().postDataJSON();
      expect(b.allow_fallback).toBe(false);
      expect(b.mode).toBe('process_all_impacts');
      expect(b.process_version).toBe('01.00.000');
      expect(b.snapshot_id).toBe(queries.length ? 'fixed-snapshot' : undefined);
      queries.push(b.process_id);
      await route.fulfill({
        json: {
          mode: b.mode,
          source: 'all_unit',
          snapshot_id: 'fixed-snapshot',
          result_id: 'fixed-result',
          data: {
            process_id: b.process_id,
            values: [{ impact_id: impactId, impact_version: '01.01.000', unit: 'CTUh', value: 6 }],
          },
          meta: { computed_at: '2026-12-12T00:00:00Z', cache_hit: false },
        },
      });
    },
  );
  await page.goto('/#/mydata/processes/analysis');
  await page.getByRole('tab', { name: '影响对比' }).click();
  const table = page.getByRole('table').first();
  await expect(table.getByRole('checkbox').first()).toBeChecked();
  await page.getByRole('button', { name: '清空选择' }).click();
  await table.getByRole('checkbox').nth(1).click();
  await expect(page.getByText('共 137 条', { exact: true })).toBeVisible();
  await expect(page.getByText('跨页已选 1 条', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '下一页' }).click();
  await expect(table.locator('tbody tr').first()).toContainText('051');
  await expect(page.getByText('共 137 条', { exact: true })).toBeVisible();
  await expect(page.getByText('跨页已选 1 条', { exact: true })).toBeVisible();
  await table.getByRole('checkbox').first().click();
  await expect(table.locator('tbody tr').first()).toHaveAttribute('data-state', 'selected');
  await expect(page.getByText('跨页已选 2 条', { exact: true })).toBeVisible();
  const panel = page.getByRole('tabpanel');
  const indicator = panel.getByRole('combobox').first();
  await expect(indicator).toContainText('CTUh');
  await panel.getByRole('button', { name: '开始分析' }).click();
  await expect(panel.getByText('绝对值总量')).toBeVisible();
  expect(queries).toEqual([datasetRow('process', 1).id, datasetRow('process', 50).id]);
  await expect(panel).toContainText(/12\s*CTUh/);
  const summary = panel.locator('[data-slot=compare-summary]');
  await expect(summary).toBeInViewport({ ratio: 1 });
  await expect(summary).toContainText('01.00.000');
  await expect(page.getByText('fixed-snapshot', { exact: false })).toBeHidden();
  await page.getByText('计算依据', { exact: true }).click();
  await expect(page.getByTestId('analysis-query-evidence')).toContainText('fixed-snapshot');
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.getByRole('button', { name: '查看结果' }).click();
  const bars = panel.locator('[data-slot=mobile-impact-bars]');
  await expect(bars.locator('li')).toHaveCount(2);
  const tracks = await bars
    .locator('li > [aria-hidden=true]')
    .evaluateAll((elements) => elements.map((track) => track.getBoundingClientRect().width));
  expect(tracks).toHaveLength(2);
  expect(tracks[0]).toBeGreaterThan(240);
  expect(tracks[0]).toEqual(tracks[1]);
  await expect
    .poll(() =>
      panel
        .locator('[data-slot=table-container]')
        .last()
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    )
    .toBeLessThanOrEqual(1);
  await expect(bars.getByText(/002 · 01.00.000/)).toBeVisible();
  await expect(bars.getByText(/051 · 01.00.000/)).toBeVisible();
  await expect.poll(() => bars.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await indicator.click();
  await page
    .getByRole('option')
    .filter({ hasText: /气候变化/ })
    .first()
    .click();
  await expect(indicator).toContainText('CO2');
  await expect(panel.getByText('绝对值总量')).toHaveCount(0);
  expect(queries).toHaveLength(2);
});

test('model draft survives locale changes and Save stays reachable on narrow screens', async ({
  page,
}, testInfo) => {
  await page.goto('/#/mydata/models/new');
  const header = page.locator('[data-slot=model-editor-header]');
  const actions = header.locator('[data-slot=model-editor-actions]');
  const idPattern = /[0-9a-f-]{36}/;
  await expect(header).toContainText(idPattern);
  const uuid = (await header.innerText()).match(idPattern)![0];
  await actions.getByRole('button', { name: '基础信息' }).click();
  const info = page.getByRole('dialog').last();
  const title = '模型草稿 5179';
  await info.locator('[data-slot=multi-lang-field] textarea').first().fill(title);
  await info.getByRole('button', { name: '应用到模型', exact: true }).click();
  await expect(header).toContainText(title);
  for (const locale of APP_LOCALES) {
    await selectAppLocaleThroughUi(page, locale);
    await expect(header).toContainText(uuid);
    await expect(header).toContainText(getLocaleMessage(locale, 'pages.form.unsavedChanges'));
    for (const width of [375, 390, 430, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const save = actions.getByRole('button', {
        name: getLocaleMessage(locale, 'pages.button.save'),
        exact: true,
      });
      await expect(save).toBeInViewport({ ratio: 1 });
      await save.click({ trial: true });
      const clipped = await actions.locator('button:visible').evaluateAll((buttons) =>
        buttons.some((btn) => {
          const r = btn.getBoundingClientRect();
          return r.left < -1 || r.right > innerWidth + 1;
        }),
      );
      expect(clipped, locale + ' ' + width).toBe(false);
      if (width === 390)
        await page.screenshot({ path: testInfo.outputPath('model-' + locale + '.png') });
    }
  }
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await expect(header).toContainText(title);
  await actions.getByRole('button', { name: '基础信息' }).click();
  await expect(info.locator('[data-slot=multi-lang-field] textarea').first()).toHaveValue(title);
});

test('a long Process name and its dirty marker survive cancelled navigation', async ({ page }) => {
  await page.goto('/#/mydata/processes/new');
  const first = page.locator('main [data-slot=multi-lang-field] textarea').first();
  await first.fill('a'.repeat(80));
  await page.keyboard.type('bcde');
  await expect(first).toHaveValue('a'.repeat(80) + 'bcde');
  await expect(first).toBeFocused();
  const fields = page.locator('main [data-slot=multi-lang-field]');
  expect(
    await fields.evaluateAll((all) =>
      all.every((f) => f.querySelector('label')?.control === f.querySelector('textarea')),
    ),
  ).toBe(true);
  await page.getByRole('link', { name: '流', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(first).toHaveValue('a'.repeat(80) + 'bcde');
  await page.getByRole('link', { name: '流', exact: true }).click();
  await dialog
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.form.discardConfirm') })
    .click();
  await expect(page).toHaveURL(/#\/mydata\/flows$/);
  await expect(page.getByTestId('dataset-page-flows')).toBeVisible();
});

test('detail errors prohibit updates until the exact record is successfully retried', async ({
  page,
}) => {
  const row = datasetRow('process', 0);
  let reads = 0;
  const writes: string[] = [];
  await page.route('https://semantic-harness.invalid/rest/v1/processes*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('id') !== 'eq.' + row.id || ++reads > 1)
      return route.fallback();
    await route.fulfill({ status: 400, json: { message: 'controlled failure', code: 'XX000' } });
  });
  await page.route('https://semantic-harness.invalid/functions/v1/app_dataset*', async (r) => {
    writes.push(new URL(r.request().url()).pathname);
    await r.abort();
  });
  await page.goto('/#/mydata/processes/' + row.id + '/' + row.version + '/edit');
  const save = page.getByRole('button', {
    name: getLocaleMessage('zh-CN', 'pages.process.saveProcess'),
    exact: true,
  });
  await expect(page.getByRole('alert')).toContainText(
    getLocaleMessage('zh-CN', 'pages.form.loadFailed'),
  );
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: '重试', exact: true }).click();
  await expect(save).toBeEnabled();
  await expect(page.locator('main [data-slot=multi-lang-field] textarea').first()).not.toHaveValue(
    '',
  );
  expect(reads).toBe(2);
  expect(writes).toEqual([]);
});

test('a failed catalog query cannot leave unrelated results visible', async ({ page }) => {
  await page.goto('/#/tgdata/processes');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await page.route(
    'https://semantic-harness.invalid/rest/v1/rpc/search_open_data_catalog*',
    (r) => r.fulfill({ status: 400, json: { code: 'XX000', message: 'controlled failure' } }),
    { times: 1 },
  );
  const search = page.getByRole('textbox', { name: '搜索' });
  await search.fill('风力发电');
  await search.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.getByRole('button', { name: '重试' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await expect(search).toHaveValue('风力发电');
});

test('4K preview keeps the catalog usable and follows the selected version', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 3840, height: 2160 });
  await page.goto('/#/tgdata/processes');
  const rows = page.locator('[data-slot=data-table]').first().locator('tbody tr[data-row-key]');
  await expect(rows).toHaveCount(50);
  const pager = page.locator('[data-slot=table-pagination]').first();
  await expect(pager).toBeInViewport({ ratio: 1 });
  const first = datasetRow('process', 0);
  const second = datasetRow('process', 1);
  await rows.first().getByRole('button', { name: '查看', exact: true }).click();
  const preview = page.locator('[data-slot=dataset-preview]');
  await expect(preview).toContainText(first.id);
  await rows.nth(1).getByRole('button', { name: '查看', exact: true }).click();
  await expect(preview).toContainText(second.id);
  await expect(preview).toContainText(second.version);
  await expect(preview).not.toContainText(first.id);
  await expect(pager).toBeInViewport({ ratio: 1 });
  await expect(rows.nth(1)).toHaveAttribute('data-state', 'selected');
  await expect(page.locator('main')).not.toContainText('Loading...');
  await page.screenshot({ path: testInfo.outputPath('wide-process-preview.png') });
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.getByRole('dialog')).toContainText(second.id);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(pager).toBeInViewport({ ratio: 1 });
});

test('edit recovery is optional, revision-bound and confined to this signed-in document', async ({
  page,
}) => {
  const row = datasetRow('process', 0);
  const url = '/#/mydata/processes/' + row.id + '/' + row.version + '/edit';
  const writes: string[] = [];
  await page.route('https://semantic-harness.invalid/functions/v1/app_dataset*', async (route) => {
    writes.push(new URL(route.request().url()).pathname);
    await route.abort();
  });
  await page.goto(url);
  const field = page.locator('main [data-slot=multi-lang-field] textarea').first();
  const marker = 'draft-guard-5179';
  await field.fill(marker);
  const review = page.getByRole('button', {
    name: getLocaleMessage('zh-CN', 'pages.button.review'),
    exact: true,
  });
  await review.click();
  await expect(
    page.getByText(getLocaleMessage('zh-CN', 'pages.form.saveBeforeReview'), { exact: true }),
  ).toBeVisible();
  await expect(field).toHaveValue(marker);
  await page.getByRole('link', { name: '流', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.form.draftRetainLeave') })
    .click();
  await expect(page).toHaveURL(/#\/mydata\/flows$/);
  await expect(page.getByTestId('dataset-page-flows')).toBeVisible();
  expect(
    await page.evaluate(
      (m) =>
        [localStorage, sessionStorage].some((store) =>
          Object.values(store).some((value) => String(value).includes(m)),
        ),
      marker,
    ),
  ).toBe(false);
  await page.goBack();
  await dialog
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.form.draftRestore') })
    .click();
  await expect(field).toHaveValue(marker);
  await page.getByRole('link', { name: '流', exact: true }).click();
  await dialog
    .getByRole('button', { name: getLocaleMessage('zh-CN', 'pages.form.discardConfirm') })
    .click();
  await expect(page).toHaveURL(/#\/mydata\/flows$/);
  await expect(page.getByTestId('dataset-page-flows')).toBeVisible();
  await page.goBack();
  await expect(field).toBeVisible();
  await expect(field).not.toHaveValue(marker);
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('mobile language tools preserve content and leave a full touch target', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/mydata/processes/new');
  const field = page.locator('main [data-slot=multi-lang-field]').first();
  const input = field.locator('textarea');
  await input.fill('水泥');
  const menu = async (name: RegExp) => {
    await field.locator('[data-language-options]').click();
    await page.getByRole('menuitem', { name }).click();
    await expect(page.getByRole('menu', { includeHidden: true })).toHaveCount(0);
  };
  const action = (name: string | RegExp) => field.getByRole('button', { name, exact: true });
  await menu(/^en/i);
  await input.fill('Cement');
  await menu(/^zh/i);
  await expect(input).toHaveValue('水泥');
  await menu(/添加 Français/);
  await expect(input).toHaveAttribute('lang', 'fr');
  await expect(input).toHaveValue('');
  await input.fill('Ciment');
  const sizes = await field
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().height));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(36);
  await action('展开全部 基本名称').click();
  await expect(input).toHaveCount(3);
  await expect(field.locator('[data-content-language=fr] textarea')).toHaveValue('Ciment');
  await expect(field.locator('[data-content-language=en] textarea')).toHaveValue('Cement');
  await action('精简视图 基本名称').click();
  await menu(/删除/);
  await menu(/^zh/i);
  await expect(input).toHaveValue('水泥');
  await menu(/^en/i);
  await expect(input).toHaveValue('Cement');
});

test('new model shows a first process action and cancellation preserves the empty canvas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/mydata/models/new');
  const first = page.getByRole('button', { name: '添加第一个过程' });
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.react-flow__minimap')).toHaveCount(0);
  const header = page.locator('[data-slot=model-editor-header]');
  const id = (await header.innerText()).match(/[0-9a-f-]{36}/)![0];
  for (const action of [first, header.getByRole('button', { name: '添加节点' })]) {
    await action.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(first).toBeVisible();
    await expect(header).toContainText(id);
  }
});
