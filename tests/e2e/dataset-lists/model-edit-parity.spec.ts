import { expect, test, type Page } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { getLocaleMessage, selectAppLocaleThroughUi } from '../i18n/contracts';
import { datasetRow, installDatasetListFixture, USER_ID } from './fixture';

// Every request remains subject to the closed qualification backend guard.
test.use({ semanticPersona: 'data_product_manager' });
test.skip(process.env.E2E_QUALIFICATION !== 'true', 'Requires the isolated synthetic backend.');
const origin = 'https://semantic-harness.invalid';
const version = '01.00.000';
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function normalizeFixtureIdentity(
  row: ReturnType<typeof datasetRow>,
  rootKey: string,
  informationKey: string,
) {
  const root = row.json[rootKey];
  root[informationKey].dataSetInformation['common:UUID'] = row.id;
  root.administrativeInformation = {
    ...root.administrativeInformation,
    publicationAndOwnership: {
      ...root.administrativeInformation?.publicationAndOwnership,
      'common:dataSetVersion': row.version,
    },
  };
  const visit = (value: any) => {
    if (!value || typeof value !== 'object') return;
    if (typeof value['#text'] === 'string' && /[\u3400-\u9fff]/u.test(value['#text'])) {
      const language = value['@xml:lang'];
      if (language === 'en') value['#text'] = 'Synthetic test dataset';
      if (language === 'de') value['#text'] = 'Synthetischer Testdatensatz';
      if (language === 'fr') value['#text'] = 'Jeu de données synthétique';
    }
    for (const child of Object.values(value)) visit(child);
  };
  visit(root);
  row.json_ordered = row.json;
}

async function renderedNodePosition(node: import('../i18n/fixtures').Locator) {
  return node.evaluate((element) => {
    const match = (element as HTMLElement).style.transform.match(
      /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/u,
    );
    if (!match) throw new Error('Missing rendered graph coordinates');
    return { x: Number(match[1]), y: Number(match[2]) };
  });
}

async function installCalculatedModel(page: Page) {
  await installDatasetListFixture(page);
  const source = datasetRow('process', 0);
  const result = datasetRow('process', 98);
  const model = datasetRow('lifecyclemodel', 0);
  const flow = datasetRow('flow', 0);
  normalizeFixtureIdentity(source, 'processDataSet', 'processInformation');
  normalizeFixtureIdentity(result, 'processDataSet', 'processInformation');
  normalizeFixtureIdentity(model, 'lifeCycleModelDataSet', 'lifeCycleModelInformation');
  normalizeFixtureIdentity(flow, 'flowDataSet', 'flowInformation');
  source.json.processDataSet.processInformation.quantitativeReference = {
    referenceToReferenceFlow: '0',
  };
  source.json.processDataSet.exchanges = {
    exchange: [
      {
        '@dataSetInternalID': '0',
        exchangeDirection: 'Output',
        meanAmount: '2',
        resultingAmount: '2',
        referenceToFlowDataSet: {
          '@refObjectId': flow.id,
          '@version': version,
          '@type': 'flow data set',
          'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Reference product' }],
        },
      },
    ],
  };
  const info = model.json.lifeCycleModelDataSet.lifeCycleModelInformation;
  info.quantitativeReference = { referenceToReferenceProcess: '0' };
  info.technology = {
    processes: {
      processInstance: [
        {
          '@dataSetInternalID': '0',
          '@multiplicationFactor': '3',
          referenceToProcess: {
            '@refObjectId': source.id,
            '@version': version,
            '@type': 'process data set',
          },
        },
      ],
    },
  };
  info.dataSetInformation.referenceToResultingProcess = {
    '@refObjectId': result.id,
    '@version': version,
    '@type': 'process data set',
  };
  result.json.processDataSet.exchanges = {
    exchange: [
      {
        '@dataSetInternalID': '0',
        exchangeDirection: 'Output',
        meanAmount: '6',
        resultingAmount: '6',
      },
    ],
  };
  result.json.processDataSet.LCIAResults = {
    LCIAResult: [
      {
        meanAmount: '17.5',
        referenceToLCIAMethodDataSet: {
          '@refObjectId': '6209b35f-9447-40b5-b68c-a1099e3674a0',
          '@version': version,
        },
      },
    ],
  };
  const members = [{ ...clone(result), model_id: model.id, model_version: version }];
  const jsonTg = {
    submodels: [{ id: result.id, version, type: 'primary' }],
    calculationEvidence: { result: 'already-calculated', amount: 6 },
    xflow: {
      nodes: [
        {
          id: 'parity-process',
          x: 80,
          y: 80,
          data: { id: source.id, version, index: '0', opaque: { retain: 'stored' } },
        },
      ],
      edges: [],
    },
  };
  let current = {
    id: model.id,
    version,
    user_id: USER_ID,
    state_code: 0,
    rule_verification: true,
    json_ordered: clone(model.json),
    json_tg: clone(jsonTg),
  };
  const modelRecords = new Map([[`${model.id}@${version}`, current]]);
  const revisions = new Map([[`${model.id}@${version}`, 'a'.repeat(64)]]);
  const processRecords = [source, ...members];
  let inspections = 0;
  const inspectionTargets: string[] = [];
  const saves: any[] = [];
  const workers: string[] = [];
  page.on('worker', (worker) => workers.push(worker.url()));
  await page.route(origin + '/rest/v1/lifecyclemodels*', async (route) => {
    const url = new URL(route.request().url());
    const id = url.searchParams.get('id')?.replace(/^eq\./u, '');
    const requestedVersion = url.searchParams.get('version')?.replace(/^eq\./u, '');
    const stored = modelRecords.get(`${id}@${requestedVersion}`);
    if (!stored) return route.fallback();
    await route.fulfill({
      json: [
        {
          ...model,
          id: stored.id,
          version: stored.version,
          user_id: stored.user_id,
          state_code: stored.state_code,
          rule_verification: stored.rule_verification,
          json: stored.json_ordered,
          json_tg: stored.json_tg,
        },
      ],
    });
  });
  await page.route(origin + '/rest/v1/processes*', async (route) => {
    const url = new URL(route.request().url());
    const ids = url.searchParams.get('or') ?? url.searchParams.get('id') ?? '';
    const selected = processRecords.filter((row) => ids.includes(row.id));
    if (!selected.length) return route.fallback();
    await route.fulfill({
      headers: {
        'content-range': `0-${selected.length - 1}/${selected.length}`,
        'access-control-expose-headers': 'content-range',
      },
      json: selected.map((row) => ({
        ...row,
        name: row.json.processDataSet.processInformation.dataSetInformation.name,
      })),
    });
  });
  await page.route(origin + '/functions/v1/save_lifecycle_model_bundle*', async (route) => {
    const body = route.request().postDataJSON();
    const key = `${body.modelId}@${body.version}`;
    const stored = modelRecords.get(key);
    expect(stored).toBeDefined();
    expect(body.protocol).toBe('model-bundle.v1');
    const revision = revisions.get(key)!;
    if (body.action === 'inspect') {
      inspections++;
      inspectionTargets.push(key);
      return route.fulfill({
        json: {
          ok: true,
          protocol: 'model-bundle.v1',
          status: 'observed',
          modelId: stored!.id,
          version: stored!.version,
          snapshot: { revision, model: stored },
        },
      });
    }
    expect(body.action).toBe('save');
    expect(body.expectedRevision).toBe(revision);
    expect(body.plan.processMutations).toEqual([]);
    saves.push(clone(body.plan));
    const saved = {
      ...stored!,
      json_ordered: clone(body.plan.parent.jsonOrdered),
      json_tg: clone(body.plan.parent.jsonTg),
    };
    modelRecords.set(key, saved);
    revisions.set(key, 'b'.repeat(64));
    return route.fulfill({
      json: {
        ok: true,
        protocol: 'model-bundle.v1',
        status: 'committed',
        operationId: body.operationId,
        modelId: saved.id,
        version: saved.version,
        revision: 'b'.repeat(64),
      },
    });
  });

  return {
    model,
    source,
    saves,
    workers,
    original: clone(current),
    members,
    beforeMembers: JSON.stringify(members),
    getCurrent: () => modelRecords.get(`${model.id}@${version}`)!,
    inspectionTargets,
    registerModel: (record: typeof current) => {
      modelRecords.set(`${record.id}@${record.version}`, record);
      revisions.set(`${record.id}@${record.version}`, 'c'.repeat(64));
    },
    registerProcess: (record: typeof source) => processRecords.push(record),
    getInspections: () => inspections,
  };
}

async function nodePosition(page: Page) {
  return page.locator('.react-flow__node[data-id="parity-process"]').evaluate((element) => {
    const match = (element as HTMLElement).style.transform.match(
      /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/u,
    );
    if (!match) throw new Error('Missing rendered graph coordinates');
    return { x: Number(match[1]), y: Number(match[2]) };
  });
}

test('metadata cancel, close and escape discard only the current edits and apply keeps the model unsaved', async ({
  page,
}) => {
  const fixture = await installCalculatedModel(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.goto('/#/mydata/models/' + fixture.model.id + '/' + version + '/edit');
  const header = page.locator('[data-slot=model-editor-header]');
  const open = header.getByRole('button', { name: '基础信息', exact: true });
  const panel = page.getByRole('dialog', { name: '模型基本信息', exact: true });
  const input = panel.getByRole('textbox', {
    name: getLocaleMessage('zh-CN', 'pages.lifeCycleModel.information.baseName'),
  });
  await open.click();
  await input.fill('保留的修改');
  await panel.getByRole('button', { name: '应用到模型' }).click();
  await expect(header).toContainText('保留的修改');
  for (const close of ['取消', '关闭', 'Escape']) {
    await open.click();
    await expect(input).toHaveValue('保留的修改');
    await expect(panel.getByRole('button', { name: '复制 ID' })).toBeVisible();
    await expect(panel.getByText(version, { exact: true })).toBeVisible();
    await input.fill('放弃的修改');
    if (close === 'Escape') await page.keyboard.press(close);
    else await panel.getByRole('button', { name: close, exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(header).toContainText('保留的修改');
    await expect(header).toContainText(getLocaleMessage('zh-CN', 'pages.form.unsavedChanges'));
    expect(fixture.saves).toHaveLength(0);
  }
});

test('moving a calculated Model saves and reopens its graph without recalculating or changing results', async ({
  page,
}) => {
  const fixture = await installCalculatedModel(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'en-US');
  const path = `/#/mydata/models/${fixture.model.id}/${version}/edit`;
  await page.goto(path);
  const header = page.locator('[data-slot="model-editor-header"]');
  const save = header.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeEnabled();
  const node = page.locator('.react-flow__node[data-id="parity-process"]');
  await expect(node).toBeVisible();
  const before = await nodePosition(page);
  const box = await node.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + 15);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 70, box!.y + 65, { steps: 8 });
  await page.mouse.up();
  const moved = await nodePosition(page);
  expect(moved).not.toEqual(before);
  await expect(header).toContainText('Unsaved changes');
  await save.click();
  await expect.poll(() => new URL(page.url()).hash).toBe('#/mydata/models');
  expect(fixture.saves).toHaveLength(1);
  expect(fixture.saves[0].processMutations).toEqual([]);
  expect(fixture.getCurrent().json_ordered).toEqual(fixture.original.json_ordered);
  expect(fixture.getCurrent().json_tg.submodels).toEqual(fixture.original.json_tg.submodels);
  expect(JSON.stringify(fixture.members)).toBe(fixture.beforeMembers);
  expect(fixture.getCurrent().json_tg.xflow).toEqual({
    nodes: [
      {
        ...fixture.original.json_tg.xflow.nodes[0],
        x: Math.round(moved.x),
        y: Math.round(moved.y),
      },
    ],
    edges: [],
  });
  expect(fixture.workers).toEqual([]);
  await page.goto(path);
  await expect(save).toBeEnabled();
  await expect(node).toBeVisible();
  await expect
    .poll(() => nodePosition(page))
    .toEqual({ x: Math.round(moved.x), y: Math.round(moved.y) });
  await expect(header).not.toContainText('Unsaved changes');
  expect(fixture.getInspections()).toBe(4);
  expect(fixture.saves).toHaveLength(1);
  expect(fixture.workers).toEqual([]);
});

test('editing an owned process from a node refreshes that exact reference and retains the parent draft', async ({
  page,
}) => {
  const fixture = await installCalculatedModel(page);
  const writes: any[] = [];
  await page.route(origin + '/functions/v1/app_dataset_save_draft*', async (route) => {
    const body = route.request().postDataJSON();
    expect(body.table).toBe('processes');
    expect(body.id).toBe(fixture.source.id);
    expect(body.version).toBe(version);
    expect(
      body.jsonOrdered.processDataSet.processInformation.dataSetInformation['common:UUID'],
    ).toBe(fixture.source.id);
    expect(
      body.jsonOrdered.processDataSet.administrativeInformation.publicationAndOwnership[
        'common:dataSetVersion'
      ],
    ).toBe(version);
    writes.push(clone(body));
    Object.assign(fixture.source, {
      json: clone(body.jsonOrdered),
      json_ordered: clone(body.jsonOrdered),
      modified_at: '2026-12-13T00:00:00Z',
    });
    await route.fulfill({
      json: { success: true, data: [{ ...fixture.source, json: body.jsonOrdered }] },
    });
  });
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'en-US');
  await page.goto(`/#/mydata/models/${fixture.model.id}/${version}/edit`);
  const header = page.locator('[data-slot="model-editor-header"]');
  await expect(header.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await header.getByRole('button', { name: 'Basic information', exact: true }).click();
  const metadata = page.getByRole('dialog').last();
  await metadata
    .locator('[data-slot="multi-lang-field"] textarea')
    .first()
    .fill('Parent draft stays');
  await metadata.getByRole('button', { name: 'Apply to model', exact: true }).click();
  await page.locator('.react-flow__node[data-id="parity-process"]').click();
  await page
    .getByRole('button', { name: 'Process information', exact: true })
    .filter({ visible: true })
    .click();
  const process = page.getByRole('dialog').filter({
    has: page.getByRole('heading', {
      name: getLocaleMessage('en-US', 'pages.process.drawer.title.edit'),
      exact: true,
    }),
  });
  await expect(process).toBeVisible();
  await expect(process.getByRole('button', { name: 'Copy ID' })).toHaveText(fixture.source.id);
  await expect(process.getByText(version, { exact: true }).first()).toBeVisible();
  await expect(process.getByRole('button', { name: 'Submit for Review', exact: true })).toHaveCount(
    0,
  );
  const name = process.locator('[data-slot="multi-lang-field"] textarea').first();
  await expect(name).not.toHaveValue('');
  await name.fill('Updated node process');
  await process.getByRole('button', { name: 'Save process', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(header).toContainText('Parent draft stays');
  await expect(header).toContainText('Unsaved changes');
  await expect(page.locator('.react-flow__node[data-id="parity-process"]')).toContainText(
    'Updated node process',
  );
  expect(fixture.saves).toEqual([]);
  expect(fixture.getCurrent().json_ordered).toEqual(fixture.original.json_ordered);
});

for (const foreignModel of [false, true]) {
  test(
    foreignModel
      ? 'an owned Result never grants editing authority over a foreign exact source Model'
      : 'an owned linked Result opens its exact source Model and returns to the parent after saving',
    async ({ page }) => {
      const fixture = await installCalculatedModel(page);
      const child = clone(fixture.original);
      child.id = datasetRow('lifecyclemodel', 1).id;
      child.version = '03.01.023';
      child.user_id = foreignModel ? '55555555-5555-4555-8555-555555555555' : USER_ID;
      child.json_ordered = clone(datasetRow('lifecyclemodel', 1).json);
      child.json_ordered.lifeCycleModelDataSet.administrativeInformation.publicationAndOwnership[
        'common:dataSetVersion'
      ] = child.version;
      child.json_ordered.lifeCycleModelDataSet.lifeCycleModelInformation.quantitativeReference = {
        referenceToReferenceProcess: '0',
      };
      const input = datasetRow('process', 1);
      input.json = clone(fixture.source.json);
      normalizeFixtureIdentity(input, 'processDataSet', 'processInformation');
      input.json.processDataSet.processInformation.dataSetInformation['common:UUID'] = input.id;
      child.json_ordered.lifeCycleModelDataSet.lifeCycleModelInformation.technology = {
        processes: {
          processInstance: [
            {
              '@dataSetInternalID': '0',
              '@multiplicationFactor': '3',
              referenceToProcess: {
                '@refObjectId': input.id,
                '@version': version,
                '@type': 'process data set',
              },
            },
          ],
        },
      };
      child.json_ordered.lifeCycleModelDataSet.lifeCycleModelInformation.dataSetInformation.referenceToResultingProcess =
        { '@refObjectId': fixture.source.id, '@version': version, '@type': 'process data set' };
      child.json_tg.submodels = [{ id: fixture.source.id, version, type: 'primary' }];
      child.json_tg.xflow.nodes[0]!.id = 'linked-input';
      child.json_tg.xflow.nodes[0]!.data.id = input.id;
      Object.assign(fixture.source, { model_id: child.id, model_version: child.version });
      fixture.registerModel(child);
      fixture.registerProcess(input);
      await signInViaUi(page);
      await selectAppLocaleThroughUi(page, 'en-US');
      await page.goto(`/#/mydata/models/${fixture.model.id}/${version}/edit`);
      await expect(
        page
          .locator('[data-slot="model-editor-header"]')
          .getByRole('button', { name: 'Save', exact: true }),
      ).toBeEnabled();
      await page.locator('.react-flow__node[data-id="parity-process"]').click();
      await page
        .getByRole('button', { name: 'Process information', exact: true })
        .filter({ visible: true })
        .click();
      const linked = page.getByRole('dialog').filter({
        has: page.getByRole('heading', { name: foreignModel ? /View Model/ : /Edit Model/ }),
      });
      await expect(linked).toBeVisible();
      await expect(linked).toContainText(child.id);
      await expect(linked).toContainText(child.version);
      if (foreignModel) {
        await expect(linked.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
        expect(
          fixture.inspectionTargets.filter((key) => key === child.id + '@' + child.version),
        ).toEqual([]);
        await linked.getByRole('button', { name: 'Close', exact: true }).click();
      } else {
        const save = linked.getByRole('button', { name: 'Save', exact: true });
        await expect(save).toBeEnabled();
        await save.click({ trial: true });
        const node = linked.locator('.react-flow__node[data-id="linked-input"]');
        await expect(node).toBeVisible();
        await expect(node).toBeInViewport({ ratio: 1 });
        await node.click({ trial: true });
        await expect
          .poll(() =>
            node.evaluate(async (element) => {
              const rect = JSON.stringify(element.getBoundingClientRect().toJSON());
              await new Promise<void>((resolve) => {
                requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
              });
              return rect === JSON.stringify(element.getBoundingClientRect().toJSON());
            }),
          )
          .toBe(true);
        const beforeDrag = await node.getAttribute('style');
        const beforePosition = await renderedNodePosition(node);
        const bounds = await node.boundingBox();
        expect(bounds).not.toBeNull();
        await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + 15);
        await page.mouse.down();
        await page.mouse.move(bounds!.x + bounds!.width / 2 + 60, bounds!.y + 60, { steps: 8 });
        await page.mouse.up();
        await expect(node).toBeVisible();
        await expect.poll(() => node.getAttribute('style')).not.toBe(beforeDrag);
        const movedPosition = await renderedNodePosition(node);
        expect(movedPosition).not.toEqual(beforePosition);
        await expect(linked.locator('[data-slot="model-editor-header"]')).toContainText(
          'Unsaved changes',
        );
        await save.click();
        await expect.poll(() => fixture.saves.length).toBe(1);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        expect(fixture.saves[0].modelId).toBe(child.id);
        expect(fixture.saves[0].version).toBe(child.version);
        expect(fixture.saves[0].parent.jsonOrdered).toEqual(child.json_ordered);
        expect(
          fixture.saves[0].parent.jsonOrdered.lifeCycleModelDataSet.lifeCycleModelInformation
            .dataSetInformation['common:UUID'],
        ).toBe(child.id);
        expect(
          fixture.saves[0].parent.jsonOrdered.lifeCycleModelDataSet.administrativeInformation
            .publicationAndOwnership['common:dataSetVersion'],
        ).toBe(child.version);
        expect(fixture.saves[0].parent.jsonTg.xflow.nodes[0]).toMatchObject({
          x: Math.round(movedPosition.x),
          y: Math.round(movedPosition.y),
        });
        expect(
          fixture.inspectionTargets.filter((key) => key === child.id + '@' + child.version),
        ).toHaveLength(3);
      }
      const root = page.locator('[data-slot="model-editor-header"]');
      await expect(root).toContainText(fixture.model.id);
      await expect(root).not.toContainText('Unsaved changes');
      expect(fixture.getCurrent().json_ordered).toEqual(fixture.original.json_ordered);
    },
  );
}

test('validation report isolates model metadata from linked result process fields', async ({
  page,
}) => {
  const fixture = await installCalculatedModel(page);
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await page.goto('/#/mydata/models/' + fixture.model.id + '/' + version + '/edit');
  await page
    .locator('[data-slot="model-editor-header"]')
    .getByRole('button', { name: '数据校验', exact: true })
    .click();
  const report = page.getByRole('dialog', { name: /校验问题/ });
  await expect(report).toBeVisible();
  const routeErrors = report.getByRole('listitem').filter({ hasText: '处理、标准、路线' });
  await expect(routeErrors).toHaveCount(2);
  await expect(routeErrors.last().getByRole('button', { name: '定位' })).toHaveCount(0);
  await routeErrors.first().getByRole('button', { name: '定位' }).click();
  await expect(report).toBeHidden();
  const input = page.locator('[data-validation-field=treatmentStandardsRoutes] textarea');
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
});
