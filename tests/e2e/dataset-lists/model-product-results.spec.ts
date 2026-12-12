import { test, expect } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { APP_LOCALES, selectAppLocaleThroughUi, getLocaleMessage } from '../i18n/contracts';
import { datasetRow, installDatasetListFixture } from './fixture';

test.use({ semanticPersona: 'data_product_manager' });
test.skip(process.env.E2E_QUALIFICATION !== 'true', 'Requires the closed synthetic backend.');

for (const singleResult of [true, false]) {
  test(
    singleResult
      ? 'shows only the primary for a single-result Model'
      : 'keeps the primary result separate from other products and hides allocated providers',
    async ({ page }, testInfo) => {
      await installDatasetListFixture(page);
      const primary = datasetRow('process', 0);
      const intermediate = datasetRow('process', 1);
      const coproduct = datasetRow('process', 2);
      const provider = datasetRow('process', 3);
      await page.route('**/rest/v1/lifecyclemodels*', async (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        expect(new URL(route.request().url()).origin).toBe('https://semantic-harness.invalid');
        await route.fulfill({
          json: [
            {
              ...datasetRow('lifecyclemodel', 0),
              json_tg: {
                ...(singleResult && { resultPolicy: 'single-primary-v1' }),
                xflow: { nodes: [], edges: [] },
                submodels: [
                  { id: primary.id, version: primary.version, type: 'primary' },
                  ...(singleResult
                    ? []
                    : [
                        { id: intermediate.id, version: intermediate.version, type: 'secondary' },
                        { id: coproduct.id, version: coproduct.version, type: 'secondary' },
                      ]),
                  { id: provider.id, version: provider.version, type: 'allocated' },
                ],
              },
            },
          ],
        });
      });
      await signInViaUi(page);
      for (const locale of APP_LOCALES) {
        await page.goto('/#/tgdata/models');
        await selectAppLocaleThroughUi(page, locale);
        const root = page.locator('[data-slot="data-table"]').first();
        await expect(root.locator('tbody tr')).toHaveCount(50);
        await root
          .locator('tbody tr')
          .first()
          .getByRole('button', { name: getLocaleMessage(locale, 'pages.button.view'), exact: true })
          .click();
        const modelView = page.locator('[data-slot="model-view-page"]');
        await expect(modelView).toBeVisible();
        await modelView
          .getByRole('button', {
            name: getLocaleMessage(locale, 'pages.button.model.result'),
            exact: true,
          })
          .click();
        const result = page.getByRole('dialog', {
          name: getLocaleMessage(locale, 'pages.button.model.result'),
          exact: true,
        });
        const tables = result.locator('[data-slot="model-result-section"]');
        await expect(tables).toHaveCount(singleResult ? 1 : 2);
        await expect(tables.first()).toContainText(
          getLocaleMessage(locale, 'pages.lifeCycleModel.modelResults.mainProduct'),
        );
        if (!singleResult) {
          await expect(tables.last()).toContainText(
            getLocaleMessage(locale, 'pages.lifeCycleModel.modelResults.subProduct'),
          );
        }
        await expect(tables.first().locator('tbody tr')).toHaveCount(1);
        if (!singleResult) await expect(tables.last().locator('tbody tr')).toHaveCount(2);
        await expect(
          tables.first().locator(`tr[data-row-key="${primary.id}:${primary.version}"]`),
        ).toBeVisible();
        if (!singleResult)
          await expect(
            tables.last().locator(`tr[data-row-key="${intermediate.id}:${intermediate.version}"]`),
          ).toBeVisible();
        await expect(
          result.locator(`tr[data-row-key="${provider.id}:${provider.version}"]`),
        ).toHaveCount(0);
        await page.mouse.move(0, 0);
        await page.screenshot({
          path: testInfo.outputPath(
            `product-results-${singleResult ? 'single' : 'legacy'}-${locale}.png`,
          ),
          fullPage: true,
          animations: 'disabled',
        });
        await page.reload();
      }
    },
  );
}

test('paginates product results without mixing primary and other products', async ({ page }) => {
  await installDatasetListFixture(page);
  const primary = datasetRow('process', 0);
  const secondary = Array.from({ length: 137 }, (_, index) => datasetRow('process', index + 1));
  const allocated = datasetRow('process', 150);
  await page.route('**/rest/v1/lifecyclemodels*', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    expect(new URL(route.request().url()).origin).toBe('https://semantic-harness.invalid');
    await route.fulfill({
      json: [
        {
          ...datasetRow('lifecyclemodel', 0),
          json_tg: {
            xflow: { nodes: [], edges: [] },
            submodels: [
              { id: primary.id, version: primary.version, type: 'primary' },
              ...secondary.map((row) => ({ id: row.id, version: row.version, type: 'secondary' })),
              { id: allocated.id, version: allocated.version, type: 'allocated' },
            ],
          },
        },
      ],
    });
  });
  await signInViaUi(page);
  await page.goto('/#/tgdata/models');
  await selectAppLocaleThroughUi(page, 'en-US');
  await page
    .locator('[data-slot="data-table"] tbody tr')
    .first()
    .getByRole('button', { name: getLocaleMessage('en-US', 'pages.button.view'), exact: true })
    .click();
  await page
    .locator('[data-slot="model-view-page"]')
    .getByRole('button', {
      name: getLocaleMessage('en-US', 'pages.button.model.result'),
      exact: true,
    })
    .click();
  const result = page.getByRole('dialog', {
    name: getLocaleMessage('en-US', 'pages.button.model.result'),
    exact: true,
  });
  const main = result.locator('[data-result-kind="primary"]');
  const other = result.locator('[data-result-kind="secondary"]');
  await expect(main.locator('tbody tr')).toHaveCount(1);
  await expect(other.locator('tbody tr')).toHaveCount(50);
  await expect(other.locator('tbody tr').first()).toHaveAttribute(
    'data-row-key',
    secondary[0].id + ':' + secondary[0].version,
  );
  await other
    .getByRole('button', {
      name: getLocaleMessage('en-US', 'pages.table.pagination.next'),
      exact: true,
    })
    .click();
  await expect(other.locator('tbody tr')).toHaveCount(50);
  await expect(other.locator('tbody tr').first()).toHaveAttribute(
    'data-row-key',
    secondary[50].id + ':' + secondary[50].version,
  );
  await other
    .getByRole('button', {
      name: getLocaleMessage('en-US', 'pages.table.pagination.next'),
      exact: true,
    })
    .click();
  await expect(other.locator('tbody tr')).toHaveCount(37);
  await expect(other.locator('tbody tr').first()).toHaveAttribute(
    'data-row-key',
    secondary[100].id + ':' + secondary[100].version,
  );
  await expect(
    other.getByRole('button', {
      name: getLocaleMessage('en-US', 'pages.table.pagination.next'),
      exact: true,
    }),
  ).toBeDisabled();
  const query = other.getByRole('textbox', {
    name: getLocaleMessage('en-US', 'pages.button.search'),
    exact: true,
  });
  await query.fill('069');
  await expect(other.locator('tbody tr')).toHaveCount(37);
  await query.press('Enter');
  await expect(other.locator('tbody tr')).toHaveCount(1);
  await expect(other.locator('tbody tr')).toContainText('069');
  await expect(other.locator('[data-slot="table-pagination"]')).toContainText('1 · 1 / 1');
  await expect(main.locator('tbody tr')).toHaveCount(1);
  await other
    .getByRole('button', { name: getLocaleMessage('en-US', 'pages.button.clear'), exact: true })
    .click();
  await expect(query).toHaveValue('');
  await expect(other.locator('tbody tr')).toHaveCount(50);
  await expect(other.locator('tbody tr').first()).toHaveAttribute(
    'data-row-key',
    secondary[0].id + ':' + secondary[0].version,
  );
  await expect(main.locator('tbody tr').first()).toHaveAttribute(
    'data-row-key',
    primary.id + ':' + primary.version,
  );
  await expect(
    result.locator('tr[data-row-key="' + allocated.id + ':' + allocated.version + '"]'),
  ).toHaveCount(0);
});
