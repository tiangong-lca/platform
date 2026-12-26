import { getContactTableAll, getContactTablePgroongaSearch } from '@/services/contacts/api';
import { getSourceTableAll, getSourceTablePgroongaSearch } from '@/services/sources/api';
import { getUnitGroupTableAll, getUnitGroupTablePgroongaSearch } from '@/services/unitgroups/api';
import {
  getFlowpropertyTableAll,
  getFlowpropertyTablePgroongaSearch,
} from '@/services/flowproperties/api';
import { getFlowTableAll, getFlowTablePgroongaSearch } from '@/services/flows/api';
import { getProcessTableAll, getProcessTablePgroongaSearch } from '@/services/processes/api';
import {
  getLifeCycleModelTableAll,
  getLifeCycleModelTablePgroongaSearch,
} from '@/services/lifeCycleModels/api';
import { getAllVersions } from '@/services/general/api';
import { toDatasetVersionSelectRow } from '@/services/datasetCatalog/api';
import {
  flowClassification,
  listClassification,
  rowClassifications,
} from '@/services/classifications/list';
import { buildLifeCycleModelSubmodelRecord } from '@/services/lifeCycleModels/submodelRecord';
import { ALL_VERSIONS_COLUMNS_SQL } from '@/features/datasets/shared/datasetOptions';
import { PROCESS_ALL_VERSIONS_COLUMNS_SQL } from '@/features/datasets/processes/processOptions';
import { LIFECYCLE_MODEL_ALL_VERSIONS_COLUMNS_SQL } from '@/features/datasets/lifecyclemodels/lifecycleModelGraphUtils';

const { rpc, from, tree } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  tree: [
    {
      id: 'A',
      value: 'Alpha',
      label: '甲',
      children: [{ id: '1', value: 'One', label: '一', children: [] }],
    },
  ],
}));
vi.mock('@/services/supabase', () => ({
  supabase: {
    rpc,
    from,
    auth: { getSession: async () => ({ data: { session: { user: { id: 'user' } } } }) },
  },
}));
vi.mock('@/services/classifications/cache', () => ({
  getCachedClassificationData: async () => tree,
  getCachedFlowCategorizationAll: async () => ({ category: tree, categoryElementaryFlow: [] }),
}));
vi.mock('@/services/classifications/api', () => ({
  getILCDClassification: async () => ({ data: tree }),
  getILCDFlowCategorizationAll: async () => ({
    data: { category: tree, categoryElementaryFlow: [] },
  }),
}));
vi.mock('@/services/locations/cache', () => ({ getCachedLocationData: async () => [] }));
vi.mock('@/services/locations/api', () => ({
  getILCDLocationByValues: async () => ({ data: [] }),
}));

const classes = [
  { '@level': '0', '@classId': 'A', '#text': 'Alpha' },
  { '@level': '1', '@classId': '1', '#text': 'One' },
];
const secondary = {
  '@name': 'ILCD',
  'common:class': [{ '@level': '0', '@classId': 'B', '#text': 'Second' }],
  'common:other': { note: 'Retain' },
};
const columns = {
  ...ALL_VERSIONS_COLUMNS_SQL,
  processes: PROCESS_ALL_VERSIONS_COLUMNS_SQL,
  lifecyclemodels: LIFECYCLE_MODEL_ALL_VERSIONS_COLUMNS_SQL,
};
const filters = { classification: [{ scope: 'classification' as const, code: 'A' }] };
const target = { id: 'id', version: '01.00.000', total_count: 1 };

it.each([
  [
    'processes',
    'processDataSet',
    'processInformation',
    'ISIC',
    getProcessTableAll,
    getProcessTablePgroongaSearch,
  ],
  ['flows', 'flowDataSet', 'flowInformation', 'CPC', getFlowTableAll, getFlowTablePgroongaSearch],
  [
    'lifecyclemodels',
    'lifeCycleModelDataSet',
    'lifeCycleModelInformation',
    'ISIC Rev.5',
    getLifeCycleModelTableAll,
    getLifeCycleModelTablePgroongaSearch,
  ],
  [
    'contacts',
    'contactDataSet',
    'contactInformation',
    'ILCD',
    getContactTableAll,
    getContactTablePgroongaSearch,
  ],
  [
    'sources',
    'sourceDataSet',
    'sourceInformation',
    'ILCD',
    getSourceTableAll,
    getSourceTablePgroongaSearch,
  ],
  [
    'unitgroups',
    'unitGroupDataSet',
    'unitGroupInformation',
    'ILCD',
    getUnitGroupTableAll,
    getUnitGroupTablePgroongaSearch,
  ],
  [
    'flowproperties',
    'flowPropertyDataSet',
    'flowPropertiesInformation',
    'ILCD',
    getFlowpropertyTableAll,
    getFlowpropertyTablePgroongaSearch,
  ],
] as const)(
  'localizes repeated %s systems in list, search and both version readers',
  async (table, root, info, name, list, search) => {
    const builtIn = { '@name': name, 'common:class': classes };
    const systems =
      table === 'flows'
        ? [builtIn, { ...secondary, '@name': 'CPC' }]
        : table === 'processes'
          ? [builtIn, secondary]
          : [{ ...secondary, '@name': 'Custom' }, builtIn];
    const classificationInformation = { 'common:classification': systems };
    const row = {
      ...target,
      json: { [root]: { [info]: { dataSetInformation: { classificationInformation } } } },
    };
    const projected = toDatasetVersionSelectRow(table, row);
    expect(projected['common:classification']).toEqual(systems);
    expect(projected['common:class']).toEqual(classes);
    rpc.mockResolvedValue({ data: [row], error: null });
    const versions = (params: Partial<typeof filters>) =>
      getAllVersions(columns[table], table, target.id, params, {}, 'zh', 'tg');
    for (const result of [
      await list({}, {}, 'zh', 'tg', ''),
      await list(filters, {}, 'zh', 'tg', ''),
      await search({}, 'zh', 'tg', 'alpha', {}),
      await versions(filters),
    ]) {
      expect(result?.data?.[0]).toMatchObject({ classification: '甲 > 一' });
    }
    const select = vi.fn().mockReturnThis();
    from.mockReturnValue({
      select,
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      data: [
        {
          ...target,
          ...(table === 'flows'
            ? { classificationInformation }
            : { 'common:classification': systems }),
        },
        { ...target, 'common:classification': builtIn },
        { ...target, 'common:class': classes },
      ],
      count: 3,
    });
    expect((await versions({})).data.map((row: any) => row.classification)).toEqual([
      '甲 > 一',
      '甲 > 一',
      '甲 > 一',
    ]);
    expect(select.mock.calls[0][0]).not.toContain('->"common:classification"->"common:class"');
    expect(select.mock.calls[0][0]).toContain(
      table === 'flows' ? '->classificationInformation,' : '->"common:classification",',
    );
  },
);

it('never translates a named external hierarchy with local codes and skips empty systems', () => {
  const imported = { '@name': 'ISIC Rev.4', 'common:class': classes };
  expect(listClassification(undefined, 'Process', tree).text).toBe('-');
  expect(listClassification({ 'common:class': classes[1] }, 'Process', tree).text).toBe('One');
  expect(listClassification([{}, { 'common:class': {} }, imported], 'Process', tree).text).toBe(
    'ISIC Rev.4: Alpha > One',
  );
  expect(
    listClassification({ '@classes': '../Custom.xml', 'common:class': classes }, 'Process', tree)
      .text,
  ).toBe('../Custom.xml: Alpha > One');
  expect(listClassification([imported, { 'common:class': classes }], 'Process', tree)).toEqual({
    text: '甲 > 一',
    path: classes,
  });
  expect(
    listClassification(rowClassifications({ 'common:class': classes }), 'Process', tree).text,
  ).toBe('甲 > 一');
  expect(
    flowClassification(
      { 'common:classification': { 'common:class': classes } },
      'Waste flow',
      null,
    ),
  ).toBe('Alpha > One');
  expect(
    flowClassification(
      {
        classificationInformation: {
          'common:elementaryFlowCategorization': {
            'common:category': { '@level': '0', '@catId': 'air', '#text': 'Air' },
          },
        },
      },
      'Elementary flow',
      null,
    ),
  ).toBe('Air');
});

it('carries the full model classification into generated processes', () => {
  const systems = [{ '@name': 'ISIC Rev.5', 'common:class': classes }, secondary];
  const record = buildLifeCycleModelSubmodelRecord({
    option: 'create',
    modelId: 'model',
    type: 'primary',
    baseName: [],
    newExchanges: [],
    lciaResults: [],
    lciaReport: null,
    refProcesses: [],
    finalId: {
      nodeId: 'node',
      processId: 'process',
      allocatedExchangeFlowId: 'flow',
      allocatedExchangeDirection: 'Output',
    },
    lifeCycleModelJsonOrdered: {
      lifeCycleModelDataSet: {
        lifeCycleModelInformation: {
          dataSetInformation: { classificationInformation: { 'common:classification': systems } },
        },
      },
    },
  });
  expect(
    record.data.processDataSet.processInformation.dataSetInformation.classificationInformation[
      'common:classification'
    ],
  ).toEqual(systems);
});
