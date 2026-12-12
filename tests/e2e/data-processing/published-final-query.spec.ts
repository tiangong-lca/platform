import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { installDatasetListFixture } from '../dataset-lists/fixture';
const app = process.env.RESULT_PREVIEW_BASE_URL ?? 'http://127.0.0.1:8012';
const id = '11111111-1111-4111-8111-111111111111';
const publicationId = '22222222-2222-4222-8222-222222222222';
const runtimeRevision = '33333333-3333-4333-8333-333333333333';
const resultId = '44444444-4444-4444-8444-444444444444';
const otherId = '55555555-5555-4555-8555-555555555555';
test('original Process selects processed Results, reads pinned HDF5 pages and exports only a complete pinned JSON result', async ({
  page,
  context,
}, testInfo) => {
  const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const user = {
    id,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'final-query@example.test',
    app_metadata: {},
    user_metadata: {},
  };
  const token = `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded({ sub: id, aud: 'authenticated', role: 'authenticated', exp: 2000000000 })}.fixture`;
  await context.addInitScript(
    ({ user, token }) => {
      localStorage.setItem(
        'sb-semantic-harness-auth-token',
        JSON.stringify({
          access_token: token,
          refresh_token: 'fixture',
          token_type: 'bearer',
          expires_at: 2000000000,
          expires_in: 3600,
          user,
        }),
      );
      localStorage.setItem('umi_locale', 'en-US');
    },
    { user, token },
  );
  await installDatasetListFixture(page, { processStateCode: 100 });
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: user }));
  const requests: Record<string, any>[] = [];
  let first = true;
  let changed = false;
  let incomplete = true;
  await page.route('**/functions/v1/lca_release_results**', async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    expect(new URL(route.request().url()).origin).toBe('https://semantic-harness.invalid');
    if (body.mode === 'source_results') {
      expect(body.sourceId).toBe('12130000-0000-4000-8000-000000000001');
      expect(body.sourceVersion).toBe('01.00.000');
      return route.fulfill({
        json: {
          ok: true,
          mode: body.mode,
          data: {
            publication: {
              publicationId,
              releaseVersion: '2026.11.1',
              format: 'final-result-pair.v2',
            },
            results: [resultId, otherId].map((uuid) => ({
              uuid,
              version: '01.00.000',
              relationKind: 'direct',
              lciAvailable: true,
              lciaAvailable: uuid === resultId,
            })),
            nextResultKey: null,
          },
        },
      });
    }
    expect(body.mode).toBe('final_query');
    expect(body.publicationId).toBe(publicationId);
    if (changed)
      return route.fulfill({ status: 409, json: { ok: false, code: 'RESULT_RUNTIME_CHANGED' } });
    const result = { uuid: body.resultId, version: '01.00.000' };
    const unit = {
      flowPropertyId: id,
      flowPropertyVersion: '01.00.000',
      unitGroupId: id,
      unitGroupVersion: '02.00.000',
      internalId: '0',
      name: 'frozen kg',
    };
    const key = {
      flowId: id,
      flowVersion: '01.00.000',
      direction: 'Output',
      location: 'CN',
      functionType: 'General reminder flow',
      unit,
    };
    const row = {
      ...result,
      relationKind: result.uuid === id ? 'derived' : 'direct',
      quantitativeReference: {
        ...key,
        flowName: 'Processed product',
        flowClassification: [],
        value: -2,
        amountField: 'resultingAmount',
      },
    };
    const common = {
      schemaVersion: 'result.query.response.v2',
      publicationId,
      releaseVersion: '2026.11.1',
      runtimeRevision,
      result,
    };
    if (first) {
      first = false;
      return route.fulfill({
        status: 202,
        json: { ok: true, mode: body.mode, data: { ...common, data: { status: 'preparing' } } },
      });
    }
    if (body.query.kind !== 'overview') expect(body.runtimeRevision).toBe(runtimeRevision);
    const data =
      body.query.kind === 'overview'
        ? { result: row, lciAvailable: true, lciaAvailable: result.uuid === resultId }
        : body.query.kind === 'lcia'
          ? {
              result: row,
              impacts: [
                {
                  method: {
                    id,
                    version: '03.00.001',
                    key: 'climate',
                    name: 'Final climate',
                    unit: 'frozen kg CO2 eq',
                  },
                  amount: 0,
                },
              ],
            }
          : {
              result: row,
              items: [
                {
                  key,
                  name: body.query.cursor ? 'Next processed flow' : 'Processed water',
                  classification: [],
                  amount: -3.5,
                },
              ],
              nextCursor: body.query.cursor ? null : 'bound-final-cursor',
              nonzeroCount: incomplete && body.query.limit === 1000 ? 3 : 2,
            };
    return route.fulfill({ json: { ok: true, mode: body.mode, data: { ...common, data } } });
  });
  await page.goto(`${app}/#/tgdata/processes`);
  await page.getByRole('button', { name: 'View', exact: true }).first().click();
  await page.getByRole('tab', { name: 'Calculation results', exact: true }).click();
  await expect(page.getByText('Preparing published results. Please retry shortly.')).toBeVisible();
  await expect(page.getByText('Final climate', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '0', exact: true })).toBeVisible();
  await expect(
    page.getByText('-2 frozen kg · Processed product · 01.00.000', { exact: true }),
  ).not.toBeVisible();
  await page.getByRole('button', { name: 'Result information', exact: true }).click();
  await expect(
    page.getByText('-2 frozen kg · Processed product · 01.00.000', { exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /LCI results/ }).click();
  await expect(page.getByText('Processed water', { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      'Zero-valued inventory entries are omitted; search and pagination select from nonzero entries.',
      { exact: true },
    ),
  ).not.toBeVisible();
  await page.getByRole('button', { name: 'Inventory display information', exact: true }).click();
  await expect(
    page.getByText(
      'Zero-valued inventory entries are omitted; search and pagination select from nonzero entries.',
      { exact: true },
    ),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('cell', { name: '-3.5', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.getByText('Next processed flow', { exact: true })).toBeVisible();
  const exportButton = page.getByRole('button', {
    name: 'Export current calculation result as JSON',
  });
  const downloads: string[] = [];
  page.on('download', (download) => downloads.push(download.suggestedFilename()));
  await exportButton.click();
  await expect(
    page.getByText('The complete result could not be exported. Please retry.'),
  ).toBeVisible();
  expect(downloads).toEqual([]);
  incomplete = false;
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);
  expect(downloads).toEqual([`result-${resultId}-01.00.000.json`]);
  const file = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(file).toMatchObject({
    schemaVersion: 'tiangong.calculation-result-export.v1',
    publication: { id: publicationId, version: '2026.11.1' },
    sourceProcess: { uuid: '12130000-0000-4000-8000-000000000001', version: '01.00.000' },
    result: {
      uuid: resultId,
      version: '01.00.000',
      quantitativeReference: { value: -2, unit: { name: 'frozen kg' } },
    },
    lcia: [{ method: { version: '03.00.001', unit: 'frozen kg CO2 eq' }, amount: 0 }],
    lci: {
      nonzeroCount: 2,
      zeroValuesOmitted: true,
      items: [
        { name: 'Processed water', amount: -3.5 },
        { name: 'Next processed flow', amount: -3.5 },
      ],
    },
  });
  await page.getByRole('combobox', { name: 'Select a published result' }).click();
  await expect(
    page.getByRole('option', { name: `${otherId} · 01.00.000`, exact: true }),
  ).toHaveAttribute('aria-selected', 'false');
  await expect(
    page.getByRole('option', { name: `${resultId} · 01.00.000`, exact: true }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    page.getByRole('option', { name: `${otherId} · 01.00.000`, exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('This result has no LCIA data.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'LCIA results', exact: true })).toBeDisabled();
  await expect(page.getByRole('combobox', { name: 'Select a published result' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.getByRole('tab', { name: /LCI results/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.screenshot({
    path: testInfo.outputPath('final-result-lci.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await expect(page.getByText('Processed water', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const selector = page.getByRole('combobox', { name: 'Select a published result' });
  await expect(selector).toHaveText(`${otherId} · 01.00.000`);
  await expect
    .poll(() =>
      selector.evaluate((el) => {
        const text = el.querySelector('span')!;
        return (
          text.scrollWidth <= text.clientWidth + 1 &&
          el.getBoundingClientRect().right <= window.innerWidth
        );
      }),
    )
    .toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('final-result-narrow.png'),
    animations: 'disabled',
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  changed = true;
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(
    page.getByText('The publication or result reader changed. Reload the result selection.'),
  ).toBeVisible();
  await expect(page.getByText('Processed water', { exact: true })).toHaveCount(0);
  changed = false;
  const sourceReads = requests.filter((r) => r.mode === 'source_results').length;
  await page.goto(
    `${app}/#/published-results?resultId=${id}&resultVersion=01.00.000&publicationId=${publicationId}`,
  );
  await page.getByRole('button', { name: 'Result information', exact: true }).click();
  await expect(page.getByText('Derived result', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Processed water', { exact: true })).toBeVisible();
  expect(requests.filter((r) => r.mode === 'source_results')).toHaveLength(sourceReads);
  expect(requests.some((r) => r.mode === 'query')).toBe(false);
  expect(
    requests.some(
      (r) => r.query?.cursor === 'bound-final-cursor' && r.runtimeRevision === runtimeRevision,
    ),
  ).toBe(true);
});
