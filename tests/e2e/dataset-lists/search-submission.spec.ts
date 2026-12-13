import { test, expect, type Locator, type Page } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { getLocaleMessage, selectAppLocaleThroughUi } from '../i18n/contracts';
import {
  datasetRow,
  installDatasetListFixture,
  kinds,
  routeNames,
  type Kind,
  type QueryObservation,
} from './fixture';

const locale = process.env.SEARCH_PROOF_LOCALE === 'zh-CN' ? 'zh-CN' : 'en-US';
const message = (id: string) => getLocaleMessage(locale, id);
const rows = (root: Locator) => root.locator('tbody tr[data-row-key]');
const searchInput = (root: Locator) =>
  root.getByRole('textbox', { name: message('pages.button.search'), exact: true });
const modeId = {
  normal: 'pages.search.fullText',
  smart: 'pages.search.openAI',
  reference: 'pages.search.referenceLookup',
};
const modeControl = (root: Locator) =>
  root.getByRole('combobox', { name: message('pages.search.mode'), exact: true });
async function chooseMode(root: Locator, mode: keyof typeof modeId) {
  await modeControl(root).click();
  await root
    .page()
    .getByRole('option', { name: message(modeId[mode]), exact: true })
    .click();
}
async function expectMode(root: Locator, mode: keyof typeof modeId) {
  await expect(modeControl(root)).toHaveText(message(modeId[mode]));
}
const latest = (queries: QueryObservation[], kind: Kind) => {
  const matching = queries.filter((query) => query.kind === kind);
  return matching[matching.length - 1];
};

async function rowKeys(root: Locator) {
  return rows(root).evaluateAll((elements) =>
    elements.map((row) => row.getAttribute('data-row-key')),
  );
}

async function settledPaint(page: Page, root: Locator) {
  await expect(root.locator('[data-slot="skeleton"]')).toHaveCount(0);
  // Flush UI effects and the native table's short request scheduling window.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function expectApplied(
  root: Locator,
  queries: QueryObservation[],
  kind: Kind,
  mode: QueryObservation['mode'],
  keyword: string,
  current: number,
) {
  await expect.poll(() => latest(queries, kind)).toMatchObject({ mode, keyword, current });
  await expect(root.locator('[data-slot="table-pagination"]')).toContainText(
    ' · ' + current + ' / ',
  );
  await expect(rows(root)).toHaveCount(current === 3 ? 37 : 50);
  await expect(rows(root).first()).toHaveAttribute(
    'data-row-key',
    new RegExp(datasetRow(kind, (current - 1) * 50).id),
  );
  await expect(rows(root).first()).toContainText(`${mode}:${keyword}`);
}

async function expectDraftOnly(
  page: Page,
  root: Locator,
  queries: QueryObservation[],
  before: number,
  keys: Array<string | null>,
) {
  await settledPaint(page, root);
  expect(queries).toHaveLength(before);
  expect(await rowKeys(root)).toEqual(keys);
}

test.use({ semanticPersona: 'data_product_manager' });
test.skip(
  process.env.E2E_QUALIFICATION !== 'true',
  'Submitted-search proof uses the synthetic qualification backend only.',
);

for (const kind of kinds) {
  test(`${kind} catalog submits draft mode and keyword together and keeps applied paging`, async ({
    page,
  }) => {
    const queries = await installDatasetListFixture(page, { labelSearchResults: true });
    await signInViaUi(page);
    await selectAppLocaleThroughUi(page, locale);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/#/tgdata/${routeNames[kind]}`);
    const root = page.locator('[data-slot="data-table"]').first();
    const input = searchInput(root);
    await expect(rows(root)).toHaveCount(50);
    await root
      .getByRole('button', { name: message('pages.table.pagination.next'), exact: true })
      .click();
    await expect.poll(() => latest(queries, kind)?.current).toBe(2);
    // A recorded request and updated paginator precede materialized response rows.
    await expect(rows(root).first()).toHaveAttribute(
      'data-row-key',
      new RegExp(datasetRow(kind, 50).id),
    );
    await settledPaint(page, root);
    const initialKeys = await rowKeys(root);
    const initialCount = queries.length;
    await input.fill('accepted semantic query');
    await chooseMode(root, 'smart');
    await chooseMode(root, 'normal');
    await chooseMode(root, 'reference');
    await chooseMode(root, 'smart');
    await expectMode(root, 'smart');
    await expectMode(root, 'smart');
    await expectDraftOnly(page, root, queries, initialCount, initialKeys);
    await expect(root.locator('[data-slot="table-pagination"]')).toContainText(' · 2 / ');

    // Enter publishes both controls and returns the real native table to page one.
    await input.press('Enter');
    await expectApplied(root, queries, kind, 'smart', 'accepted semantic query', 1);
    const hybrid = latest(queries, kind)!;
    expect(hybrid.rpc).toBe(`${kind}_hybrid_search`);
    if (kind === 'process' || kind === 'flow') {
      expect(hybrid.body).toMatchObject({ version_scope: 'matched', match_count: 200 });
    }
    const appliedKeys = await rowKeys(root);
    const beforeReferenceDraft = queries.length;
    await chooseMode(root, 'reference');
    await input.fill('unsubmitted reference draft');
    await expectDraftOnly(page, root, queries, beforeReferenceDraft, appliedKeys);

    // Native allowClear is an edit action even though Input.Search emits onSearch.
    await root.getByRole('button', { name: message('pages.button.clear'), exact: true }).click();
    await expect(input).toHaveValue('');
    await expectDraftOnly(page, root, queries, beforeReferenceDraft, appliedKeys);
    await root.getByRole('button', { name: message('pages.button.search'), exact: true }).click();
    await expect(
      page.getByText(message('pages.datasetUuidMention.invalidUuid'), { exact: true }),
    ).toBeVisible();
    await expectDraftOnly(page, root, queries, beforeReferenceDraft, appliedKeys);
    await root
      .getByRole('button', { name: message('pages.table.pagination.next'), exact: true })
      .click();
    await expectApplied(root, queries, kind, 'smart', 'accepted semantic query', 2);

    const uuid = datasetRow(kind, 0).id;
    await input.fill(uuid.toUpperCase());
    await root.getByRole('button', { name: message('pages.button.search'), exact: true }).click();
    await expectApplied(root, queries, kind, 'reference', uuid, 1);
    await root
      .getByRole('button', { name: message('pages.table.pagination.next'), exact: true })
      .click();
    await expectApplied(root, queries, kind, 'reference', uuid, 2);
    const referenceKeys = await rowKeys(root);
    const beforeInvalid = queries.length;
    await input.fill('incomplete-uuid');
    await input.press('Enter');
    await expect(
      page.getByText(message('pages.datasetUuidMention.invalidUuid'), { exact: true }).last(),
    ).toBeVisible();
    await expectDraftOnly(page, root, queries, beforeInvalid, referenceKeys);
    await expect(root.locator('[data-slot="table-pagination"]')).toContainText(' · 2 / ');
    await root
      .getByRole('button', { name: message('pages.table.pagination.next'), exact: true })
      .click();
    await expectApplied(root, queries, kind, 'reference', uuid, 3);

    await chooseMode(root, 'normal');
    await input.fill('accepted lexical query');
    await root.getByRole('button', { name: message('pages.button.search'), exact: true }).click();
    await expectApplied(root, queries, kind, 'lexical', 'accepted lexical query', 1);
    const beforeSmartDraft = queries.length;
    const lexicalKeys = await rowKeys(root);
    await chooseMode(root, 'smart');
    await input.fill('unsubmitted semantic query');
    await expectDraftOnly(page, root, queries, beforeSmartDraft, lexicalKeys);
    await root
      .getByRole('button', { name: message('pages.table.pagination.next'), exact: true })
      .click();
    await expectApplied(root, queries, kind, 'lexical', 'accepted lexical query', 2);
    await root.getByRole('button', { name: message('pages.button.search'), exact: true }).click();
    await expectApplied(root, queries, kind, 'smart', 'unsubmitted semantic query', 1);
    const beforeRepeat = queries.length;
    await root.getByRole('button', { name: message('pages.button.search'), exact: true }).click();
    await expect.poll(() => queries.length).toBeGreaterThan(beforeRepeat);
    await expectApplied(root, queries, kind, 'smart', 'unsubmitted semantic query', 1);

    // Clearing then explicitly submitting empty Smart mode restores the list.
    const beforeClear = queries.length;
    const finalKeys = await rowKeys(root);
    await root.getByRole('button', { name: message('pages.button.clear'), exact: true }).click();
    await expectDraftOnly(page, root, queries, beforeClear, finalKeys);
    await root.getByRole('button', { name: message('pages.button.search'), exact: true }).click();
    await expect
      .poll(() => latest(queries, kind))
      .toMatchObject({ mode: 'list', keyword: '', current: 1 });
    await expect(rows(root)).toHaveCount(50);
    await expect(rows(root).first()).not.toContainText('smart:');
    await expectMode(root, 'smart');
  });
}

test('nested Flow picker retains submitted search and independent tab modes', async ({ page }) => {
  const queries = await installDatasetListFixture(page, { labelSearchResults: true });
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, locale);
  await page.setViewportSize({ width: 1440, height: 900 });
  const process = datasetRow('process', 0);
  await page.goto(`/#/mydata/processes/${process.id}/${process.version}/edit`);
  const processDrawer = page.locator('[data-slot="dataset-form-page"]');
  await expect(processDrawer).toBeVisible();
  await processDrawer
    .getByRole('button', { name: message('pages.process.view.exchanges'), exact: true })
    .click();
  await processDrawer
    .locator('[data-slot="process-exchange-editor"]')
    .first()
    .getByRole('button', { name: message('pages.button.create'), exact: true })
    .click();
  const exchangeDrawer = page.getByRole('dialog', {
    name: message('pages.process.exchange.drawer.title.create'),
    exact: true,
  });
  await exchangeDrawer
    .getByRole('button', { name: message('pages.button.select'), exact: true })
    .first()
    .click();
  const flowDrawer = page.getByRole('dialog', {
    name: message('pages.flow.drawer.title.select'),
    exact: true,
  });
  const root = flowDrawer.locator('[data-slot="data-table"]');
  await expect(rows(root)).toHaveCount(50);
  await searchInput(root).fill('picker lexical');
  await searchInput(root).press('Enter');
  await expectApplied(root, queries, 'flow', 'lexical', 'picker lexical', 1);
  await root.getByRole('checkbox').first().check();
  const beforeDraft = queries.length;
  const appliedKeys = await rowKeys(root);
  await chooseMode(root, 'smart');
  await searchInput(root).fill('picker semantic');
  await expectDraftOnly(page, root, queries, beforeDraft, appliedKeys);
  await expect(root.getByRole('checkbox').first()).toBeChecked();
  await root
    .getByRole('button', { name: message('pages.table.pagination.next'), exact: true })
    .click();
  await expectApplied(root, queries, 'flow', 'lexical', 'picker lexical', 2);
  await root.getByRole('button', { name: message('pages.button.search'), exact: true }).click();
  await expectApplied(root, queries, 'flow', 'smart', 'picker semantic', 1);
  await expect(root.getByRole('checkbox').first()).not.toBeChecked();

  await flowDrawer.getByRole('tab', { name: message('menu.codata'), exact: true }).click();
  await expect(rows(root)).toHaveCount(50);
  await expectMode(root, 'normal');
  await searchInput(root).fill('business lexical');
  await searchInput(root).press('Enter');
  await expectApplied(root, queries, 'flow', 'lexical', 'business lexical', 1);
  expect(latest(queries, 'flow')!.body.data_source).toBe('co');
  await flowDrawer.getByRole('tab', { name: message('menu.tgdata'), exact: true }).click();
  await expectMode(root, 'smart');
  await expect(searchInput(root)).toHaveValue('picker semantic');
  await root
    .getByRole('button', { name: message('pages.table.pagination.next'), exact: true })
    .click();
  await expectApplied(root, queries, 'flow', 'smart', 'picker semantic', 2);
});

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) {
    await page.screenshot({
      path: testInfo.outputPath('search-submission-failure.png'),
      fullPage: false,
    });
  }
});
