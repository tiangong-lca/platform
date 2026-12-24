import type { MockInstance } from 'vitest';
/**
 * Tests for unit group service API functions
 * Path: src/services/unitgroups/api.ts
 */

import {
  createUnitGroup,
  createUnitGroupVersion,
  deleteUnitGroup,
  getReferenceUnit,
  getReferenceUnits,
  getUnitGroupDetail,
  getUnitGroupTableAll,
  getUnitGroupTablePgroongaSearch,
  getUnitGroupTableUuidMentionSearch,
  unitgroup_hybrid_search,
  updateUnitGroup,
} from '@/services/unitgroups/api';

vi.mock('@tiangong-lca/tidas-sdk/core', () => ({
  __esModule: true,
  createUnitGroup: vi.fn().mockReturnValue({
    validateEnhanced: vi.fn().mockReturnValue({ success: true }),
  }),
}));

vi.mock('@/services/unitgroups/util', () => ({
  genUnitGroupJsonOrdered: vi.fn(),
}));

const { genUnitGroupJsonOrdered: mockGenUnitGroupJsonOrdered } = await vi.importMock<any>(
  '@/services/unitgroups/util',
);

vi.mock('@/services/general/util', () => ({
  classificationToString: vi.fn(),
  genLocalizedClassification: vi.fn(),
  getLangText: vi.fn(),
  jsonToList: vi.fn(),
}));

const {
  classificationToString: mockClassificationToString,
  genLocalizedClassification: mockGenLocalizedClassification,
  getLangText: mockGetLangText,
  jsonToList: mockJsonToList,
} = await vi.importMock<any>('@/services/general/util');

vi.mock('@/services/classifications/cache', () => ({
  getCachedClassificationData: vi.fn(),
  ilcdCache: {
    get: vi.fn(),
    set: vi.fn(),
    clear: vi.fn(),
  },
}));

const { getCachedClassificationData: mockGetCachedClassificationData } = await vi.importMock<any>(
  '@/services/classifications/cache',
);

vi.mock('@/services/general/api', () => ({
  attachLangNormalizationMetadata: vi.fn(),
  buildLangNormalizationMetadata: vi.fn(),
  getDataDetail: vi.fn(),
  getTeamIdByUserId: vi.fn(),
  invokeDatasetCommand: vi.fn(),
  invokeDatasetCreateVersion: vi.fn(),
  normalizeLangPayloadForSave: vi.fn(),
}));

const {
  attachLangNormalizationMetadata: mockAttachLangNormalizationMetadata,
  buildLangNormalizationMetadata: mockBuildLangNormalizationMetadata,
  getDataDetail: mockGetDataDetail,
  getTeamIdByUserId: mockGetTeamIdByUserId,
  invokeDatasetCommand: mockInvokeDatasetCommand,
  invokeDatasetCreateVersion: mockInvokeDatasetCreateVersion,
  normalizeLangPayloadForSave: mockNormalizeLangPayloadForSave,
} = await vi.importMock<any>('@/services/general/api');

class MockQuery<T = any> {
  public calls = {
    deleteCalled: false,
    insertArgs: undefined as any,
    selectArgs: undefined as any,
    orderArgs: [] as Array<{ field: string; options?: any }>,
    rangeArgs: undefined as any,
    eqArgs: [] as Array<{ field: string; value: any }>,
    inArgs: [] as Array<{ field: string; values: any }>,
    orArgs: [] as Array<string>,
  };

  constructor(private readonly result: T) {}

  insert(data: any) {
    this.calls.insertArgs = data;
    return this;
  }

  delete() {
    this.calls.deleteCalled = true;
    return this;
  }

  select(...args: any[]) {
    this.calls.selectArgs = args;
    return this;
  }

  order(field: string, options?: any) {
    this.calls.orderArgs.push({ field, options });
    return this;
  }

  range(from: number, to: number) {
    this.calls.rangeArgs = { from, to };
    return this;
  }

  eq(field: string, value: any) {
    this.calls.eqArgs.push({ field, value });
    return this;
  }

  in(field: string, values: any) {
    this.calls.inArgs.push({ field, values });
    return this;
  }

  or(filter: string) {
    this.calls.orArgs.push(filter);
    return this;
  }

  then<TResult1 = T, TResult2 = never>(
    onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return Promise.resolve(this.result).then(onfulfilled, onrejected);
  }

  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null) {
    return Promise.resolve(this.result).catch(onrejected);
  }

  finally(onfinally?: (() => void) | null) {
    return Promise.resolve(this.result).finally(onfinally ?? undefined);
  }
}

vi.mock('@/services/supabase', () => ({
  supabase: {
    from: vi.fn(),
    auth: {
      getSession: vi.fn(),
    },
    functions: {
      invoke: vi.fn(),
    },
    rpc: vi.fn(),
  },
}));

const {
  supabase,
  supabase: {
    from: mockFrom,
    auth: { getSession: mockAuthGetSession },
    functions: { invoke: mockFunctionsInvoke },
    rpc: mockRpc,
  },
} = await vi.importMock<any>('@/services/supabase');

const createQuery = <T>(result: T) => new MockQuery(result);

beforeEach(() => {
  vi.clearAllMocks();

  mockGenUnitGroupJsonOrdered.mockImplementation((id: string, data: any) => ({
    id,
    ...data,
  }));
  mockClassificationToString.mockImplementation((items: any[]) =>
    (items || [])
      .map((item: any) => item?.label ?? item?.['#text'] ?? item)
      .filter(Boolean)
      .join(' / '),
  );
  mockGenLocalizedClassification.mockImplementation((classifications: any[], dictionary: any[]) => {
    if (!classifications) return [];
    return classifications.map((item: any) => {
      const match = dictionary?.find((entry: any) => entry?.['@value'] === item?.['@value']);
      return {
        ...item,
        '#text': match?.['#text'] ?? item?.['#text'],
      };
    });
  });
  mockGetLangText.mockImplementation((value: any, lang: string) => {
    if (!value) return '-';
    const list = Array.isArray(value) ? value : [value];
    const preferred =
      list.find((item: any) => item?.['@xml:lang'] === lang) ??
      (typeof value === 'object' ? list[0] : value);
    if (typeof preferred === 'string') {
      return preferred;
    }
    return preferred?.['#text'] ?? '-';
  });
  mockJsonToList.mockImplementation((value: any) =>
    Array.isArray(value) ? value : value ? [value] : [],
  );
  mockGetCachedClassificationData.mockResolvedValue([]);
  mockGetTeamIdByUserId.mockResolvedValue(null);
  mockGetDataDetail.mockResolvedValue({ data: null });
  mockInvokeDatasetCommand.mockResolvedValue({
    data: [],
    error: null,
    count: null,
    status: 200,
    statusText: 'OK',
  });
  mockInvokeDatasetCreateVersion.mockResolvedValue({
    data: [],
    error: null,
    count: null,
    status: 200,
    statusText: 'OK',
  });
  mockNormalizeLangPayloadForSave.mockImplementation(async (payload: any) => ({
    payload,
    validationError: undefined,
  }));
  mockBuildLangNormalizationMetadata.mockImplementation(
    (normalizedResult: any, rawPayload: any) => ({
      normalizedJsonOrdered: normalizedResult?.payload ?? rawPayload,
      langSupplementedPlaceholderPaths: normalizedResult?.supplementedEnglishPlaceholderPaths ?? [],
      langTranslatedPaths: normalizedResult?.translatedPaths ?? [],
    }),
  );
  mockAttachLangNormalizationMetadata.mockImplementation((result: any) => result);

  mockAuthGetSession.mockResolvedValue({
    data: {
      session: {
        access_token: 'token',
        user: { id: 'user-id' },
      },
    },
  });

  mockFunctionsInvoke.mockResolvedValue({ data: [] });
  mockRpc.mockResolvedValue({ data: [] });
});

describe('createUnitGroup', () => {
  it('stores ordered payload with rule verification result', async () => {
    const createResult = {
      data: [{ id: 'ug-1' }],
      error: null,
      count: null,
      status: 200,
      statusText: 'OK',
    };
    mockGenUnitGroupJsonOrdered.mockReturnValueOnce({ data: 'ordered' });
    mockInvokeDatasetCommand.mockResolvedValueOnce(createResult as any);

    const result = await createUnitGroup('ug-1', { name: 'Unit Group' });

    expect(mockGenUnitGroupJsonOrdered).toHaveBeenCalledWith('ug-1', { name: 'Unit Group' });
    expect(mockInvokeDatasetCommand).toHaveBeenCalledWith(
      'app_dataset_create',
      {
        id: 'ug-1',
        table: 'unitgroups',
        jsonOrdered: { data: 'ordered' },
        ruleVerification: true,
      },
      {
        ruleVerification: true,
      },
    );
    expect(result).toBe(createResult);
  });

  it('returns a language validation error when normalization fails', async () => {
    mockNormalizeLangPayloadForSave.mockResolvedValue({
      payload: undefined,
      validationError: 'English translation required',
    });

    const result = await createUnitGroup('ug-1', { name: 'Unit Group' });

    expect(mockFrom).not.toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        data: null,
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        error: expect.objectContaining({
          code: 'LANG_VALIDATION_ERROR',
          message: 'English translation required',
        }),
      }),
    );
  });
});

describe('createUnitGroupVersion', () => {
  it('stores a new unit group version through the create-version command', async () => {
    const createResult = {
      data: [{ id: 'ug-1', version: '01.00.001' }],
      error: null,
      count: null,
      status: 200,
      statusText: 'OK',
    };
    mockGenUnitGroupJsonOrdered.mockReturnValueOnce({ data: 'ordered' });
    mockInvokeDatasetCreateVersion.mockResolvedValueOnce(createResult as any);

    const result = await createUnitGroupVersion('ug-1', '01.00.000', { name: 'Unit Group' });

    expect(mockGenUnitGroupJsonOrdered).toHaveBeenCalledWith('ug-1', { name: 'Unit Group' });
    expect(mockInvokeDatasetCreateVersion).toHaveBeenCalledWith(
      {
        id: 'ug-1',
        table: 'unitgroups',
        sourceVersion: '01.00.000',
        jsonOrdered: { data: 'ordered' },
        ruleVerification: true,
      },
      {
        ruleVerification: true,
      },
    );
    expect(result).toBe(createResult);
  });

  it('returns a language validation error before invoking create-version', async () => {
    mockNormalizeLangPayloadForSave.mockResolvedValue({
      payload: undefined,
      validationError: 'English translation required',
    });

    const result = await createUnitGroupVersion('ug-1', '01.00.000', { name: 'Unit Group' });

    expect(mockInvokeDatasetCreateVersion).not.toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        data: null,
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        error: expect.objectContaining({
          code: 'LANG_VALIDATION_ERROR',
          message: 'English translation required',
        }),
      }),
    );
  });
});

describe('updateUnitGroup', () => {
  it('invokes edge function with ordered payload', async () => {
    const updateResult = {
      data: [{ id: 'ug-1', rule_verification: true }],
      error: null,
      count: null,
      status: 200,
      statusText: 'OK',
    };
    mockInvokeDatasetCommand.mockResolvedValueOnce(updateResult as any);
    mockGenUnitGroupJsonOrdered.mockReturnValueOnce({ updated: true });

    const result = await updateUnitGroup('ug-1', '01.00.000', { name: 'Updated' });

    expect(mockInvokeDatasetCommand).toHaveBeenCalledWith(
      'app_dataset_save_draft',
      {
        id: 'ug-1',
        version: '01.00.000',
        table: 'unitgroups',
        jsonOrdered: { updated: true },
        ruleVerification: true,
      },
      {
        ruleVerification: true,
      },
    );
    expect(result).toEqual(updateResult);
  });

  it('returns undefined when no active session exists', async () => {
    mockInvokeDatasetCommand.mockResolvedValueOnce(undefined);

    const result = await updateUnitGroup('ug-1', '01.00.000', { name: 'Updated' });

    expect(mockInvokeDatasetCommand).toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('uses empty bearer token fallback and logs invocation error', async () => {
    mockInvokeDatasetCommand.mockResolvedValueOnce({
      data: null,
      error: { message: 'invoke failed', code: 'FUNCTION_ERROR', details: '', hint: '' },
      count: null,
      status: 500,
      statusText: 'FUNCTION_ERROR',
    });

    const result = await updateUnitGroup('ug-1', '01.00.000', { name: 'Updated' });

    expect(mockInvokeDatasetCommand).toHaveBeenCalledWith(
      'app_dataset_save_draft',
      {
        id: 'ug-1',
        version: '01.00.000',
        table: 'unitgroups',
        jsonOrdered: expect.any(Object),
        ruleVerification: true,
      },
      {
        ruleVerification: true,
      },
    );
    expect(result).toEqual({
      data: null,
      error: { message: 'invoke failed', code: 'FUNCTION_ERROR', details: '', hint: '' },
      count: null,
      status: 500,
      statusText: 'FUNCTION_ERROR',
    });
  });

  it('returns a language validation error before invoking the update edge function', async () => {
    mockNormalizeLangPayloadForSave.mockResolvedValue({
      payload: undefined,
      validationError: 'Missing english base name',
    });

    const result = await updateUnitGroup('ug-1', '01.00.000', { name: 'Updated' });

    expect(mockInvokeDatasetCommand).not.toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        data: null,
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        error: expect.objectContaining({
          code: 'LANG_VALIDATION_ERROR',
          message: 'Missing english base name',
        }),
      }),
    );
  });
});

describe('deleteUnitGroup', () => {
  it('removes unit group by id and version', async () => {
    const deleteResult = { data: null, error: null, count: null, status: 200, statusText: 'OK' };
    mockInvokeDatasetCommand.mockResolvedValueOnce(deleteResult as any);

    const result = await deleteUnitGroup('ug-1', '01.00.000');

    expect(mockInvokeDatasetCommand).toHaveBeenCalledWith('app_dataset_delete', {
      id: 'ug-1',
      version: '01.00.000',
      table: 'unitgroups',
    });
    expect(result).toEqual({
      data: null,
      error: null,
      count: null,
      status: 204,
      statusText: 'No Content',
    });
  });
});

describe('getUnitGroupTableAll', () => {
  const latestUnitGroupRow = (overrides: any = {}) => ({
    id: 'ug-1',
    version: '01.00.001',
    modified_at: '2024-01-01T00:00:00Z',
    team_id: 'team-1',
    total_count: 7,
    json: {
      unitGroupDataSet: {
        unitGroupInformation: {
          dataSetInformation: {
            'common:name': [
              { '@xml:lang': 'en', '#text': 'Unit Group One' },
              { '@xml:lang': 'zh', '#text': '单位组一' },
            ],
            classificationInformation: {
              'common:classification': {
                'common:class': [{ '#text': 'Class One' }],
              },
            },
          },
          quantitativeReference: {
            referenceToReferenceUnit: 'unit-1',
          },
        },
        units: {
          unit: [
            {
              '@dataSetInternalID': 'unit-1',
              name: 'Kilogram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'Reference unit' }],
            },
            {
              '@dataSetInternalID': 'unit-2',
              name: 'Gram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'Secondary unit' }],
            },
          ],
        },
      },
    },
    ...overrides,
  });

  it('returns formatted english latest-version table data with rpc filters applied', async () => {
    mockRpc.mockResolvedValueOnce({ data: [latestUnitGroupRow()], error: null } as any);

    const result = await getUnitGroupTableAll(
      { current: 2, pageSize: 5 },
      { modifiedAt: 'ascend' },
      'en',
      'tg',
      'team-9',
    );

    expect(mockRpc).toHaveBeenCalledWith('get_latest_unitgroup_versions', {
      page_size: 5,
      page_current: 2,
      data_source: 'tg',
      this_user_id: 'user-id',
      team_id_filter: 'team-9',
      state_code_filter: null,
      sort_by: 'modified_at',
      sort_direction: 'asc',
    });
    expect(result).toEqual({
      data: [
        {
          key: 'ug-1:01.00.001',
          id: 'ug-1',
          name: 'Unit Group One',
          classification: 'Class One',
          refUnitId: 'unit-1',
          refUnitName: 'Kilogram',
          refUnitGeneralComment: 'Reference unit',
          version: '01.00.001',
          modifiedAt: new Date('2024-01-01T00:00:00Z'),
          teamId: 'team-1',
        },
      ],
      page: 2,
      success: true,
      total: 7,
    });
    expect(mockGetCachedClassificationData).toHaveBeenCalledWith('UnitGroup', 'en', ['all']);
    expect(mockGenLocalizedClassification).toHaveBeenCalled();
  });

  it('translates classification for Chinese locale', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [
        latestUnitGroupRow({
          id: 'ug-2',
          version: '01.00.002',
          modified_at: '2024-02-01T00:00:00Z',
          team_id: 'team-2',
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  'common:name': [
                    { '@xml:lang': 'en', '#text': 'Unit Group Two' },
                    { '@xml:lang': 'zh', '#text': '单位组二' },
                  ],
                  classificationInformation: {
                    'common:classification': {
                      'common:class': [{ '@value': 'c-1', '#text': 'Class Original' }],
                    },
                  },
                },
                quantitativeReference: {
                  referenceToReferenceUnit: 'unit-9',
                },
              },
              units: {
                unit: [
                  {
                    '@dataSetInternalID': 'unit-9',
                    name: 'Piece',
                    generalComment: [{ '@xml:lang': 'zh', '#text': '参考单位' }],
                  },
                ],
              },
            },
          },
        }),
      ],
      error: null,
    } as any);
    mockGetCachedClassificationData.mockResolvedValueOnce([
      { '@value': 'c-1', '#text': '中文分类' },
    ]);

    const result = await getUnitGroupTableAll({ current: 1, pageSize: 10 }, {}, 'zh', 'tg', '');

    expect(mockGetCachedClassificationData).toHaveBeenCalledWith('UnitGroup', 'zh', ['all']);
    expect(result.data[0]).toEqual(
      expect.objectContaining({
        key: 'ug-2:01.00.002',
        id: 'ug-2',
        name: '单位组二',
        classification: '中文分类',
        refUnitGeneralComment: '参考单位',
      }),
    );
  });

  it.each([
    ['de', 'Deutsche Einheitengruppe', 'Deutsche Klasse', 'Referenzeinheit'],
    ['fr', 'Groupe d’unités français', 'Classe française', 'Unité de référence'],
  ])(
    'keeps %s unit-group text while resolving classification labels through the manifest cache',
    async (lang, localizedName, localizedClassification, localizedComment) => {
      const names = [
        { '@xml:lang': 'en', '#text': 'Unit group' },
        { '@xml:lang': lang, '#text': localizedName },
      ];
      const comments = [
        { '@xml:lang': 'en', '#text': 'Reference unit' },
        { '@xml:lang': lang, '#text': localizedComment },
      ];
      const classifications = [{ '@level': '0', '#text': 'Technical unit groups' }];
      const classificationData = [
        {
          id: 'technical-unit-groups',
          value: 'Technical unit groups',
          label: localizedClassification,
          children: [],
        },
      ];
      const localizedPath = [{ '@level': '0', '#text': localizedClassification }];
      mockRpc.mockResolvedValueOnce({
        data: [
          latestUnitGroupRow({
            json: {
              unitGroupDataSet: {
                unitGroupInformation: {
                  dataSetInformation: {
                    'common:name': names,
                    classificationInformation: {
                      'common:classification': { 'common:class': classifications },
                    },
                  },
                  quantitativeReference: { referenceToReferenceUnit: 'unit-1' },
                },
                units: {
                  unit: [
                    {
                      '@dataSetInternalID': 'unit-1',
                      name: 'kg',
                      generalComment: comments,
                    },
                  ],
                },
              },
            },
          }),
        ],
        error: null,
      } as any);
      mockGetCachedClassificationData.mockResolvedValueOnce(classificationData);
      mockJsonToList
        .mockReturnValueOnce(classifications)
        .mockReturnValueOnce([
          { '@dataSetInternalID': 'unit-1', name: 'kg', generalComment: comments },
        ]);
      mockGenLocalizedClassification.mockReturnValueOnce(localizedPath);

      const result = await getUnitGroupTableAll({}, {}, lang, 'tg', '');

      expect(mockGetCachedClassificationData).toHaveBeenCalledWith('UnitGroup', lang, ['all']);
      expect(mockGenLocalizedClassification).toHaveBeenCalledWith(
        classifications,
        classificationData,
      );
      expect(mockGetLangText).toHaveBeenCalledWith(names, lang);
      expect(mockGetLangText).toHaveBeenCalledWith(comments, lang);
      expect(result.data[0]).toMatchObject({
        name: localizedName,
        classification: localizedClassification,
        refUnitGeneralComment: localizedComment,
      });
    },
  );

  it('returns failure for personal dataset when no session is available', async () => {
    mockAuthGetSession.mockResolvedValueOnce({ data: { session: null } });

    const result = await getUnitGroupTableAll(
      { current: 1, pageSize: 10 },
      {},
      'en',
      'my',
      '',
      201,
    );

    expect(result).toEqual({ data: [], success: false });
  });

  it('returns empty success when team scope has no team id', async () => {
    mockGetTeamIdByUserId.mockResolvedValueOnce(null);

    const result = await getUnitGroupTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'te', '');

    expect(result).toEqual({ data: [], success: true });
  });

  it.each(['co', 'ex'])('preserves optional institution filtering for %s', async (scope) => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null } as any);

    const result = await getUnitGroupTableAll(
      { current: 1, pageSize: 10 },
      {},
      'en',
      scope,
      'team-co',
    );

    expect(mockRpc).toHaveBeenCalledWith(
      'get_latest_unitgroup_versions',
      expect.objectContaining({
        data_source: scope,
        team_id_filter: 'team-co',
        state_code_filter: null,
      }),
    );
    expect(result).toEqual({ data: [], success: true });
  });

  it('applies my source state and user filters when session exists', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null } as any);
    mockAuthGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: 'my-user' },
        },
      },
    });

    const result = await getUnitGroupTableAll(
      { current: 1, pageSize: 10 },
      {},
      'en',
      'my',
      [],
      300,
    );

    expect(mockRpc).toHaveBeenCalledWith(
      'get_latest_unitgroup_versions',
      expect.objectContaining({
        data_source: 'my',
        this_user_id: 'my-user',
        state_code_filter: 300,
      }),
    );
    expect(result).toEqual({ data: [], success: true });
  });

  it('uses empty current user when a session has no user id', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null } as any);
    mockAuthGetSession.mockResolvedValueOnce({
      data: {
        session: {},
      },
    });

    const result = await getUnitGroupTableAll(
      { current: 1, pageSize: 10 },
      {},
      'en',
      'my',
      [],
      'all',
    );

    expect(mockRpc).toHaveBeenCalledWith(
      'get_latest_unitgroup_versions',
      expect.objectContaining({
        data_source: 'my',
        this_user_id: '',
      }),
    );
    expect(result).toEqual({ data: [], success: true });
  });

  it('normalizes createdAt sorting for latest-version rpc calls', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null } as any);

    await getUnitGroupTableAll(
      { current: 1, pageSize: 10 },
      { createdAt: 'descend' },
      'en',
      'tg',
      [],
    );

    expect(mockRpc).toHaveBeenCalledWith(
      'get_latest_unitgroup_versions',
      expect.objectContaining({
        sort_by: 'created_at',
        sort_direction: 'desc',
      }),
    );
  });

  it('applies team scope filter when team id exists', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null } as any);
    mockGetTeamIdByUserId.mockResolvedValueOnce('team-te');

    const result = await getUnitGroupTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'te', []);

    expect(mockRpc).toHaveBeenCalledWith(
      'get_latest_unitgroup_versions',
      expect.objectContaining({
        data_source: 'te',
        team_id_filter: 'team-te',
      }),
    );
    expect(result).toEqual({ data: [], success: true });
  });

  it('returns failure when query result does not include data payload', async () => {
    mockRpc.mockResolvedValueOnce({ error: null } as any);

    const result = await getUnitGroupTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'tg', '');

    expect(result).toEqual({ data: [], success: false });
  });

  it('logs query errors and keeps transformed response', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mockRpc.mockResolvedValueOnce({
      data: [
        latestUnitGroupRow({
          id: 'ug-e1',
          version: '01.00.000',
          total_count: 1,
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  'common:name': [{ '@xml:lang': 'en', '#text': 'UG Error' }],
                  classificationInformation: {
                    'common:classification': { 'common:class': [] },
                  },
                },
                quantitativeReference: {
                  referenceToReferenceUnit: 'missing',
                },
              },
              units: { unit: [] },
            },
          },
        }),
      ],
      count: 1,
      error: { message: 'table warning' },
    } as any);

    const result = await getUnitGroupTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'tg', '');

    expect(logSpy).toHaveBeenCalledWith('error', { message: 'table warning' });
    expect(result).toEqual({
      data: [
        {
          key: 'ug-e1:01.00.000',
          id: 'ug-e1',
          name: 'UG Error',
          classification: '',
          refUnitId: 'missing',
          refUnitName: '-',
          refUnitGeneralComment: '-',
          version: '01.00.000',
          modifiedAt: new Date('2024-01-01T00:00:00Z'),
          teamId: 'team-1',
        },
      ],
      page: 1,
      success: true,
      total: 1,
    });
    logSpy.mockRestore();
  });

  it('falls back to id-only row when mapping throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockRpc.mockResolvedValueOnce({
      data: [
        latestUnitGroupRow({
          id: 'ug-throw',
          version: '01.00.000',
          total_count: 1,
        }),
      ],
      error: null,
    } as any);
    mockJsonToList.mockImplementationOnce(() => {
      throw new Error('broken units');
    });

    const result = await getUnitGroupTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'tg', '');

    expect(result).toEqual({
      data: [{ id: 'ug-throw' }],
      page: 1,
      success: true,
      total: 1,
    });
    errorSpy.mockRestore();
  });

  it('handles zh mapping exceptions by returning id-only rows', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockRpc.mockResolvedValueOnce({
      data: [
        latestUnitGroupRow({
          id: 'ug-zh-throw',
          version: '01.00.001',
          total_count: 1,
        }),
      ],
      error: null,
    } as any);
    mockJsonToList.mockImplementationOnce(() => {
      throw new Error('zh map failed');
    });

    const result = await getUnitGroupTableAll({ current: 1, pageSize: 10 }, {}, 'zh', 'tg', '');

    expect(result).toEqual({
      data: [{ id: 'ug-zh-throw' }],
      page: 1,
      success: true,
      total: 1,
    });
    errorSpy.mockRestore();
  });

  it('uses default pagination and fallback ref-unit fields for sparse zh rows', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [
        latestUnitGroupRow({
          id: 'ug-zh-sparse',
          version: '02.00.000',
          modified_at: null,
          team_id: 'team-zh-sparse',
          total_count: null,
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  'common:name': [{ '@xml:lang': 'zh', '#text': '稀疏单位组' }],
                  classificationInformation: {
                    'common:classification': {
                      'common:class': [{ '@value': 'zh-sparse', '#text': '原分类' }],
                    },
                  },
                },
              },
              units: { unit: [] },
            },
          },
        }),
      ],
      error: null,
    } as any);
    mockGetCachedClassificationData.mockResolvedValueOnce([
      { '@value': 'zh-sparse', '#text': '分类-稀疏' },
    ]);

    const result = await getUnitGroupTableAll({}, {}, 'zh', 'tg', '');

    expect(mockRpc).toHaveBeenCalledWith(
      'get_latest_unitgroup_versions',
      expect.objectContaining({
        page_size: 10,
        page_current: 1,
      }),
    );
    expect(result).toEqual({
      data: [
        {
          key: 'ug-zh-sparse:02.00.000',
          id: 'ug-zh-sparse',
          name: '稀疏单位组',
          classification: '分类-稀疏',
          refUnitId: '-',
          refUnitName: '-',
          refUnitGeneralComment: '-',
          version: '02.00.000',
          modifiedAt: expect.any(Date),
          teamId: 'team-zh-sparse',
        },
      ],
      page: 1,
      success: true,
      total: 0,
    });
    expect(Number.isNaN(result.data[0].modifiedAt.getTime())).toBe(true);
  });

  it('uses english fallback ref-unit fields when quantitative reference is missing', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [
        latestUnitGroupRow({
          id: 'ug-en-sparse',
          version: '02.00.001',
          modified_at: null,
          team_id: 'team-en-sparse',
          total_count: 1,
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  'common:name': [{ '@xml:lang': 'en', '#text': 'Sparse Unit Group' }],
                  classificationInformation: {
                    'common:classification': {
                      'common:class': [{ '#text': 'Sparse Class' }],
                    },
                  },
                },
              },
              units: { unit: [] },
            },
          },
        }),
      ],
      error: null,
    } as any);

    const result = await getUnitGroupTableAll({}, {}, 'en', 'tg', '');

    expect(result).toEqual({
      data: [
        {
          key: 'ug-en-sparse:02.00.001',
          id: 'ug-en-sparse',
          name: 'Sparse Unit Group',
          classification: 'Sparse Class',
          refUnitId: '-',
          refUnitName: '-',
          refUnitGeneralComment: '-',
          version: '02.00.001',
          modifiedAt: expect.any(Date),
          teamId: 'team-en-sparse',
        },
      ],
      page: 1,
      success: true,
      total: 1,
    });
    expect(Number.isNaN(result.data[0].modifiedAt.getTime())).toBe(true);
  });

  describe('getUnitGroupTableUuidMentionSearch', () => {
    const mentionRow = (overrides: any = {}) => ({
      matched_by: 'json',
      matched_entity_table: 'unitgroups',
      rank: 1,
      total_count: 1,
      source_entity_kind: 'unitgroup',
      source_id: 'ug-ref',
      source_json: latestUnitGroupRow().json,
      source_modified_at: '2024-01-01T00:00:00Z',
      source_team_id: 'team-ref',
      source_version: '01.00.000',
      ...overrides,
    });

    it('maps reference lookup rows into unit group table rows', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [mentionRow()],
        error: null,
      });

      const result = await getUnitGroupTableUuidMentionSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'd1380000-0000-4000-8000-000000000001',
        '100',
        'team-1',
      );

      expect(mockRpc).toHaveBeenCalledWith(
        'search_dataset_uuid_mentions_page',
        expect.objectContaining({
          p_data_source: 'tg',
          p_page_size: 10,
          p_dataset_kind: 'unitgroup',
          p_state_code: 100,
          p_team_id: 'team-1',

          p_uuid: 'd1380000-0000-4000-8000-000000000001',
        }),
      );
      expect(result).toMatchObject({
        data: [
          expect.objectContaining({
            id: 'ug-ref',
            name: 'Unit Group One',
            refUnitName: 'Kilogram',
            teamId: 'team-ref',
            version: '01.00.000',
          }),
        ],
        success: true,
        total: 1,
      });
    });

    it('returns empty table data when reference lookup fails', async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { message: 'lookup failed' },
      });

      const result = await getUnitGroupTableUuidMentionSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'd1380000-0000-4000-8000-000000000001',
        undefined,
        [],
      );

      expect(mockRpc).toHaveBeenCalledWith(
        'search_dataset_uuid_mentions_page',
        expect.objectContaining({
          p_dataset_kind: 'unitgroup',
          p_team_id: null,
        }),
      );
      expect(result).toEqual({
        capped: false,
        data: [],
        error: 'lookup failed',
        page: 1,
        success: false,
        total: 0,
      });
    });
  });
});

describe('getUnitGroupTablePgroongaSearch', () => {
  it('routes UnitGroup Hybrid Search through the reviewed Edge Function', async () => {
    mockFunctionsInvoke.mockResolvedValueOnce({ data: [], error: null });

    const result = await unitgroup_hybrid_search(
      { current: 5, pageSize: 30 },
      'en',
      'tg',
      'unit query',
      { unit: 'kg' },
      100,
      'c3000000-0000-4000-8000-000000000297',
    );

    expect(mockFunctionsInvoke).toHaveBeenCalledWith(
      'unitgroup_hybrid_search',
      expect.objectContaining({
        body: {
          query: 'unit query',
          filter_condition: { unit: 'kg' },
          data_source: 'tg',
          page_size: 30,
          page_current: 5,
          state_code: 100,
          team_id: 'c3000000-0000-4000-8000-000000000297',
        },
      }),
    );
    expect(result).toEqual({ data: [], page: 5, success: true, total: 0 });

    await unitgroup_hybrid_search({ current: 1 }, 'en', 'my', 'owner query', {}, 0);
    expect(mockFunctionsInvoke).toHaveBeenLastCalledWith(
      'unitgroup_hybrid_search',
      expect.objectContaining({
        body: expect.not.objectContaining({ team_id: expect.anything() }),
      }),
    );
  });

  it('maps rpc search results to table rows', async () => {
    const rpcResult = {
      data: [
        {
          id: 'ug-3',
          version: '01.00.001',
          modified_at: '2024-03-01T00:00:00Z',
          team_id: 'team-3',
          total_count: 2,
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  'common:name': [
                    { '@xml:lang': 'en', '#text': 'Unit Group Three' },
                    { '@xml:lang': 'zh', '#text': '单位组三' },
                  ],
                  classificationInformation: {
                    'common:classification': {
                      'common:class': [{ '#text': 'Class Three' }],
                    },
                  },
                },
                quantitativeReference: {
                  referenceToReferenceUnit: 'unit-30',
                },
              },
              units: {
                unit: [
                  {
                    '@dataSetInternalID': 'unit-30',
                    name: 'Kilowatt hour',
                    generalComment: [{ '@xml:lang': 'en', '#text': 'Energy unit' }],
                  },
                ],
              },
            },
          },
        },
      ],
      error: null,
    };
    mockRpc.mockResolvedValueOnce(rpcResult as any);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'tg',
      'energy',
      {},
      200,
    );

    expect(mockRpc).toHaveBeenCalledWith(
      'search_unitgroups',
      expect.objectContaining({
        query_text: 'energy',
        filter_condition: {},
        page_size: 10,
        page_current: 1,
        data_source: 'tg',
        this_user_id: 'user-id',
        team_id_filter: null,
        state_code_filter: 200,
      }),
    );
    expect(result).toEqual({
      data: [
        {
          key: 'ug-3:01.00.001',
          id: 'ug-3',
          name: 'Unit Group Three',
          classification: 'Class Three',
          refUnitId: 'unit-30',
          refUnitName: 'Kilowatt hour',
          refUnitGeneralComment: 'Energy unit',
          version: '01.00.001',
          modifiedAt: new Date('2024-03-01T00:00:00Z'),
          teamId: 'team-3',
        },
      ],
      page: 1,
      success: true,
      total: 2,
    });
  });

  it('omits state code when parameter is not numeric', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null } as any);

    await getUnitGroupTablePgroongaSearch({} as any, 'en', 'tg', 'energy', { k: 1 }, undefined);

    expect(mockRpc).toHaveBeenCalledWith('search_unitgroups', {
      query_text: 'energy',
      filter_condition: { k: 1 },
      page_size: 10,
      page_current: 1,
      data_source: 'tg',
      this_user_id: 'user-id',
      team_id_filter: null,
      state_code_filter: null,
    });
  });

  it('returns empty success when rpc payload contains no rows', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null } as any);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'tg',
      'none',
      {},
      100,
    );

    expect(result).toEqual({ data: [], success: true });
  });

  it('returns empty success for team pgroonga search when no team id is available', async () => {
    mockGetTeamIdByUserId.mockResolvedValueOnce(null);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'te',
      'team query',
      {},
    );

    expect(mockRpc).not.toHaveBeenCalled();
    expect(result).toEqual({ data: [], success: true });
  });

  it('logs rpc error and returns raw payload when data is absent', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'rpc failed' } } as any);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'tg',
      'none',
      {},
      100,
    );

    expect(logSpy).toHaveBeenCalledWith('error', { message: 'rpc failed' });
    expect(result).toEqual({ data: null, error: { message: 'rpc failed' } });
    logSpy.mockRestore();
  });

  it('maps zh rpc rows and fills default fields', async () => {
    mockGetCachedClassificationData.mockResolvedValueOnce([
      { '@value': 'z1', '#text': '中文分类' },
    ]);
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          id: 'ug-zh',
          version: '01.00.100',
          modified_at: '2024-06-01T00:00:00Z',
          team_id: 'team-zh',
          total_count: 4,
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  'common:name': [{ '@xml:lang': 'zh', '#text': '中文单位组' }],
                  classificationInformation: {
                    'common:classification': {
                      'common:class': [{ '@value': 'z1', '#text': '原分类' }],
                    },
                  },
                },
                quantitativeReference: {},
              },
              units: {
                unit: [],
              },
            },
          },
        },
      ],
      error: null,
    } as any);

    const result = await getUnitGroupTablePgroongaSearch(
      {} as any,
      'zh',
      'tg',
      'zh',
      {},
      undefined,
    );

    expect(mockGetCachedClassificationData).toHaveBeenCalledWith('UnitGroup', 'zh', ['all']);
    expect(result).toEqual({
      data: [
        {
          key: 'ug-zh:01.00.100',
          id: 'ug-zh',
          name: '中文单位组',
          classification: '中文分类',
          refUnitId: '-',
          refUnitName: '-',
          refUnitGeneralComment: '-',
          version: '01.00.100',
          modifiedAt: new Date('2024-06-01T00:00:00Z'),
          teamId: 'team-zh',
        },
      ],
      page: 1,
      success: true,
      total: 4,
    });
  });

  it('returns id-only row when zh rpc mapping throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockGetCachedClassificationData.mockResolvedValueOnce([]);
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          id: 'ug-zh-err',
          version: '01.00.101',
          modified_at: '2024-06-02T00:00:00Z',
          total_count: 1,
          json: { unitGroupDataSet: {} },
        },
      ],
      error: null,
    } as any);
    mockJsonToList.mockImplementationOnce(() => {
      throw new Error('pg zh fail');
    });

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'zh',
      'tg',
      'zh',
      {},
      undefined,
    );

    expect(result).toEqual({
      data: [{ id: 'ug-zh-err' }],
      page: 1,
      success: true,
      total: 1,
    });
    errorSpy.mockRestore();
  });

  it('returns id-only row when english rpc mapping throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          id: 'ug-en-err',
          version: '01.00.102',
          modified_at: '2024-06-03T00:00:00Z',
          total_count: 1,
          json: { unitGroupDataSet: {} },
        },
      ],
      error: null,
    } as any);
    mockJsonToList.mockImplementationOnce(() => {
      throw new Error('pg en fail');
    });

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'tg',
      'en',
      {},
      undefined,
    );

    expect(result).toEqual({
      data: [{ id: 'ug-en-err' }],
      page: 1,
      success: true,
      total: 1,
    });
    errorSpy.mockRestore();
  });

  it('uses numeric-state defaults and zh fallback fields for sparse rpc rows', async () => {
    mockGetCachedClassificationData.mockResolvedValueOnce([{ '@value': 'z3', '#text': '分类-三' }]);
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          id: 'ug-zh-defaults',
          version: '03.00.000',
          modified_at: '2024-08-03T00:00:00Z',
          team_id: 'team-zh-defaults',
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  classificationInformation: {
                    'common:classification': {
                      'common:class': [{ '@value': 'z3', '#text': '原分类-三' }],
                    },
                  },
                },
              },
              units: {
                unit: [{ '@dataSetInternalID': 'u-other', name: 'Other unit' }],
              },
            },
          },
        },
      ],
      error: null,
    } as any);

    const result = await getUnitGroupTablePgroongaSearch({}, 'zh', 'tg', 'defaults', {}, 500);

    expect(mockRpc).toHaveBeenCalledWith('search_unitgroups', {
      query_text: 'defaults',
      filter_condition: {},
      page_size: 10,
      page_current: 1,
      data_source: 'tg',
      this_user_id: 'user-id',
      team_id_filter: null,
      state_code_filter: 500,
    });
    expect(result).toEqual({
      data: [
        {
          key: 'ug-zh-defaults:03.00.000',
          id: 'ug-zh-defaults',
          name: '-',
          classification: '分类-三',
          refUnitId: '-',
          refUnitName: '-',
          refUnitGeneralComment: '-',
          version: '03.00.000',
          modifiedAt: new Date('2024-08-03T00:00:00Z'),
          teamId: 'team-zh-defaults',
        },
      ],
      page: 1,
      success: true,
      total: 0,
    });
  });

  it('uses english fallback fields and default total when rpc rows are sparse', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          id: 'ug-en-defaults',
          version: '03.00.001',
          modified_at: '2024-08-04T00:00:00Z',
          team_id: 'team-en-defaults',
          json: {
            unitGroupDataSet: {
              unitGroupInformation: {
                dataSetInformation: {
                  classificationInformation: {
                    'common:classification': {
                      'common:class': [{ '#text': 'Fallback Class' }],
                    },
                  },
                },
              },
              units: {
                unit: [{ '@dataSetInternalID': 'u-other', name: 'Other unit' }],
              },
            },
          },
        },
      ],
      error: null,
    } as any);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 2, pageSize: 5 },
      'en',
      'tg',
      'fallback',
      {},
      undefined,
    );

    expect(result).toEqual({
      data: [
        {
          key: 'ug-en-defaults:03.00.001',
          id: 'ug-en-defaults',
          name: '-',
          classification: 'Fallback Class',
          refUnitId: '-',
          refUnitName: '-',
          refUnitGeneralComment: '-',
          version: '03.00.001',
          modifiedAt: new Date('2024-08-04T00:00:00Z'),
          teamId: 'team-en-defaults',
        },
      ],
      page: 2,
      success: true,
      total: 0,
    });
  });

  it('returns unauthorized failure when PGroonga search runs without a session', async () => {
    mockAuthGetSession.mockResolvedValueOnce({ data: { session: null } } as any);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'my',
      'keyword',
      {},
    );

    expect(mockRpc).not.toHaveBeenCalled();
    expect(result).toEqual({ data: [], success: false, error: 'unauthorized' });
  });

  it('preserves session retrieval error instead of misclassifying as unauthorized', async () => {
    mockAuthGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'refresh network error' },
    } as any);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'my',
      'keyword',
      {},
    );

    expect(mockRpc).not.toHaveBeenCalled();
    expect(result).toEqual({
      data: [],
      success: false,
      error: 'refresh network error',
    });
  });

  it('falls back to auth_session_error when session error message is empty', async () => {
    mockAuthGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: { message: '' },
    } as any);

    const result = await getUnitGroupTablePgroongaSearch(
      { current: 1, pageSize: 10 },
      'en',
      'my',
      'keyword',
      {},
    );

    expect(mockRpc).not.toHaveBeenCalled();
    expect(result).toEqual({
      data: [],
      success: false,
      error: 'auth_session_error',
    });
  });
});

describe('getUnitGroupDetail', () => {
  it('delegates to shared data detail loader', async () => {
    mockGetDataDetail.mockResolvedValueOnce({ data: { id: 'ug-1' } });

    const result = await getUnitGroupDetail('ug-1', '01.00.000');

    expect(mockGetDataDetail).toHaveBeenCalledWith('ug-1', '01.00.000', 'unitgroups');
    expect(result).toEqual({ data: { id: 'ug-1' } });
  });
});

describe('getReferenceUnits', () => {
  const validId = '11111111-1111-1111-1111-111111111111';

  it('returns reference units matching requested ids and versions', async () => {
    const supabaseResult = {
      data: [
        {
          id: validId,
          version: '01.00.002',
          'common:name': 'Mass units',
          referenceToReferenceUnit: 'u-1',
          unit: [
            {
              '@dataSetInternalID': 'u-1',
              name: 'Kilogram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'kg' }],
            },
            {
              '@dataSetInternalID': 'u-2',
              name: 'Gram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'g' }],
            },
          ],
        },
        {
          id: validId,
          version: '01.00.010',
          'common:name': 'Mass units latest',
          referenceToReferenceUnit: 'u-2',
          unit: [
            {
              '@dataSetInternalID': 'u-1',
              name: 'Kilogram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'kg' }],
            },
            {
              '@dataSetInternalID': 'u-2',
              name: 'Gram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'g' }],
            },
          ],
        },
      ],
    };
    const query = createQuery(supabaseResult);
    mockFrom.mockReturnValueOnce(query as any);

    const result = await getReferenceUnits([
      { id: validId, version: '01.00.002' },
      { id: validId, version: '01.00.010' },
    ]);

    expect(mockFrom).toHaveBeenCalledWith('unitgroups');
    expect(query.calls.selectArgs).toEqual([expect.stringContaining('json->unitGroupDataSet')]);
    // getReferenceUnits uses .in() for ID filtering, not .or()
    // Note: The same ID appears twice in params (for different versions), so values array contains duplicates
    expect(query.calls.inArgs).toEqual([{ field: 'id', values: [validId, validId] }]);
    expect(query.calls.orderArgs).toEqual([{ field: 'version', options: { ascending: false } }]);
    expect(result).toEqual({
      data: [
        {
          id: validId,
          version: '01.00.002',
          name: 'Mass units',
          refUnitId: 'u-1',
          refUnitName: 'Kilogram',
          refUnitGeneralComment: [{ '@xml:lang': 'en', '#text': 'kg' }],
          unit: [
            {
              '@dataSetInternalID': 'u-1',
              name: 'Kilogram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'kg' }],
            },
            {
              '@dataSetInternalID': 'u-2',
              name: 'Gram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'g' }],
            },
          ],
        },
        {
          id: validId,
          version: '01.00.010',
          name: 'Mass units latest',
          refUnitId: 'u-2',
          refUnitName: 'Gram',
          refUnitGeneralComment: [{ '@xml:lang': 'en', '#text': 'g' }],
          unit: [
            {
              '@dataSetInternalID': 'u-1',
              name: 'Kilogram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'kg' }],
            },
            {
              '@dataSetInternalID': 'u-2',
              name: 'Gram',
              generalComment: [{ '@xml:lang': 'en', '#text': 'g' }],
            },
          ],
        },
      ],
      success: true,
    });
  });

  it('returns failure when no valid ids are provided', async () => {
    // When IDs are filtered out (not 36 chars), function returns early without DB call
    const result = await getReferenceUnits([{ id: 'short-id', version: '01.00.000' }]);

    expect(mockFrom).not.toHaveBeenCalled();
    expect(result).toEqual({ data: [], success: false });
  });

  it('falls back to latest version when requested version is missing', async () => {
    const supabaseResult = {
      data: [
        {
          id: validId,
          version: '01.00.011',
          'common:name': 'Latest Unit Group',
          referenceToReferenceUnit: 'u-latest',
          unit: [{ '@dataSetInternalID': 'u-latest', name: 'Newest unit' }],
        },
      ],
    };
    const query = createQuery(supabaseResult);
    mockFrom.mockReturnValueOnce(query as any);

    const result = await getReferenceUnits([{ id: validId, version: '01.00.001' }]);

    expect(result).toEqual({
      data: [
        {
          id: validId,
          version: '01.00.011',
          name: 'Latest Unit Group',
          refUnitId: 'u-latest',
          refUnitName: 'Newest unit',
          refUnitGeneralComment: undefined,
          unit: [{ '@dataSetInternalID': 'u-latest', name: 'Newest unit' }],
        },
      ],
      success: true,
    });
  });

  it('returns failure when query succeeds but no records are found', async () => {
    const query = createQuery({ data: [] });
    mockFrom.mockReturnValueOnce(query as any);

    const result = await getReferenceUnits([{ id: validId, version: '01.00.000' }]);

    expect(result).toEqual({ data: [], success: false });
  });

  it('uses fallback reference fields when the reference unit is missing', async () => {
    const query = createQuery({
      data: [
        {
          id: validId,
          version: '01.00.012',
          'common:name': 'Sparse references',
          unit: [{ '@dataSetInternalID': 'u-other', name: 'Other' }],
        },
      ],
    });
    mockFrom.mockReturnValueOnce(query as any);

    const result = await getReferenceUnits([{ id: validId, version: '01.00.012' }]);

    expect(result).toEqual({
      data: [
        {
          id: validId,
          version: '01.00.012',
          name: 'Sparse references',
          refUnitId: '-',
          refUnitName: '-',
          refUnitGeneralComment: undefined,
          unit: [{ '@dataSetInternalID': 'u-other', name: 'Other' }],
        },
      ],
      success: true,
    });
  });
});

describe('getReferenceUnit', () => {
  const validId = '22222222-2222-2222-2222-222222222222';

  it('returns latest version when requested version is missing', async () => {
    const emptyQuery = createQuery({ data: [], error: null });
    const latestQuery = createQuery({
      data: [
        {
          id: validId,
          version: '01.00.003',
          'common:name': 'Energy units',
          referenceToReferenceUnit: 'u-10',
          unit: [
            {
              '@dataSetInternalID': 'u-10',
              name: 'Megajoule',
              generalComment: [{ '@xml:lang': 'en', '#text': 'MJ' }],
            },
          ],
        },
      ],
    });
    mockFrom.mockReturnValueOnce(emptyQuery as any).mockReturnValueOnce(latestQuery as any);

    const result = await getReferenceUnit(validId, '01.00.010');

    expect(mockFrom).toHaveBeenCalledWith('unitgroups');
    expect(emptyQuery.calls.eqArgs).toEqual([
      { field: 'id', value: validId },
      { field: 'version', value: '01.00.010' },
    ]);
    expect(latestQuery.calls.orderArgs).toEqual([
      { field: 'version', options: { ascending: false } },
    ]);
    expect(latestQuery.calls.rangeArgs).toEqual({ from: 0, to: 0 });
    expect(result).toEqual({
      data: {
        id: validId,
        version: '01.00.003',
        name: 'Energy units',
        refUnitId: 'u-10',
        refUnitName: 'Megajoule',
        refUnitGeneralComment: [{ '@xml:lang': 'en', '#text': 'MJ' }],
        unit: [
          {
            '@dataSetInternalID': 'u-10',
            name: 'Megajoule',
            generalComment: [{ '@xml:lang': 'en', '#text': 'MJ' }],
          },
        ],
      },
      success: true,
    });
  });

  it('returns undefined when id is invalid', async () => {
    const result = await getReferenceUnit('short-id', '01.00.000');

    expect(mockFrom).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('returns latest version directly when version is omitted', async () => {
    const latestQuery = createQuery({
      data: [
        {
          id: validId,
          version: '01.00.020',
          'common:name': 'No Version Input',
          referenceToReferenceUnit: undefined,
          unit: [],
        },
      ],
    });
    mockFrom.mockReturnValueOnce(latestQuery as any);

    const result = await getReferenceUnit(validId, '');

    expect(latestQuery.calls.eqArgs).toEqual([{ field: 'id', value: validId }]);
    expect(latestQuery.calls.orderArgs).toEqual([
      { field: 'version', options: { ascending: false } },
    ]);
    expect(latestQuery.calls.rangeArgs).toEqual({ from: 0, to: 0 });
    expect(result).toEqual({
      data: {
        id: validId,
        version: '01.00.020',
        name: 'No Version Input',
        refUnitId: '-',
        refUnitName: '-',
        refUnitGeneralComment: undefined,
        unit: [],
      },
      success: true,
    });
  });

  it('returns failure payload when valid id lookup has no data', async () => {
    const emptyQuery = createQuery({ data: [], error: null });
    const latestEmptyQuery = createQuery({ data: [], error: null });
    mockFrom.mockReturnValueOnce(emptyQuery as any).mockReturnValueOnce(latestEmptyQuery as any);

    const result = await getReferenceUnit(validId, '01.00.999');

    expect(result).toEqual({
      data: null,
      success: false,
    });
  });
});

describe('unitgroup server classification query contract', () => {
  const params = {
    current: 4,
    pageSize: 100,
    classification: [{ scope: 'classification' as const, code: 'C', path: ['A', 'C'] }],
    datasetFilters: { datasetId: 'id-filter' },
  };
  const filters = { ...params.datasetFilters, classification: params.classification };
  let rpc: MockInstance<(...args: any[]) => any>;
  let session: MockInstance<(...args: any[]) => any>;
  beforeEach(() => {
    rpc = vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: [], error: null });
    session = vi
      .spyOn(supabase.auth, 'getSession')
      .mockResolvedValue({ data: { session: { user: { id: 'actor' }, access_token: 'token' } } });
  });
  afterEach(() => {
    rpc.mockRestore();
    session.mockRestore();
  });

  it('filters ordinary pages before count through the dataset catalog facade', async () => {
    rpc.mockResolvedValueOnce({
      data: [
        {
          id: 'catalog-id',
          version: '01.00.001',
          modified_at: '2026-10-13T00:00:00Z',
          json: {},
          total_count: 150,
        },
      ],
      error: null,
    });
    const result = await getUnitGroupTableAll(
      params,
      { modifiedAt: 'ascend' },
      'en',
      'my',
      '',
      'all',
    );
    expect(rpc).toHaveBeenCalledWith(
      'query_dataset_catalog',
      expect.objectContaining({
        p_dataset_kind: 'unitgroup',
        p_data_source: 'my',
        p_filter_condition: { ...{}, ...filters },
        p_page_size: 100,
        p_page_current: 4,
        p_sort_by: 'modified_at',
        p_sort_direction: 'asc',
      }),
    );
    expect(result).toMatchObject({
      success: true,
      data: [expect.objectContaining({ id: 'catalog-id' })],
      total: 150,
      page: 4,
    });
  });

  it('passes complete filters to lexical search and keeps page inputs', async () => {
    await getUnitGroupTablePgroongaSearch(
      params,
      'en',
      'my',
      'query',
      { datasetId: 'old' },
      'all',
      '',
    );
    expect(rpc).toHaveBeenCalledWith(
      'search_unitgroups',
      expect.objectContaining({
        filter_condition: filters,
        page_size: 100,
        page_current: 4,
      }),
    );
  });

  it('passes complete filters to UUID server pagination', async () => {
    await getUnitGroupTableUuidMentionSearch(
      params,
      'en',
      'my',
      'd1380000-0000-4000-8000-000000000001',
      'all',
      '',
    );
    expect(rpc).toHaveBeenCalledWith(
      'search_dataset_uuid_mentions_page',
      expect.objectContaining({
        p_dataset_kind: 'unitgroup',
        p_filter_condition: { ...{}, ...filters },
        p_page_size: 100,
        p_page_current: 4,
      }),
    );
  });

  it('passes complete filters to hybrid search without filtering one returned page locally', async () => {
    const invoke = vi
      .spyOn(supabase.functions, 'invoke')
      .mockResolvedValue({ data: [], error: null });
    await unitgroup_hybrid_search(params, 'en', 'my', 'query', { datasetId: 'old' }, 'all', '');
    expect(invoke).toHaveBeenCalledWith(
      'unitgroup_hybrid_search',
      expect.objectContaining({
        body: expect.objectContaining({
          filter_condition: filters,
          page_size: 100,
          page_current: 4,
        }),
      }),
    );
    invoke.mockRestore();
  });

  it('preserves open-data publication/source scope together with classification', async () => {
    await getUnitGroupTableAll(params, {}, 'en', 'tg', '', 'all', true);
    expect(rpc).toHaveBeenCalledWith(
      'search_open_data_catalog',
      expect.objectContaining({
        p_filter_condition: { ...{}, ...filters },
        p_source_filter: 'all',
        p_publication_filter: 'all',
        p_page_size: 100,
        p_page_current: 4,
      }),
    );
  });
});
