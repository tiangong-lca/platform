import { expect, test } from '@playwright/test';
import { installDatasetListFixture } from '../dataset-lists/fixture';

// Synthetic browser proof: all backend requests remain intercepted.
const app = process.env.RESULT_PREVIEW_BASE_URL ?? 'http://127.0.0.1:8012';
const backend = 'https://semantic-harness.invalid';
const userId = '11111111-1111-4111-8111-111111111111';

test('published process results retain frozen revisions and units', async ({
  page,
  context,
}, testInfo) => {
  const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const user = {
    id: userId,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'preview@example.test',
    app_metadata: {},
    user_metadata: {},
  };
  const token = `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded({ sub: userId, aud: 'authenticated', role: 'authenticated', exp: 2_000_000_000 })}.fixture`;
  await context.addInitScript(
    ({ key, session }) => {
      localStorage.setItem(key, JSON.stringify(session));
      localStorage.setItem('umi_locale', 'en-US');
      localStorage.setItem('tiangong_manual_locale', 'en-US');
    },
    {
      key: `sb-${new URL(backend).hostname.split('.')[0]}-auth-token`,
      session: {
        access_token: token,
        refresh_token: 'fixture',
        token_type: 'bearer',
        expires_at: 2_000_000_000,
        expires_in: 3600,
        user,
      },
    },
  );

  await page.route('**/*', (route) => {
    const origin = new URL(route.request().url()).origin;
    return origin === new URL(app).origin ? route.continue() : route.abort();
  });
  await installDatasetListFixture(page, { processStateCode: 0 });
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: user }));
  const queries: Record<string, unknown>[] = [];
  await page.route('**/functions/v1/data_product_results**', async (route) => {
    expect(new URL(route.request().url()).origin).toBe(backend);
    queries.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        ok: true,
        data: {
          rowCount: 3,
          values: [
            {
              impact_id: '6209b35f-9447-40b5-b68c-a1099e3674a0',
              impact_version: '00.00.001',
              impact_index: 0,
              impact_name: 'Frozen climate category',
              unit: 'frozen kg',
              value: 17.5,
            },
            {
              impact_id: '6209b35f-9447-40b5-b68c-a1099e3674a0',
              impact_index: 1,
              impact_name: 'Historical category without revision',
              unit: 'legacy kg',
              value: -2,
            },
            {
              impact_id: '6209b35f-9447-40b5-b68c-a1099e3674a0',
              impact_version: '01.00.000',
              impact_index: 2,
              impact_name: 'Frozen current revision category',
              unit: 'frozen current kg',
              value: 0,
            },
          ],
        },
      },
    });
  });
  await page.goto(`${app}/#/tgdata/processes`);
  await page
    .locator('[data-slot="data-table"] tbody tr')
    .first()
    .getByRole('button', { name: 'View', exact: true })
    .click();
  const drawer = page.getByRole('dialog').last();
  await expect(drawer).toBeVisible();
  await drawer.getByRole('tab', { name: 'LCIA Results', exact: true }).click();
  await drawer
    .getByRole('button', { name: 'Refresh latest calculated results', exact: true })
    .click();
  const frozen = drawer
    .getByRole('row')
    .filter({ has: page.getByText('Frozen climate category', { exact: true }) });
  await expect(frozen).toBeVisible();
  await expect(frozen).toContainText('00.00.001');
  await expect(frozen).toContainText('frozen kg');
  await expect(frozen).toContainText('17.5');
  const legacy = drawer
    .getByRole('row')
    .filter({ has: page.getByText('Historical category without revision', { exact: true }) });
  await expect(legacy).toBeVisible();
  await expect(legacy).toContainText('legacy kg');
  await expect(legacy).toContainText('-2');
  await expect(legacy).not.toContainText('01.00.000');
  const current = drawer
    .getByRole('row')
    .filter({ has: page.getByText('Frozen current revision category', { exact: true }) });
  await expect(current).toBeVisible();
  await expect(current).toContainText('01.00.000');
  await expect(current).toContainText('frozen current kg');
  await expect(current.getByRole('cell').nth(2)).toHaveText('0');
  await expect(frozen).toHaveAttribute(
    'data-row-key',
    '6209b35f-9447-40b5-b68c-a1099e3674a0@00.00.001',
  );
  await expect(legacy).toHaveAttribute('data-row-key', '6209b35f-9447-40b5-b68c-a1099e3674a0@');
  await expect(current).toHaveAttribute(
    'data-row-key',
    '6209b35f-9447-40b5-b68c-a1099e3674a0@01.00.000',
  );
  expect(queries).toEqual([
    {
      mode: 'process_all_impacts',
      processId: '12130000-0000-4000-8000-000000000001',
      processVersion: '01.00.000',
    },
  ]);
  await page.screenshot({
    path: testInfo.outputPath('frozen-method-metadata.png'),
    fullPage: true,
  });
});
