import { getProcessWorkspace } from './process-workspace';
import { expect, test, type Locator, type Page, type Route } from './fixtures';

import { signInViaUi } from './auth';
import {
  annotateEvidence,
  APP_LOCALES,
  findRouteAssertion,
  getLocaleMessage,
  PLAYWRIGHT_BROWSER_PROJECTS,
  readStoredAppLocale,
  selectAppLocaleThroughUi,
  spaLocationToCandidateUrl,
  type SpaLocationTarget,
} from './contracts';
import { readVerifiedProductionBackendTarget } from './production-backend-target';
import { readProductionDataLedger } from './production-data-ledger';
import { assertAuditedSyntheticReadRequest } from './production-request-guard';
import {
  assertExactReadOnlyProcessValidationDraft,
  PROCESS_SAVE_DRAFT_PATH,
  PROCESS_SAVE_DRAFT_ROUTE_PATTERN,
} from './typed-view-readonly-fixture';

test.use({ semanticPersona: 'data_product_manager' });

const dataProcessingAssertion = findRouteAssertion('/data-processing');
const processAssertion = findRouteAssertion('/mydata/processes');
const productionBackendTarget = readVerifiedProductionBackendTarget();
const MEMBERSHIP_RPC_PATTERN = '**/rest/v1/rpc/qry_membership_get_mine';
const WORKER_JOBS_API_PATTERN = '**/functions/v1/app_worker_jobs*';
const DATA_PRODUCT_COMMANDS_API_PATTERN = '**/functions/v1/app_data_product_commands*';

const DATA_PROCESSING_VARIANTS = [
  {
    assertionId: 'vv.data-processing.builds',
    id: 'builds',
    markerMessageId: 'pages.dataProcessing.form.packageName',
    markerRole: 'textbox',
    tabMessageId: 'pages.dataProcessing.tabs.builds',
  },
  {
    assertionId: 'vv.data-processing.preview',
    id: 'preview',
    markerMessageId: 'pages.dataProcessing.workspace.version',
    markerRole: 'combobox',
    tabMessageId: 'pages.dataProcessing.tabs.preview',
  },
  {
    assertionId: 'vv.data-processing.exports',
    id: 'exports',
    markerMessageId: 'pages.dataProcessing.workspace.selectVersion',
    markerRole: 'text',
    tabMessageId: 'pages.dataProcessing.workspace.exports',
  },
  {
    assertionId: 'vv.data-processing.publication',
    id: 'publication',
    markerMessageId: 'pages.dataProcessing.form.publishPackageId',
    markerRole: 'combobox',
    tabMessageId: 'pages.dataProcessing.tabs.publication',
  },
] as const;
const PROCESS_MODE_VARIANTS = [
  { assertionId: 'vv.process.drawer-edit', mode: 'edit' },
  { assertionId: 'vv.process.drawer-view', mode: 'view' },
] as const;
const PROCESS_REQUIRED_VARIANTS = [
  { assertionId: 'vv.process.required-optional', required: 'optional' },
  { assertionId: 'vv.process.required-enabled', required: 'required' },
] as const;

function readSpaLocation(page: Page): SpaLocationTarget {
  const hash = new URL(page.url()).hash.slice(1);
  const queryStart = hash.indexOf('?');
  return {
    hashPath: queryStart >= 0 ? hash.slice(0, queryStart) : hash,
    hashQuery: Object.fromEntries(
      new URLSearchParams(queryStart >= 0 ? hash.slice(queryStart + 1) : '').entries(),
    ),
  };
}

async function expectSpaLocation(page: Page, expected: SpaLocationTarget): Promise<void> {
  await expect.poll(() => readSpaLocation(page)).toEqual(expected);
}

async function fallbackVerifiedPreflight(route: Route, pathname: string): Promise<boolean> {
  if (route.request().method() !== 'OPTIONS') {
    return false;
  }
  const target = new URL(route.request().url());
  expect(target.origin).toBe(productionBackendTarget.origin);
  expect(target.pathname).toBe(pathname);
  expect(route.request().headers()['access-control-request-headers']).toContain('apikey');
  await route.fallback();
  return true;
}

async function fulfillDataProductManagerRole(route: Route): Promise<boolean> {
  if (await fallbackVerifiedPreflight(route, '/rest/v1/rpc/qry_membership_get_mine')) return false;
  assertAuditedSyntheticReadRequest(route.request(), {
    expectedOrigin: productionBackendTarget.origin,
    expectedPublishableKey: productionBackendTarget.publishableKey,
    jsonBody: {},
    method: 'POST',
    pathname: '/rest/v1/rpc/qry_membership_get_mine',
    searchParams: {},
  });
  await route.fulfill({
    // Shape a synthetic one-row read response for deterministic UI-state coverage only;
    // this does not claim that the supplied account has production manager authorization.
    body: JSON.stringify([
      {
        role: 'data_product_manager',
        team_id: '00000000-0000-0000-0000-000000000000',
        user_id: '70400000-0000-4000-8000-000000000704',
      },
    ]),
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'content-range',
      'content-range': '0-0/1',
    },
    status: 200,
  });
  return true;
}

type AuditedWorkerReadKind = 'lca-job' | 'lcia-package-job' | 'lcia-result-build';

function hasExactKeys(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort())
  );
}

async function fulfillEmptyBuildJobs(route: Route): Promise<AuditedWorkerReadKind | undefined> {
  if (await fallbackVerifiedPreflight(route, '/functions/v1/app_worker_jobs')) return undefined;
  const body = JSON.parse(route.request().postData() ?? '');
  const expectedPackageStatuses = [
    'queued',
    'running',
    'waiting',
    'completed',
    'blocked',
    'stale',
    'failed',
    'cancelled',
  ];
  const isLciaResultBuildRead =
    hasExactKeys(body, ['action', 'limit', 'subjectType', 'visibility']) &&
    body.action === 'list' &&
    body.limit === 50 &&
    body.subjectType === 'lcia_result_build' &&
    body.visibility === 'operator';
  const isLcaPackageJobRead =
    hasExactKeys(body, ['action', 'limit', 'statuses', 'subjectType']) &&
    body.action === 'list' &&
    body.limit === 30 &&
    body.subjectType === 'lca_package_job' &&
    JSON.stringify(body.statuses) === JSON.stringify(expectedPackageStatuses);
  const isLcaJobRead =
    hasExactKeys(body, ['action', 'limit', 'statuses', 'subjectType']) &&
    body.action === 'list' &&
    body.limit === 30 &&
    body.subjectType === 'lca_job' &&
    JSON.stringify(body.statuses) === JSON.stringify(expectedPackageStatuses);
  const readKind: AuditedWorkerReadKind | undefined = isLciaResultBuildRead
    ? 'lcia-result-build'
    : isLcaPackageJobRead
      ? 'lcia-package-job'
      : isLcaJobRead
        ? 'lca-job'
        : undefined;
  expect(readKind, 'Only three exact audited worker list bodies may be fulfilled.').toBeTruthy();
  const expectedBody =
    readKind === 'lcia-result-build'
      ? { action: 'list', limit: 50, subjectType: 'lcia_result_build', visibility: 'operator' }
      : readKind === 'lcia-package-job'
        ? {
            action: 'list',
            limit: 30,
            statuses: expectedPackageStatuses,
            subjectType: 'lca_package_job',
          }
        : {
            action: 'list',
            limit: 30,
            statuses: expectedPackageStatuses,
            subjectType: 'lca_job',
          };
  expect(body).toEqual(expectedBody);
  assertAuditedSyntheticReadRequest(route.request(), {
    expectedOrigin: productionBackendTarget.origin,
    expectedPublishableKey: productionBackendTarget.publishableKey,
    jsonBody: expectedBody,
    method: 'POST',
    pathname: '/functions/v1/app_worker_jobs',
    searchParams: { forceFunctionRegion: 'us-east-1' },
  });
  await route.fulfill({
    body: JSON.stringify({ command: 'worker_jobs_list', data: [] }),
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    status: 200,
  });
  return readKind;
}

type AuditedDataProductReadKind = 'publications' | 'result-sets' | 'task-feed';
const SYNTHETIC_RESULT_SET_ID = '77777777-7777-4777-8777-777777777777';

async function fulfillEmptyDataProductRead(
  route: Route,
): Promise<AuditedDataProductReadKind | undefined> {
  if (await fallbackVerifiedPreflight(route, '/functions/v1/app_data_product_commands')) {
    return undefined;
  }
  const requestBody = route.request().postDataJSON() as unknown;
  const isTaskFeedRead =
    typeof requestBody === 'object' &&
    requestBody !== null &&
    !Array.isArray(requestBody) &&
    (requestBody as Record<string, unknown>).action === 'list_task_feed';
  const isResultSetRead =
    typeof requestBody === 'object' &&
    requestBody !== null &&
    !Array.isArray(requestBody) &&
    (requestBody as Record<string, unknown>).action === 'list_result_sets';
  const body = isTaskFeedRead
    ? {
        action: 'list_task_feed',
        category: 'data_product',
        jobKinds: ['lcia.scope_closure_check', 'lcia_result.package_build'],
        limit: 200,
        rootOnly: false,
      }
    : isResultSetRead
      ? { action: 'list_result_sets', limit: 200 }
      : {
          action: 'list_publications',
          limit: 50,
        };
  assertAuditedSyntheticReadRequest(route.request(), {
    expectedOrigin: productionBackendTarget.origin,
    expectedPublishableKey: productionBackendTarget.publishableKey,
    jsonBody: body,
    method: 'POST',
    pathname: '/functions/v1/app_data_product_commands',
    searchParams: { forceFunctionRegion: 'us-east-1' },
  });
  await route.fulfill({
    body: JSON.stringify({
      data: isTaskFeedRead
        ? { items: [] }
        : isResultSetRead
          ? {
              items: [
                {
                  schemaVersion: 'lcia.result-set.v1',
                  resultSetId: SYNTHETIC_RESULT_SET_ID,
                  name: 'Semantic qualification result set',
                  createdAt: '2026-08-17T00:00:00.000Z',
                },
              ],
            }
          : [],
      ok: true,
    }),
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    status: 200,
  });
  return isTaskFeedRead ? 'task-feed' : isResultSetRead ? 'result-sets' : 'publications';
}

async function expectSelectedDataProcessingTab(
  page: Page,
  locale: (typeof APP_LOCALES)[number],
  variant: (typeof DATA_PROCESSING_VARIANTS)[number],
): Promise<void> {
  const tab = page.getByRole('tab', {
    name: getLocaleMessage(locale, variant.tabMessageId),
    exact: true,
  });
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  const markerName = getLocaleMessage(locale, variant.markerMessageId);
  const marker =
    variant.markerRole === 'text'
      ? page.getByText(markerName, { exact: true })
      : variant.markerRole === 'textbox'
        ? page.getByRole('textbox', { name: markerName, exact: true })
        : page.getByRole('combobox', { name: markerName, exact: true });
  await expect(marker).toBeVisible();
  await expect(page.locator("[data-testid='access-denied']")).toHaveCount(0);
}

test('Data Processing typed tabs survive locale switches and reloads', async ({
  baseURL,
  browserName,
  page,
}, testInfo) => {
  test.skip(
    browserName !== PLAYWRIGHT_BROWSER_PROJECTS[0],
    'Typed view variants execute once in Chromium.',
  );
  test.skip(
    process.env.E2E_AUTHENTICATED !== 'true',
    'Data Processing typed tabs require an authenticated browser session.',
  );
  test.setTimeout(8 * 60_000);
  annotateEvidence(testInfo, dataProcessingAssertion, 'typed-data-processing-tabs');
  expect(baseURL).toBeTruthy();
  await signInViaUi(page);
  let fulfilledRoleReads = 0;
  await page.route(MEMBERSHIP_RPC_PATTERN, async (route) => {
    if (await fulfillDataProductManagerRole(route)) {
      fulfilledRoleReads += 1;
    }
  });
  const fulfilledWorkerReads: Record<AuditedWorkerReadKind, number> = {
    'lca-job': 0,
    'lcia-package-job': 0,
    'lcia-result-build': 0,
  };
  await page.route(WORKER_JOBS_API_PATTERN, async (route) => {
    const readKind = await fulfillEmptyBuildJobs(route);
    if (readKind) {
      fulfilledWorkerReads[readKind] += 1;
    }
  });
  const fulfilledDataProductReads: Record<AuditedDataProductReadKind, number> = {
    publications: 0,
    'result-sets': 0,
    'task-feed': 0,
  };
  await page.route(DATA_PRODUCT_COMMANDS_API_PATTERN, async (route) => {
    const readKind = await fulfillEmptyDataProductRead(route);
    if (readKind) {
      fulfilledDataProductReads[readKind] += 1;
    }
  });
  const readFulfilledRoleReads = () => fulfilledRoleReads;
  const readFulfilledPublicationReads = () => fulfilledDataProductReads.publications;

  try {
    for (const variant of DATA_PROCESSING_VARIANTS) {
      const location = {
        hashPath: '/data-processing',
        hashQuery: { resultSetId: SYNTHETIC_RESULT_SET_ID, tab: variant.id },
      } satisfies SpaLocationTarget;
      for (const locale of APP_LOCALES) {
        // The mutable counter is the intentional closure proving each full navigation
        // executed a fresh, exact synthetic role read before the gated UI is asserted.
        // eslint-disable-next-line @typescript-eslint/no-loop-func
        await test.step(`${variant.id} ${locale}`, async () => {
          const roleReadsBeforeNavigation = fulfilledRoleReads;
          const publicationReadsBeforeNavigation = fulfilledDataProductReads.publications;
          await page.goto(spaLocationToCandidateUrl(baseURL!, location), {
            waitUntil: 'domcontentloaded',
          });
          // Hash-only page.goto is a same-document navigation from the signed-in app. Force
          // a document reload so initial-state role resolution runs through the exact mock.
          await page.reload({ waitUntil: 'domcontentloaded' });
          await expect.poll(readFulfilledRoleReads).toBeGreaterThan(roleReadsBeforeNavigation);
          await expect(page.locator("[data-testid='access-denied']")).toHaveCount(0);
          await selectAppLocaleThroughUi(page, locale);
          await expect.poll(() => readStoredAppLocale(page)).toBe(locale);
          await expectSpaLocation(page, location);
          await expect(page.locator("[data-testid='access-denied']")).toHaveCount(0);
          await expectSelectedDataProcessingTab(page, locale, variant);
          if (variant.id === 'publication') {
            await expect
              .poll(readFulfilledPublicationReads)
              .toBeGreaterThan(publicationReadsBeforeNavigation);
          }

          await page.reload({ waitUntil: 'domcontentloaded' });
          await expectSpaLocation(page, location);
          await expect.poll(() => readStoredAppLocale(page)).toBe(locale);
          await expectSelectedDataProcessingTab(page, locale, variant);
        });
      }
    }
    expect(fulfilledWorkerReads['lca-job']).toBeGreaterThan(0);
    expect(fulfilledWorkerReads['lcia-result-build']).toBe(0);
    expect(fulfilledWorkerReads['lcia-package-job']).toBeGreaterThan(0);
    expect(fulfilledDataProductReads['task-feed']).toBeGreaterThan(0);
    expect(fulfilledDataProductReads['result-sets']).toBeGreaterThan(0);
  } finally {
    // Closing the page aborts all mounted effects before the context-level production guard
    // performs its final no-blocked-request assertion.
    await page.close();
  }
});

async function expectProcessDrawerMounted(
  page: Page,
  mode: 'edit' | 'view',
  required: 'optional' | 'required' | undefined,
): Promise<Locator> {
  const state = page.getByTestId('process-deep-link-state');
  await expect(state).toBeAttached();
  await expect(state).toHaveAttribute('data-route-mode', mode);
  if (required) {
    await expect(state).toHaveAttribute('data-auto-check-required', required);
  } else {
    await expect(state).not.toHaveAttribute('data-auto-check-required');
  }
  const drawer = getProcessWorkspace(page).filter({ has: state });
  await expect(drawer).toHaveCount(1);
  await expect(drawer).toBeVisible();
  await expect(state).toHaveAttribute('data-detail-ready', 'true');
  return drawer;
}

async function expectProcessDrawer(
  page: Page,
  locale: (typeof APP_LOCALES)[number],
  mode: 'edit' | 'view',
  required: 'optional' | 'required' | undefined,
): Promise<void> {
  const drawer = await expectProcessDrawerMounted(page, mode, required);
  await expect(
    drawer.getByText(getLocaleMessage(locale, `pages.process.drawer.title.${mode}`), {
      exact: true,
    }),
  ).toBeVisible();
}

async function expectControlGeometry(
  root: Locator,
  selector: string,
  expectedCount: number,
  horizontal: boolean,
): Promise<void> {
  await expect
    .poll(() =>
      root.evaluate(
        (element, { selector }) => {
          const bounds = element.getBoundingClientRect();
          const controls = Array.from(element.querySelectorAll(selector))
            .map((control) => control.getBoundingClientRect())
            .filter((box) => box.width > 0 && box.height > 0);
          const centers = controls.map((box) => box.y + box.height / 2);
          return {
            count: controls.length,
            contained: controls.every(
              (box) => box.left >= bounds.left - 1 && box.right <= bounds.right + 1,
            ),
            aligned: centers.length > 0 && Math.max(...centers) - Math.min(...centers) <= 1,
            nonOverlapping: controls.every((box, index) =>
              controls
                .slice(0, index)
                .every(
                  (prior) =>
                    box.right <= prior.left + 1 ||
                    box.left >= prior.right - 1 ||
                    box.bottom <= prior.top + 1 ||
                    box.top >= prior.bottom - 1,
                ),
            ),
          };
        },
        { selector },
      ),
    )
    .toMatchObject({
      count: expectedCount,
      contained: true,
      nonOverlapping: true,
      ...(horizontal ? { aligned: true } : {}),
    });
}

async function expectProcessViewNativeOptionsRemainHorizontal(
  page: Page,
  drawer: Locator,
  locale: (typeof APP_LOCALES)[number],
): Promise<void> {
  const table = drawer.locator('[data-slot="process-exchange-view"]');
  await expect(table).toBeVisible();
  await expectControlGeometry(table, '[role="tab"]', 2, true);
  const tabs = table.getByRole('tab');
  for (let index = 0; index < 2; index += 1) {
    await tabs.nth(index).click();
    await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
    const viewActions = table.getByRole('button', { name: /\S/u });
    if (await viewActions.count()) {
      await viewActions.first().click();
      const detail = page.getByRole('dialog').last();
      await expect(detail).toBeVisible();
      await detail
        .getByRole('button', { name: getLocaleMessage(locale, 'pages.button.close'), exact: true })
        .click();
    }
  }
}

async function expectNarrowFlowSelectorRemainsContained(
  page: Page,
  processDrawer: Locator,
  locale: (typeof APP_LOCALES)[number],
): Promise<void> {
  const previousViewport = page.viewportSize();
  await page.setViewportSize({ height: 844, width: 390 });

  try {
    await processDrawer
      .getByRole('tab', {
        name: getLocaleMessage(locale, 'pages.process.view.exchanges'),
        exact: true,
      })
      .click();
    const inputExchangeTable = processDrawer
      .locator('[data-slot="process-exchange-editor"]')
      .filter({ visible: true })
      .first();
    await inputExchangeTable
      .getByRole('button', {
        name: getLocaleMessage(locale, 'pages.button.create'),
        exact: true,
      })
      .click();

    const exchangeDrawer = page.getByRole('dialog', {
      name: getLocaleMessage(locale, 'pages.process.exchange.drawer.title.create'),
      exact: true,
    });
    await expect(exchangeDrawer).toBeVisible();
    const flowField = exchangeDrawer.locator('[data-slot="reference-picker-field"]').filter({
      has: page.getByText(
        getLocaleMessage(locale, 'pages.process.view.exchange.referenceToFlowDataSet'),
        { exact: true },
      ),
    });
    await expect(flowField).toBeVisible();
    await expect(flowField.getByRole('textbox')).toHaveCount(0);
    await expect
      .poll(async () => {
        const [drawerBox, fieldBox] = await Promise.all([
          exchangeDrawer.boundingBox(),
          flowField.boundingBox(),
        ]);
        return Boolean(
          drawerBox &&
          fieldBox &&
          drawerBox.x >= -1 &&
          drawerBox.x + drawerBox.width <= 391 &&
          fieldBox.x >= drawerBox.x - 1 &&
          fieldBox.x + fieldBox.width <= drawerBox.x + drawerBox.width + 1 &&
          fieldBox.x + fieldBox.width <= 391,
        );
      })
      .toBe(true);

    await exchangeDrawer
      .getByRole('button', {
        name: getLocaleMessage(locale, 'pages.button.select'),
        exact: true,
      })
      .first()
      .click();
    const flowDrawer = page.getByRole('dialog', {
      name: getLocaleMessage(locale, 'pages.flow.drawer.title.select'),
      exact: true,
    });
    await expect(flowDrawer).toBeVisible();
    const selectorTable = flowDrawer.locator('[data-slot="data-table"]').filter({ visible: true });
    const toolbar = selectorTable.locator('[data-slot="data-table-toolbar"]');
    await expectControlGeometry(toolbar, 'button', 3, false);
    const search = toolbar.getByRole('button', {
      name: getLocaleMessage(locale, 'pages.button.search'),
      exact: true,
    });
    await page.mouse.move(0, 0);
    await search.hover();
    const tooltip = page.locator('[data-slot="tooltip-content"]').filter({ visible: true });
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText(/\S/u);
    const descriptionId = await search.getAttribute('aria-describedby');
    expect(descriptionId).toBeTruthy();
    await expect(page.locator(`[id="${descriptionId}"][role="tooltip"]`)).toHaveCount(1);
    await page.mouse.move(0, 0);

    const containment = await selectorTable.evaluate((element) => {
      const rootBounds = element.getBoundingClientRect();
      const internalScroller = Array.from(element.querySelectorAll<HTMLElement>('*')).find(
        (candidate) => {
          const style = getComputedStyle(candidate);
          return (
            candidate.clientWidth > 0 &&
            candidate.scrollWidth > candidate.clientWidth + 1 &&
            (style.overflowX === 'auto' || style.overflowX === 'scroll')
          );
        },
      );
      if (internalScroller) internalScroller.scrollLeft = internalScroller.scrollWidth;
      return {
        documentClientWidth: document.documentElement.clientWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        rootLeft: rootBounds.left,
        rootRight: rootBounds.right,
        scrollerClientWidth: internalScroller?.clientWidth ?? 0,
        scrollerLeft: internalScroller?.scrollLeft ?? 0,
        scrollerScrollWidth: internalScroller?.scrollWidth ?? 0,
        viewportWidth: window.innerWidth,
      };
    });
    expect(containment.documentScrollWidth).toBeLessThanOrEqual(
      containment.documentClientWidth + 1,
    );
    expect(containment.rootLeft).toBeGreaterThanOrEqual(-1);
    expect(containment.rootRight).toBeLessThanOrEqual(containment.viewportWidth + 1);
    expect(containment.scrollerScrollWidth).toBeGreaterThan(containment.scrollerClientWidth);
    expect(containment.scrollerLeft).toBeGreaterThan(0);

    await flowDrawer
      .getByRole('button', { name: getLocaleMessage(locale, 'pages.button.cancel'), exact: true })
      .click();
    await expect(flowDrawer).toBeHidden();
    await expect(flowField.getByRole('textbox')).toHaveCount(0);
    await exchangeDrawer
      .getByRole('button', {
        name: getLocaleMessage(locale, 'pages.button.cancel'),
        exact: true,
      })
      .click();
    await expect(exchangeDrawer).toBeHidden();
  } finally {
    if (previousViewport) await page.setViewportSize(previousViewport);
  }
}

async function expectProcessDeepLinkMountSettled(input: {
  expectedLocation: SpaLocationTarget;
  page: Page;
  readTrappedValidationDrafts: () => number;
  required: 'optional' | 'required';
  trappedValidationDraftsBeforeMount: number;
}): Promise<void> {
  const {
    expectedLocation,
    page,
    readTrappedValidationDrafts,
    required,
    trappedValidationDraftsBeforeMount,
  } = input;
  await expectSpaLocation(page, expectedLocation);
  await expect(page.locator('.tg-global-header-avatar-trigger')).toBeAttached();
  await expect(page.locator('.tg-global-language-selector')).toBeVisible();

  const state = page.getByTestId('process-deep-link-state');
  await expect(state).toBeAttached();
  await expect(state).toHaveAttribute('data-route-mode', 'edit');
  await expect(state).toHaveAttribute('data-auto-check-required', required);
  const drawer = getProcessWorkspace(page).filter({ has: state });
  await expect(drawer).toHaveCount(1);
  await expect(drawer).toBeVisible();

  const expectedAutoCheckState = required === 'required' ? 'settled' : 'not-required';
  await expect(state).toHaveAttribute('data-auto-check-state', expectedAutoCheckState);
  await expect(state).toHaveAttribute('data-detail-ready', 'true');
  expect(readTrappedValidationDrafts()).toBe(trappedValidationDraftsBeforeMount);
}

test('Process edit and view deep links survive locale switches and reloads', async ({
  baseURL,
  browserName,
  page,
}, testInfo) => {
  test.skip(
    browserName !== PLAYWRIGHT_BROWSER_PROJECTS[0] ||
      process.env.E2E_AUTHENTICATED !== 'true' ||
      (process.env.E2E_QUALIFICATION !== 'true' &&
        process.env.E2E_ALLOW_PRODUCTION_DATA !== 'true'),
    'Process typed drawer modes require the exact read-only global production ledger.',
  );
  test.setTimeout(10 * 60_000);
  annotateEvidence(testInfo, processAssertion, 'typed-process-drawer-mode');
  const ledger = await readProductionDataLedger();
  expect(ledger).toBeTruthy();
  expect(baseURL).toBeTruthy();
  await signInViaUi(page);

  for (const { mode } of PROCESS_MODE_VARIANTS) {
    const location = {
      hashPath: '/mydata/processes',
      hashQuery: { id: ledger!.id, mode, version: ledger!.version },
    } satisfies SpaLocationTarget;
    for (const locale of APP_LOCALES) {
      await test.step(`${mode} ${locale}`, async () => {
        await page.goto(spaLocationToCandidateUrl(baseURL!, location), {
          waitUntil: 'domcontentloaded',
        });
        await expectSpaLocation(page, location);
        await expectProcessDrawerMounted(page, mode, mode === 'edit' ? 'optional' : undefined);
        await selectAppLocaleThroughUi(page, locale, { forceTrigger: true });
        await expectSpaLocation(page, location);
        await expect.poll(() => readStoredAppLocale(page)).toBe(locale);
        await expectProcessDrawer(page, locale, mode, mode === 'edit' ? 'optional' : undefined);

        if (mode === 'edit' && locale === 'en-US') {
          await test.step('narrow Flow selector stays inside its nested Drawer', async () => {
            const drawer = await expectProcessDrawerMounted(page, 'edit', 'optional');
            await expectNarrowFlowSelectorRemainsContained(page, drawer, locale);
          });
        }

        if (mode === 'view' && locale === APP_LOCALES[0]) {
          await test.step('native Input/Output options remain horizontal', async () => {
            const drawer = await expectProcessDrawerMounted(page, 'view', undefined);
            await drawer
              .getByRole('tab', {
                name: getLocaleMessage(locale, 'pages.process.view.exchanges'),
                exact: true,
              })
              .click();
            await expectProcessViewNativeOptionsRemainHorizontal(page, drawer, locale);
          });
        }

        await page.reload({ waitUntil: 'domcontentloaded' });
        await expectSpaLocation(page, location);
        await expectProcessDrawer(page, locale, mode, mode === 'edit' ? 'optional' : undefined);
      });
    }
  }
});

PROCESS_REQUIRED_VARIANTS.forEach(({ assertionId, required }) => {
  test(`Process ${required} deep-link state is explicit and reload-stable`, async ({
    baseURL,
    browserName,
    page,
  }, testInfo) => {
    test.skip(
      browserName !== PLAYWRIGHT_BROWSER_PROJECTS[0] ||
        process.env.E2E_AUTHENTICATED !== 'true' ||
        (process.env.E2E_QUALIFICATION !== 'true' &&
          process.env.E2E_ALLOW_PRODUCTION_DATA !== 'true'),
      'Process required-state variants require the exact read-only global production ledger.',
    );
    test.setTimeout(10 * 60_000);
    annotateEvidence(testInfo, processAssertion, 'typed-process-required-state');
    const ledger = await readProductionDataLedger();
    expect(ledger).toBeTruthy();
    expect(baseURL).toBeTruthy();
    await signInViaUi(page);

    let trappedValidationDrafts = 0;
    await page.route(PROCESS_SAVE_DRAFT_ROUTE_PATTERN, async (route) => {
      if (await fallbackVerifiedPreflight(route, PROCESS_SAVE_DRAFT_PATH)) return;
      assertExactReadOnlyProcessValidationDraft({
        expectedOrigin: productionBackendTarget.origin,
        expectedPublishableKey: productionBackendTarget.publishableKey,
        ledger: ledger!,
        request: route.request(),
      });
      trappedValidationDrafts += 1;
      // Data Check is read-only (#1587); keep this fail-closed trap active so any regression
      // attempting to save a validation draft is validated against the ledger and aborted locally.
      await route.abort('blockedbyclient');
    });
    const readTrappedValidationDrafts = () => trappedValidationDrafts;
    let initialNavigationCount = 0;
    let reloadProofCount = 0;

    try {
      const hashQuery: Record<string, string> = {
        id: ledger!.id,
        mode: 'edit',
        version: ledger!.version,
      };
      if (required === 'required') {
        hashQuery.required = '1';
      }
      const location = { hashPath: '/mydata/processes', hashQuery } satisfies SpaLocationTarget;
      const trappedValidationDraftsBeforeNavigation = trappedValidationDrafts;
      await test.step(
        `${assertionId} initial mount`,
        async () => {
          await page.goto(spaLocationToCandidateUrl(baseURL!, location), {
            timeout: 45_000,
            waitUntil: 'domcontentloaded',
          });
          initialNavigationCount += 1;
          await expectProcessDeepLinkMountSettled({
            expectedLocation: location,
            page,
            readTrappedValidationDrafts,
            required,
            trappedValidationDraftsBeforeMount: trappedValidationDraftsBeforeNavigation,
          });
        },
        { timeout: 90_000 },
      );

      for (const locale of APP_LOCALES) {
        // The Playwright steps execute sequentially; these counters intentionally prove each
        // reload reached a fresh, settled mount before the next locale interaction.
        // eslint-disable-next-line @typescript-eslint/no-loop-func
        await test.step(`${required} ${locale}`, async () => {
          await selectAppLocaleThroughUi(page, locale, { forceTrigger: true });
          await expectSpaLocation(page, location);
          await expect.poll(() => readStoredAppLocale(page)).toBe(locale);
          await expectProcessDrawer(page, locale, 'edit', required);

          const trappedValidationDraftsBeforeReload = trappedValidationDrafts;
          await page.reload({ waitUntil: 'domcontentloaded' });
          reloadProofCount += 1;
          await expectProcessDeepLinkMountSettled({
            expectedLocation: location,
            page,
            readTrappedValidationDrafts,
            required,
            trappedValidationDraftsBeforeMount: trappedValidationDraftsBeforeReload,
          });
          await expectProcessDrawer(page, locale, 'edit', required);
        });
      }

      expect(initialNavigationCount).toBe(1);
      expect(reloadProofCount).toBe(APP_LOCALES.length);
      expect(trappedValidationDrafts).toBe(0);
    } finally {
      // Stop mounted auto-validation effects while the exact local trap is still active.
      await page.close();
    }
  });
});
