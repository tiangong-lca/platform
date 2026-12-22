import { installDatasetListFixture } from './fixture';
import { signInViaUi } from '../i18n/auth';
import { getLocaleMessage, routeToCandidateUrl, selectAppLocaleThroughUi } from '../i18n/contracts';
import { expect, test, type Locator } from '../i18n/fixtures';
import { makeMinimalProcessJson, readProductionDataLedger } from '../i18n/production-data-ledger';

const sourceId = (index: number) => `13210000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const sourceRefs = [1, 2].map((index) => ({
  '@refObjectId': sourceId(index),
  '@type': 'source data set',
  '@version': index === 1 ? '01.00.000' : '02.01.003',
  '@uri': `opaque/source-${index}.xml`,
  'common:shortDescription': [{ '@xml:lang': 'en', '#text': `Evidence source ${index}` }],
}));
const list = (value: any): any[] => (Array.isArray(value) ? value : value ? [value] : []);
const identities = (value: any) =>
  list(value).map((reference) => [reference['@refObjectId'], reference['@version']]);

test.use({ screenshot: 'off', trace: 'off', video: 'off' });

for (const mode of ['control', 'refresh', 'variables'] as const) {
  test(`Process and exchange sources preserve every exact revision through ${mode} and save/reopen`, async ({
    page,
    baseURL,
  }) => {
    expect(process.env.E2E_QUALIFICATION).toBe('true');
    expect(process.env.E2E_ALLOW_PRODUCTION_DATA).toBe('false');
    const ledger = (await readProductionDataLedger())!;
    const json: any = makeMinimalProcessJson(ledger);
    const variables = [
      {
        '@name': 'factor',
        formula: 'base * 2',
        meanValue: '0',
        minimumValue: '-1',
        maximumValue: '8',
        uncertaintyDistributionType: 'normal',
        relativeStandardDeviation95In: '1.25',
        comment: [
          { '@xml:lang': 'en', '#text': 'Original variable comment' },
          { '@xml:lang': 'de', '#text': 'Ursprünglicher Kommentar' },
        ],
        retainedExtension: { unit: 'kg', nested: [1, 2] },
      },
      {
        '@name': 'untouched',
        formula: '1',
        meanValue: '3',
        retainedExtension: { source: 'frozen' },
      },
    ];
    json.processDataSet.processInformation.mathematicalRelations = {
      variableParameter: structuredClone(variables),
    };
    const expectedVariables: any[] = structuredClone(variables);

    json.processDataSet.modellingAndValidation ??= {};
    json.processDataSet.modellingAndValidation.dataSourcesTreatmentAndRepresentativeness = {
      referenceToDataSource: structuredClone(sourceRefs),
    };
    const exchange = {
      '@dataSetInternalID': '0',
      exchangeDirection: 'Output',
      meanAmount: '1',
      resultingAmount: '1',
      referenceToFlowDataSet: {
        '@refObjectId': '11360000-0000-4000-8000-000000000001',
        '@version': '01.00.000',
        '@type': 'flow data set',
        'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Output flow' }],
      },
      referencesToDataSource: { referenceToDataSource: structuredClone(sourceRefs) },
    };
    json.processDataSet.exchanges = { exchange: [exchange] };
    json.processDataSet.processInformation.quantitativeReference = {
      '@type': 'Reference flow(s)',
      referenceToReferenceFlow: '0',
    };
    exchange.referencesToDataSource = { referenceToDataSource: structuredClone(sourceRefs) };
    const exchangeId = String(exchange['@dataSetInternalID']);
    const records = new Map([[`${ledger.id}@${ledger.version}`, json]]);
    const writes: any[] = [];
    await installDatasetListFixture(page);
    await page.route('https://semantic-harness.invalid/rest/v1/processes*', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const target = new URL(route.request().url());
      if (target.searchParams.get('id') !== `eq.${ledger.id}`) return route.fallback();
      expect(target.searchParams.get('version')).toBe(`eq.${ledger.version}`);
      const stored = records.get(`${ledger.id}@${ledger.version}`)!;
      await route.fulfill({
        json: [
          {
            id: ledger.id,
            version: ledger.version,
            json: stored,
            state_code: 0,
            rule_verification: false,
            reviews: [],
            team_id: null,
            modified_at: '2026-12-12T00:00:00Z',
          },
        ],
      });
    });
    await page.route('https://semantic-harness.invalid/rest/v1/sources*', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const target = new URL(route.request().url());
      const id = target.searchParams.get('id')?.replace(/^eq\./u, '');
      const original = sourceRefs.find((reference) => reference['@refObjectId'] === id);
      if (!original) return route.fallback();
      const version =
        target.searchParams.get('version')?.replace(/^eq\./u, '') ??
        (id === sourceId(1) ? '01.00.002' : original['@version']);
      await route.fulfill({
        json: [
          {
            id,
            version,
            state_code: 100,
            json: {
              sourceDataSet: {
                sourceInformation: {
                  dataSetInformation: {
                    'common:UUID': id,
                    'common:shortName': [
                      {
                        '@xml:lang': 'en',
                        '#text': `Evidence source ${id === sourceId(1) ? 1 : 2}`,
                      },
                    ],
                  },
                },
                administrativeInformation: {
                  publicationAndOwnership: { 'common:dataSetVersion': version },
                },
              },
            },
          },
        ],
      });
    });
    await page.route(
      'https://semantic-harness.invalid/functions/v1/app_dataset_save_draft*',
      async (route) => {
        const body = route.request().postDataJSON();
        expect({ table: body.table, id: body.id, version: body.version }).toEqual({
          table: 'processes',
          id: ledger.id,
          version: ledger.version,
        });
        writes.push(body);
        records.set(`${ledger.id}@${ledger.version}`, body.jsonOrdered);
        await route.fulfill({
          json: {
            data: [
              {
                id: ledger.id,
                version: ledger.version,
                json: body.jsonOrdered,
                state_code: 0,
                rule_verification: false,
              },
            ],
            success: true,
          },
        });
      },
    );
    await signInViaUi(page);
    await selectAppLocaleThroughUi(page, 'en-US');
    const open = async () => {
      await page.goto(
        routeToCandidateUrl(
          baseURL!,
          `/mydata/processes?id=${ledger.id}&version=${ledger.version}&mode=edit`,
        ),
      );
      await page.reload({ waitUntil: 'domcontentloaded' });
      const drawer = page.getByRole('dialog', {
        name: getLocaleMessage('en-US', 'pages.process.drawer.title.edit'),
        exact: true,
      });
      await expect(drawer.getByTestId('process-deep-link-state')).toHaveAttribute(
        'data-detail-ready',
        'true',
      );
      return drawer;
    };
    const inspectSources = async (scope: Locator, refresh: boolean) => {
      const references = scope.locator('[data-slot="process-source-references"]');
      await expect(references.locator('[data-source-row-index]')).toHaveCount(2);
      const first = references.locator('[data-source-row-index="0"]');
      const second = references.locator('[data-source-row-index="1"]');
      await expect(second).toContainText('Evidence source 2');
      await expect(second.getByText('02.01.003', { exact: true })).toBeVisible();
      if (refresh)
        await first.getByRole('button', { name: 'Update Reference', exact: true }).click();
      await expect(
        first.getByText(mode === 'refresh' ? '01.00.002' : '01.00.000', { exact: true }),
      ).toBeVisible();
      await expect(second.getByText('02.01.003', { exact: true })).toBeVisible();
    };
    const openExchange = async (drawer: Locator) => {
      await drawer
        .getByRole('tab', {
          name: getLocaleMessage('en-US', 'pages.process.view.exchanges'),
          exact: true,
        })
        .click();
      const table = drawer.locator('[data-slot="process-exchange-editor"]');
      await table
        .getByRole('tab', {
          name: String(exchange.exchangeDirection).toLowerCase() === 'output' ? 'Output' : 'Input',
          exact: true,
        })
        .click();
      await table.getByRole('button', { name: `Edit ${exchangeId}`, exact: true }).click();
      return page.getByRole('dialog', {
        name: getLocaleMessage('en-US', 'pages.process.exchange.drawer.title.edit'),
        exact: true,
      });
    };
    const drawer = await open();
    if (mode === 'variables') {
      const parameters = drawer.locator('[data-slot="process-variable-parameters"]');
      const first = parameters.locator('[data-variable-index="0"]');
      await first.getByLabel('Name of variable', { exact: true }).fill('factor_edited');
      await first.getByLabel('Formula', { exact: true }).fill('base * 3');
      await first
        .getByLabel('Comment, units, defaults', { exact: true })
        .fill('Edited variable comment');
      expectedVariables[0] = {
        ...variables[0],
        '@name': 'factor_edited',
        formula: 'base * 3',
        comment: [
          { '@xml:lang': 'en', '#text': 'Edited variable comment' },
          variables[0].comment![1],
        ],
      };
      await parameters
        .getByRole('button', { name: 'Add Variable / parameter', exact: true })
        .click();
      await parameters
        .locator('[data-variable-index="2"]')
        .getByLabel('Name of variable', { exact: true })
        .fill('temporary');
      await parameters
        .getByRole('button', { name: 'Delete Variable / parameter 3', exact: true })
        .click();
      await expect(parameters.locator('[data-variable-index]')).toHaveCount(2);
      await parameters
        .getByRole('button', { name: 'Add Variable / parameter', exact: true })
        .click();
      const third = parameters.locator('[data-variable-index="2"]');
      await third.getByLabel('Name of variable', { exact: true }).fill('new_variable');
      await third.getByLabel('Formula', { exact: true }).fill('factor_edited + 1');
      await third.getByLabel('Mean value', { exact: true }).fill('2');
      expectedVariables.push({
        '@name': 'new_variable',
        formula: 'factor_edited + 1',
        meanValue: '2',
      });
    }
    const editor = await openExchange(drawer);
    await inspectSources(editor, mode === 'refresh');
    if (mode === 'variables') {
      await editor.locator('#exchange-mean-amount').fill('5');
      await editor.locator('#exchange-variable').fill('factor_edited');
      await editor.locator('#exchange-resulting-amount').fill('0');
      await expect(editor.locator('#exchange-mean-amount')).toHaveValue('5');
      await expect(editor.locator('#exchange-resulting-amount')).toHaveValue('0');
    }
    await editor.getByRole('button', { name: 'Apply to process', exact: true }).click();
    await expect(editor).toBeHidden();
    await drawer.getByRole('tab', { name: 'Modelling and validation', exact: true }).click();
    await inspectSources(drawer, mode === 'refresh');
    await drawer.getByRole('button', { name: 'Save process', exact: true }).click();
    await expect.poll(() => writes.length).toBe(1);
    await expect(drawer).toBeHidden();
    const saved = writes[0].jsonOrdered.processDataSet;
    expect(saved.processInformation.mathematicalRelations.variableParameter).toEqual(
      expectedVariables,
    );
    const expected = [
      [sourceId(1), mode === 'refresh' ? '01.00.002' : '01.00.000'],
      [sourceId(2), '02.01.003'],
    ];
    const processSources =
      saved.modellingAndValidation.dataSourcesTreatmentAndRepresentativeness.referenceToDataSource;
    const exchangeSources = list(saved.exchanges.exchange).find(
      (row) => String(row['@dataSetInternalID']) === exchangeId,
    ).referencesToDataSource.referenceToDataSource;
    expect(identities(processSources)).toEqual(expected);
    expect(identities(exchangeSources)).toEqual(expected);
    expect(list(processSources)[1]['@uri']).toBe(sourceRefs[1]['@uri']);
    expect(list(exchangeSources)[1]['@uri']).toBe(sourceRefs[1]['@uri']);
    const reopened = await open();
    const reopenedExchange = await openExchange(reopened);
    await inspectSources(reopenedExchange, false);
    if (mode === 'variables') {
      expect(list(saved.exchanges.exchange)[0]).toMatchObject({
        referenceToVariable: 'factor_edited',
        meanAmount: '5',
        resultingAmount: '0',
      });
      await expect(reopenedExchange.locator('#exchange-variable')).toHaveValue('factor_edited');
      await expect(reopenedExchange.locator('#exchange-mean-amount')).toHaveValue('5');
      await expect(reopenedExchange.locator('#exchange-resulting-amount')).toHaveValue('0');
    }
    await reopenedExchange.getByRole('button', { name: 'Cancel', exact: true }).click();
    await reopened.getByRole('tab', { name: 'Modelling and validation', exact: true }).click();
    await inspectSources(reopened, false);
    expect(writes).toHaveLength(1);
    await reopened.getByRole('tab', { name: 'Process information', exact: true }).click();
    const reopenedVariables = reopened.locator('[data-slot="process-variable-parameters"]');
    await expect(reopenedVariables.locator('[data-variable-index]')).toHaveCount(
      expectedVariables.length,
    );
    for (const [index, parameter] of expectedVariables.entries()) {
      await expect(
        reopenedVariables
          .locator(`[data-variable-index="${index}"]`)
          .getByLabel('Formula', { exact: true }),
      ).toHaveValue(parameter.formula);
    }
    await reopened.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.goto(
      routeToCandidateUrl(
        baseURL!,
        `/mydata/processes?id=${ledger.id}&version=${ledger.version}&mode=view`,
      ),
    );
    const detail = page.getByRole('dialog', { name: 'View process', exact: true });
    await expect(detail.getByTestId('process-deep-link-state')).toHaveAttribute(
      'data-detail-ready',
      'true',
    );
    const variableView = detail.locator('[data-slot="process-variable-parameters-view"]');
    await expect(variableView.locator('[data-variable-index]')).toHaveCount(
      expectedVariables.length,
    );
    for (const [index, parameter] of expectedVariables.entries())
      await expect(
        variableView
          .locator(`[data-variable-index="${index}"]`)
          .getByText(parameter.formula, { exact: true }),
      ).toBeVisible();
  });
}
