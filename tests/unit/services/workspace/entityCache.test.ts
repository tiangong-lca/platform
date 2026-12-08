import * as models from '@/services/lifeCycleModels/api';
import * as contacts from '@/services/contacts/api';
import * as properties from '@/services/flowproperties/api';
import * as flows from '@/services/flows/api';
import * as processes from '@/services/processes/api';
import * as sources from '@/services/sources/api';
import * as units from '@/services/unitgroups/api';
import {
  extractEntitySummary,
  fetchEntityDetailCached,
  getEntityCacheRevision,
  invalidateEntityCache,
  listRecentEntities,
  makeEntityKey,
  parseEntityKey,
  searchEntitiesQuick,
  subscribeEntityCache,
} from '@/services/workspace/entityCache';
import contactFixture from '../../../data-workflows/fixtures/data/contacts/002_check_data_success.json';
import propertyFixture from '../../../data-workflows/fixtures/data/flowProperties/002_check_data_success.json';
import flowFixture from '../../../data-workflows/fixtures/data/flows/002_check_data_success.json';
import processFixture from '../../../data-workflows/fixtures/data/processes/002_check_data_success.json';
import sourceFixture from '../../../data-workflows/fixtures/data/sources/002_check_data_success.json';
import unitFixture from '../../../data-workflows/fixtures/data/unitgroups/002_check_data_success.json';

type DatasetEntityType = import('@/services/workspace/types').DatasetEntityType;

jest.mock('@/services/lifeCycleModels/api', () => ({
  getLifeCycleModelDetail: jest.fn(),
  getLifeCycleModelTableAll: jest.fn(),
  lifeCycleModel_hybrid_search: jest.fn(),
}));
jest.mock('@/services/processes/api', () => ({
  getProcessDetail: jest.fn(),
  getProcessTableAll: jest.fn(),
  getProcessTablePgroongaSearch: jest.fn(),
}));
jest.mock('@/services/flows/api', () => ({
  getFlowDetail: jest.fn(),
  getFlowTableAll: jest.fn(),
  flow_hybrid_search: jest.fn(),
}));
jest.mock('@/services/flowproperties/api', () => ({
  getFlowpropertyDetail: jest.fn(),
  getFlowpropertyTableAll: jest.fn(),
  flowproperty_hybrid_search: jest.fn(),
}));
jest.mock('@/services/unitgroups/api', () => ({
  getUnitGroupDetail: jest.fn(),
  getUnitGroupTableAll: jest.fn(),
  unitgroup_hybrid_search: jest.fn(),
}));
jest.mock('@/services/contacts/api', () => ({
  getContactDetail: jest.fn(),
  getContactTableAll: jest.fn(),
  contact_hybrid_search: jest.fn(),
}));
jest.mock('@/services/sources/api', () => ({
  getSourceDetail: jest.fn(),
  getSourceTableAll: jest.fn(),
  source_hybrid_search: jest.fn(),
}));

const version = '01.00.000';
const languages = [
  { '@xml:lang': 'en', '#text': 'English name' },
  { '@xml:lang': 'de', '#text': 'Deutscher Name' },
];
const entries = (
  [
    [
      'process',
      'processDataSet',
      'processInformation',
      processes.getProcessDetail,
      processes.getProcessTablePgroongaSearch,
      processes.getProcessTableAll,
      processFixture,
    ],
    [
      'flow',
      'flowDataSet',
      'flowInformation',
      flows.getFlowDetail,
      flows.flow_hybrid_search,
      flows.getFlowTableAll,
      flowFixture,
    ],
    [
      'flowproperty',
      'flowPropertyDataSet',
      'flowPropertiesInformation',
      properties.getFlowpropertyDetail,
      properties.flowproperty_hybrid_search,
      properties.getFlowpropertyTableAll,
      propertyFixture,
    ],
    [
      'unitgroup',
      'unitGroupDataSet',
      'unitGroupInformation',
      units.getUnitGroupDetail,
      units.unitgroup_hybrid_search,
      units.getUnitGroupTableAll,
      unitFixture,
    ],
    [
      'contact',
      'contactDataSet',
      'contactInformation',
      contacts.getContactDetail,
      contacts.contact_hybrid_search,
      contacts.getContactTableAll,
      contactFixture,
    ],
    [
      'source',
      'sourceDataSet',
      'sourceInformation',
      sources.getSourceDetail,
      sources.source_hybrid_search,
      sources.getSourceTableAll,
      sourceFixture,
    ],
  ] as const
).map(([type, root, informationKey, fetcher, search, list, fixture]) => ({
  type,
  root,
  informationKey,
  fetcher: fetcher as jest.Mock,
  search: search as jest.Mock,
  list: list as jest.Mock,
  fixture,
}));

function detail(type: DatasetEntityType = 'process', id = 'a', v = version) {
  const entry = entries.find((entry) => entry.type === type)!;
  return {
    data: {
      id,
      version: v,
      json: {
        [entry.root]: {
          [entry.informationKey]: { dataSetInformation: { 'common:name': languages } },
        },
      },
    },
    success: true,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  invalidateEntityCache();
  jest.resetAllMocks();
  entries.forEach(({ type, fetcher }) => jest.mocked(fetcher).mockResolvedValue(detail(type)));
});

afterEach(() => {
  jest.restoreAllMocks();
  invalidateEntityCache();
});

describe('entity identity and detail cache', () => {
  it('evicts the oldest of more than fifty recent details and refreshes recency on cache hits', async () => {
    for (let index = 0; index < 51; index += 1) {
      await fetchEntityDetailCached('process', String(index), version);
    }
    const recent = () => listRecentEntities('process', 'en').map((item) => item.id);
    expect(recent()).toHaveLength(50);
    expect(recent()).not.toContain('0');
    await fetchEntityDetailCached('process', '1', version);
    expect(recent()[0]).toBe('1');
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(51);
  });
  it.each(entries)(
    'round-trips the $type entity key and delegates its detail API',
    async ({ type, fetcher }) => {
      expect(parseEntityKey(makeEntityKey(type, 'a', version))).toEqual({ type, id: 'a', version });
      const result = await fetchEntityDetailCached(type, 'a', version);
      expect(result).toEqual(detail(type));
      expect(fetcher).toHaveBeenCalledWith('a', version);
    },
  );

  it.each([
    '',
    'process:a',
    'unknown:a:1',
    'process::1',
    'process:a:',
    'process:a:1:extra',
    '__proto__:a:1',
    'toString:a:1',
  ])('rejects malformed keys: %s', (key) => {
    expect(parseEntityKey(key)).toBeNull();
  });

  it('deduplicates in-flight requests and caches a successful response', async () => {
    const pending = deferred<any>();
    (processes.getProcessDetail as jest.Mock).mockReturnValueOnce(pending.promise);
    const first = fetchEntityDetailCached('process', 'a', version);
    const second = fetchEntityDetailCached('process', 'a', version);
    expect(second).toBe(first);
    pending.resolve(detail());
    const result = await first;
    expect(await fetchEntityDetailCached('process', 'a', version)).toBe(result);
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(1);
  });

  it('expires at 60 seconds measured from request completion', async () => {
    let now = 100;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const pending = deferred<any>();
    (processes.getProcessDetail as jest.Mock).mockReturnValueOnce(pending.promise);
    const request = fetchEntityDetailCached('process', 'a', version);
    now += 20_000;
    pending.resolve(detail());
    await request;
    now += 59_999;
    await fetchEntityDetailCached('process', 'a', version);
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(1);
    now += 1;
    await fetchEntityDetailCached('process', 'a', version);
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(2);
  });

  it('forces a refresh while still deduplicating pending refreshes', async () => {
    await fetchEntityDetailCached('process', 'a', version);
    const first = fetchEntityDetailCached('process', 'a', version, { force: true });
    expect(fetchEntityDetailCached('process', 'a', version, { force: true })).toBe(first);
    await first;
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(2);
  });

  it('invalidates exact versions, then an entity, a type and the entire cache', async () => {
    const load = () =>
      Promise.all([
        fetchEntityDetailCached('process', 'a', version),
        fetchEntityDetailCached('process', 'a', '02.00.000'),
        fetchEntityDetailCached('process', 'b', version),
        fetchEntityDetailCached('flow', 'a', version),
      ]);
    await load();
    invalidateEntityCache('process', 'a', version);
    await load();
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(4);
    expect(flows.getFlowDetail).toHaveBeenCalledTimes(1);
    invalidateEntityCache('process', 'a');
    await load();
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(6);
    invalidateEntityCache('process');
    await load();
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(9);
    invalidateEntityCache();
    await load();
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(12);
    expect(flows.getFlowDetail).toHaveBeenCalledTimes(2);
  });

  it.each(['old-first', 'new-first'] as const)(
    'rejects stale cache writes after invalidation (%s)',
    async (order) => {
      const old = deferred<any>();
      const fresh = deferred<any>();
      (processes.getProcessDetail as jest.Mock)
        .mockReturnValueOnce(old.promise)
        .mockReturnValueOnce(fresh.promise);
      const oldRequest = fetchEntityDetailCached('process', 'a', version);
      await Promise.resolve();
      invalidateEntityCache('process', 'a');
      const newRequest = fetchEntityDetailCached('process', 'a', version);
      const newData = detail();
      newData.data.json.processDataSet.processInformation.dataSetInformation['common:name'] = [
        { '@xml:lang': 'en', '#text': 'Fresh' },
      ];
      if (order === 'old-first') {
        old.resolve(detail());
        await oldRequest;
      }
      fresh.resolve(newData);
      const current = await newRequest;
      if (order === 'new-first') {
        old.resolve(detail());
        await oldRequest;
      }
      expect(await fetchEntityDetailCached('process', 'a', version)).toBe(current);
      expect(listRecentEntities('process', 'en')[0].name).toBe('Fresh');
      expect(processes.getProcessDetail).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    undefined,
    null,
    {},
    { data: null, success: true },
    { data: [], success: true },
    { data: { json: null }, success: true },
    { data: { json: '{bad' }, success: true },
    { data: { json: {} }, success: true },
    { ...detail(), success: false },
    { ...detail(), error: { message: 'denied' } },
  ])('safely rejects unreadable details without caching them: %p', async (response) => {
    (processes.getProcessDetail as jest.Mock).mockResolvedValue(response);
    expect(await fetchEntityDetailCached('process', 'a', version)).toEqual({
      data: null,
      success: false,
    });
    await fetchEntityDetailCached('process', 'a', version);
    expect(processes.getProcessDetail).toHaveBeenCalledTimes(2);
    expect(listRecentEntities('process', 'en')).toEqual([]);
  });

  it('recovers from a rejected request and accepts readable partial/string JSON', async () => {
    (processes.getProcessDetail as jest.Mock)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ data: { json: JSON.stringify(detail().data.json) }, success: true });
    expect(await fetchEntityDetailCached('process', 'a', version)).toEqual({
      data: null,
      success: false,
    });
    expect(await fetchEntityDetailCached('process', 'a', version)).toMatchObject({
      success: true,
      data: { json: detail().data.json },
    });
    expect(listRecentEntities('process', 'en')[0]).toMatchObject({
      id: 'a',
      version,
      name: 'English name',
    });
  });

  it('notifies every invalidation and supports unsubscribing', () => {
    const listener = jest.fn();
    const other = jest.fn();
    const revision = getEntityCacheRevision();
    const unsubscribe = subscribeEntityCache(listener);
    const stopOther = subscribeEntityCache(other);
    invalidateEntityCache('source', 'missing');
    invalidateEntityCache();
    expect(getEntityCacheRevision()).toBe(revision + 2);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(other).toHaveBeenCalledTimes(2);
    unsubscribe();
    invalidateEntityCache();
    expect(listener).toHaveBeenCalledTimes(2);
    stopOther();
  });

  it('lists recently fetched entities by recency, filters by type and relocalizes them', async () => {
    (processes.getProcessDetail as jest.Mock)
      .mockResolvedValueOnce(detail('process', 'a'))
      .mockResolvedValueOnce(detail('process', 'b'));
    await fetchEntityDetailCached('process', 'a', version);
    await fetchEntityDetailCached('flow', 'a', version);
    await fetchEntityDetailCached('process', 'b', version);
    expect(listRecentEntities('process', 'de-DE').map((item) => [item.id, item.name])).toEqual([
      ['b', 'Deutscher Name'],
      ['a', 'Deutscher Name'],
    ]);
    invalidateEntityCache('process', 'b');
    expect(listRecentEntities('process', 'en')).toHaveLength(1);
    invalidateEntityCache();
    expect(listRecentEntities('process', 'en')).toEqual([]);
  });
});

describe('entity summaries and direct references', () => {
  it.each(entries)(
    'extracts names, metadata and flags for $type',
    ({ type, root, informationKey }) => {
      const response = detail(type);
      const dataset: any = response.data.json[root];
      const information = dataset[informationKey];
      const data = information.dataSetInformation;
      if (type === 'process' || type === 'flow') {
        delete data['common:name'];
        data.name = {
          baseName: languages,
          treatmentStandardsRoutes: { '@xml:lang': 'de', '#text': 'Behandlung' },
        };
      }
      if (type === 'source') {
        data['common:shortName'] = data['common:name'];
        delete data['common:name'];
        data.sourceCitation = 'Citation';
      }
      if (type === 'contact') data.email = 'contact@example.test';
      data.classificationInformation = {
        'common:classification': { 'common:class': [{ '#text': 'Parent' }, { '#text': 'Child' }] },
      };
      dataset.units = { unit: { '@dataSetInternalID': '0', name: 'kg' } };
      information.quantitativeReference = { referenceToReferenceUnit: '0' };
      dataset.administrativeInformation = {
        publicationAndOwnership: { 'common:dataSetVersion': '02.00.000' },
      };
      Object.assign(response.data, { user_id: 'owner', state_code: 0, rule_verification: false });
      const summary = extractEntitySummary(type, response, 'de-DE');
      expect(summary).toMatchObject({
        name:
          type === 'process' || type === 'flow' ? 'Deutscher Name; Behandlung' : 'Deutscher Name',
        version,
        userId: 'owner',
        stateCode: 0,
        ruleVerification: false,
        classification: 'Parent / Child',
        refUnit: 'kg',
      });
      expect(summary.metadata).toContain('Parent / Child');
      expect(summary.metadata).toContain('kg');
      expect(extractEntitySummary(type, response.data.json, 'en').version).toBe('02.00.000');
    },
  );

  it.each(entries)(
    'reads the real $type fixture shape and its outbound references',
    ({ type, fixture }) => {
      const summary = extractEntitySummary(type, { json: fixture.jsonOrdered }, 'en');
      expect(summary.name).not.toBe('-');
      expect(summary.references.length).toBeGreaterThan(0);
      summary.references.forEach((ref) => {
        expect(ref.id).toBeTruthy();
        expect(ref.version).toBeTruthy();
        expect(ref.roleKey).toBeTruthy();
      });
    },
  );

  it('handles singleton and array references, deduplicates by role/version and skips invalid references', () => {
    const reference = {
      '@type': 'flow data set',
      '@refObjectId': 'flow',
      '@version': version,
      'common:shortDescription': languages,
    };
    const response = {
      json: {
        processDataSet: {
          exchanges: {
            exchange: [
              { referenceToFlowDataSet: reference },
              { referenceToFlowDataSet: { ...reference } },
              { referenceToFlowDataSet: { ...reference, '@version': '02.00.000' } },
            ],
          },
          modellingAndValidation: {
            referenceToDataSource: { '@refObjectId': 'source', '@version': version },
            unknown: { ...reference, '@type': 'LCIA method data set' },
            invalid: { ...reference, '@version': '' },
          },
        },
      },
    };
    expect(extractEntitySummary('process', response, 'de').references).toEqual([
      {
        roleKey: 'referenceToFlowDataSet',
        type: 'flow',
        id: 'flow',
        version,
        label: 'Deutscher Name',
      },
      {
        roleKey: 'referenceToFlowDataSet',
        type: 'flow',
        id: 'flow',
        version: '02.00.000',
        label: 'Deutscher Name',
      },
      { roleKey: 'referenceToDataSource', type: 'source', id: 'source', version, label: 'source' },
    ]);
  });

  it.each([
    null,
    undefined,
    [],
    {},
    { success: false, data: detail().data },
    { json: '{invalid' },
    { json: { processDataSet: { processInformation: null, exchanges: null } } },
  ])('safely summarizes partial data: %p', (value) => {
    expect(extractEntitySummary('process', value, 'fr-FR')).toMatchObject({
      name: '-',
      version: '',
      metadata: '',
      references: [],
    });
  });

  it('preserves camelCase flags, localized reference units and process dataset type', () => {
    const summary = extractEntitySummary(
      'process',
      {
        ...detail().data,
        userId: 'owner',
        stateCode: 100,
        ruleVerification: true,
        json: {
          processDataSet: {
            modellingAndValidation: {
              LCIMethodAndAllocation: { typeOfDataSet: 'Unit process, single operation' },
            },
          },
        },
      },
      'en',
    );
    expect(summary).toMatchObject({
      userId: 'owner',
      stateCode: 100,
      ruleVerification: true,
      typeOfDataSet: 'Unit process, single operation',
    });
    expect(summary.metadata).toContain('Unit process, single operation');
    const property = extractEntitySummary(
      'flowproperty',
      {
        json: {
          flowPropertyDataSet: {
            flowPropertiesInformation: {
              quantitativeReference: {
                referenceToReferenceUnitGroup: { 'common:shortDescription': languages },
              },
            },
          },
        },
      },
      'de',
    );
    expect(property.metadata).toBe('Deutscher Name');
  });
});

describe('quick entity search', () => {
  beforeEach(() =>
    entries.forEach(({ search, list }) => {
      jest.mocked(search).mockResolvedValue({ data: [], success: true });
      jest.mocked(list).mockResolvedValue({ data: [], success: true });
    }),
  );

  it.each(entries)(
    'delegates $type search and maps usable rows without mixing versions',
    async ({ type, search }) => {
      const row = {
        id: 'a',
        version,
        name: languages,
        classification: 'Class',
        user_id: 'owner',
        state_code: 0,
        rule_verification: false,
        refUnitName: 'kg',
        typeOfDataSet: 'Unit process',
      };
      jest.mocked(search).mockResolvedValue({
        data: [row, { ...row }, { ...row, version: '02.00.000' }, null, { id: 'incomplete' }],
        success: true,
      });
      const result = await searchEntitiesQuick(type, '  query  ', 'de', 'tg');
      expect(search).toHaveBeenCalledWith({ current: 1, pageSize: 20 }, 'de', 'tg', 'query', {});
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data[0]).toMatchObject({
        id: 'a',
        version,
        name: 'Deutscher Name',
        classification: 'Class',
        userId: 'owner',
        stateCode: 0,
        ruleVerification: false,
        refUnit: 'kg',
      });
      expect(listRecentEntities(type, 'en')).toEqual([]);
    },
  );

  it.each(entries)(
    'uses the $type table API for an empty keyword and preserves explicit data sources',
    async ({ type, search, list }) => {
      expect(await searchEntitiesQuick(type, '  ', 'en', 'tg')).toEqual({
        data: [],
        success: true,
      });
      expect(list).toHaveBeenCalledWith(
        { current: 1, pageSize: 20 },
        { modified_at: 'descend' },
        'en',
        'tg',
        [],
      );
      expect(search).not.toHaveBeenCalled();
      expect(list).toHaveBeenCalledTimes(1);
    },
  );

  it('falls back from my to tg only when my has no usable results', async () => {
    (sources.source_hybrid_search as jest.Mock)
      .mockResolvedValueOnce({ data: [{ id: 'incomplete' }], success: true })
      .mockResolvedValueOnce({
        data: [{ id: 'source', version, shortName: 'Citation' }],
        success: true,
      });
    expect(await searchEntitiesQuick('source', 'citation', 'en')).toMatchObject({
      success: true,
      data: [{ id: 'source', name: 'Citation' }],
    });
    expect((sources.source_hybrid_search as jest.Mock).mock.calls.map((call) => call[2])).toEqual([
      'my',
      'tg',
    ]);
    (contacts.contact_hybrid_search as jest.Mock).mockResolvedValue({
      data: [{ id: 'contact', version, name: 'Person' }],
      success: true,
    });
    await searchEntitiesQuick('contact', 'person', 'en');
    expect(contacts.contact_hybrid_search).toHaveBeenCalledTimes(1);
  });

  it('can recover through the public fallback after a private request rejects', async () => {
    (flows.flow_hybrid_search as jest.Mock)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ data: [{ id: 'a', version, name: 'Flow' }], success: true });
    expect(await searchEntitiesQuick('flow', 'flow', 'en')).toMatchObject({
      success: true,
      data: [{ name: 'Flow' }],
    });
  });

  it.each([
    undefined,
    null,
    {},
    { data: null, success: true },
    { data: 'not rows', success: true },
    { data: [], success: false },
  ])('returns a safe failure for malformed or failed search responses: %p', async (response) => {
    (processes.getProcessTablePgroongaSearch as jest.Mock).mockResolvedValue(response);
    expect(await searchEntitiesQuick('process', 'query', 'en')).toEqual({
      data: [],
      success: false,
    });
  });

  it('distinguishes successful empty results from total failure', async () => {
    expect(await searchEntitiesQuick('process', '', 'en')).toEqual({ data: [], success: true });
    jest.mocked(processes.getProcessTableAll).mockRejectedValue(new Error('offline'));
    expect(await searchEntitiesQuick('process', '', 'en')).toEqual({ data: [], success: false });
  });

  it('maps the existing Flow list flowType field to the quick-option dataset type', async () => {
    (flows.getFlowTableAll as jest.Mock).mockResolvedValue({
      data: [{ id: 'flow', version, name: 'Water', flowType: 'Elementary flow' }],
      success: true,
    });
    expect((await searchEntitiesQuick('flow', '', 'en', 'tg')).data[0]).toMatchObject({
      typeOfDataSet: 'Elementary flow',
    });
    expect(
      extractEntitySummary(
        'flow',
        {
          json: {
            flowDataSet: {
              modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Elementary flow' } },
            },
          },
        },
        'en',
      ).typeOfDataSet,
    ).toBe('Elementary flow');
  });
});

describe('lifecycle model cache integration', () => {
  it('loads and summarizes a Model name and its JSON references', async () => {
    const data = {
      id: 'model',
      version,
      json: {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            dataSetInformation: {
              name: {
                baseName: 'Model',
                treatmentStandardsRoutes: 'Route',
                mixAndLocationTypes: 'Mix',
                functionalUnitFlowProperties: 'Unit',
              },
              referenceToResultingProcess: {
                '@type': 'process data set',
                '@refObjectId': 'process',
                '@version': version,
              },
            },
          },
          administrativeInformation: {
            reference: {
              '@type': 'lifeCycleModel data set',
              '@refObjectId': 'parent',
              '@version': version,
            },
          },
        },
      },
    };
    (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValue({ data, success: true });
    const result = await fetchEntityDetailCached('lifecyclemodel', 'model', version);
    expect(models.getLifeCycleModelDetail).toHaveBeenCalledWith('model', version);
    const summary = extractEntitySummary('lifecyclemodel', result, 'en-US');
    expect(summary.name).toBe('Model; Route; Mix; Unit');
    expect(summary.references.map((ref) => ref.type)).toEqual(['process', 'lifecyclemodel']);
    expect(parseEntityKey('lifecyclemodel:model:01.00.000')).toEqual({
      type: 'lifecyclemodel',
      id: 'model',
      version,
    });
  });

  it('routes Model listing and search to their service APIs', async () => {
    (models.getLifeCycleModelTableAll as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ id: 'model', version, name: 'Model' }],
    });
    expect((await searchEntitiesQuick('lifecyclemodel', '', 'en-US')).data[0].id).toBe('model');
    expect(models.getLifeCycleModelTableAll).toHaveBeenCalledWith(
      { current: 1, pageSize: 20 },
      { modified_at: 'descend' },
      'en-US',
      'my',
      '',
    );
    (models.lifeCycleModel_hybrid_search as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ id: 'model', version, name: 'Model' }],
    });
    await searchEntitiesQuick('lifecyclemodel', 'Model', 'en-US');
    expect(models.lifeCycleModel_hybrid_search).toHaveBeenCalledWith(
      { current: 1, pageSize: 20 },
      'en-US',
      'my',
      'Model',
      {},
    );
  });
});
