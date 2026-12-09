/**
 * Tests for shared team-contribution helper
 * Path: src/services/general/contribute.ts
 */

import { extractContributeDataError } from '@/components/ContributeData/utils';
import { contributeDatasetWithRefs } from '@/services/general/contribute';

const mockGetAllRefObj = jest.fn();
const mockGetRefTableName = jest.fn();
const mockGetCurrentUser = jest.fn();
const mockContributeSource = jest.fn();
const mockGetRefData = jest.fn();

jest.mock('@/pages/Utils/review', () => ({
  __esModule: true,
  getAllRefObj: (...args: any[]) => mockGetAllRefObj(...args),
  getRefTableName: (...args: any[]) => mockGetRefTableName(...args),
}));

jest.mock('@/services/auth', () => ({
  __esModule: true,
  getCurrentUser: (...args: any[]) => mockGetCurrentUser(...args),
}));

jest.mock('@/services/general/api', () => ({
  __esModule: true,
  contributeSource: (...args: any[]) => mockContributeSource(...args),
  getRefData: (...args: any[]) => mockGetRefData(...args),
}));

describe('contributeDatasetWithRefs', () => {
  const rootId = 'dataset-1';
  const rootVersion = '01.00.000';
  const userId = 'user-1';

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ userid: userId });
    mockGetAllRefObj.mockReturnValue([]);
    mockGetRefTableName.mockImplementation((type: string) => {
      const mapping: Record<string, string> = {
        'contact data set': 'contacts',
        'source data set': 'sources',
        'process data set': 'processes',
        'lifeCycleModel data set': 'lifecyclemodels',
      };
      return mapping[type] ?? '';
    });
  });

  it('returns an error without calling loadDetail when current user has no userid', async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);
    const loadDetail = jest.fn();
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await contributeDatasetWithRefs({
      id: rootId,
      version: rootVersion,
      rootType: 'process data set',
      loadDetail,
    });

    expect(result).toEqual({ error: true, message: 'Failed to get current user' });
    expect(loadDetail).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalledWith('Failed to get current user');
    consoleSpy.mockRestore();
  });

  it('propagates structured Supabase/Edge errors returned by contributeSource without masking success', async () => {
    const publishedError = {
      code: 'DATA_ALREADY_PUBLISHED',
      message: 'Published data cannot be reassigned to another team',
    };
    mockContributeSource.mockResolvedValueOnce({
      data: null,
      error: publishedError,
      count: null,
      status: 400,
      statusText: 'DATA_ALREADY_PUBLISHED',
    });

    const result = await contributeDatasetWithRefs({
      id: rootId,
      version: rootVersion,
      rootType: 'process data set',
      loadDetail: async () => ({ data: [{ id: rootId }] }),
    });

    expect(result).toEqual({
      success: false,
      needContribute: [{ id: rootId, version: rootVersion, type: 'process data set' }],
      contributeResults: [
        {
          success: false,
          error: publishedError,
          data: {
            data: null,
            error: publishedError,
            count: null,
            status: 400,
            statusText: 'DATA_ALREADY_PUBLISHED',
          },
          id: rootId,
          version: rootVersion,
          type: 'process data set',
        },
      ],
    });
    expect(extractContributeDataError(result)).toBe(publishedError);
  });

  it('propagates boolean error and success=false envelopes returned by contributeSource', async () => {
    mockGetAllRefObj
      .mockReturnValueOnce([
        { '@refObjectId': 'contact-1', '@version': rootVersion, '@type': 'contact data set' },
        { '@refObjectId': 'source-1', '@version': rootVersion, '@type': 'source data set' },
      ])
      .mockReturnValue([]);

    mockGetRefData
      .mockResolvedValueOnce({
        success: true,
        data: { stateCode: 10, userId, json: {} },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { stateCode: 10, userId, json: {} },
      });

    mockContributeSource
      .mockResolvedValueOnce({ error: true, message: 'Contribute failed' })
      .mockResolvedValueOnce({ success: false, message: 'Backend rejected source' })
      .mockResolvedValueOnce({ success: false, message: '   ' });

    const result = await contributeDatasetWithRefs({
      id: rootId,
      version: rootVersion,
      rootType: 'lifeCycleModel data set',
      loadDetail: async () => ({ success: true }),
    });

    expect(result.success).toBe(false);
    expect(result.contributeResults).toEqual([
      {
        success: false,
        error: true,
        data: { error: true, message: 'Contribute failed' },
        id: 'contact-1',
        version: rootVersion,
        type: 'contact data set',
      },
      {
        success: false,
        error: 'Backend rejected source',
        data: { success: false, message: 'Backend rejected source' },
        id: 'source-1',
        version: rootVersion,
        type: 'source data set',
      },
      {
        success: false,
        error: 'Contribute failed',
        data: { success: false, message: '   ' },
        id: rootId,
        version: rootVersion,
        type: 'lifeCycleModel data set',
      },
    ]);
    expect(extractContributeDataError(result)).toBe(true);
  });

  it('propagates success=false without a message through extractContributeDataError', async () => {
    mockContributeSource.mockResolvedValueOnce({ success: false });

    const result = await contributeDatasetWithRefs({
      id: rootId,
      version: rootVersion,
      rootType: 'process data set',
      loadDetail: async () => ({ data: [] }),
    });

    expect(result.success).toBe(false);
    expect(result.contributeResults).toEqual([
      {
        success: false,
        error: 'Contribute failed',
        data: { success: false },
        id: rootId,
        version: rootVersion,
        type: 'process data set',
      },
    ]);
    expect(extractContributeDataError(result)).toBe('Contribute failed');
  });

  it('treats primitive, null, and array contributeSource responses without error fields as successful', async () => {
    mockGetAllRefObj
      .mockReturnValueOnce([
        { '@refObjectId': 'contact-1', '@version': rootVersion, '@type': 'contact data set' },
        { '@refObjectId': 'source-1', '@version': rootVersion, '@type': 'source data set' },
      ])
      .mockReturnValue([]);

    mockGetRefData
      .mockResolvedValueOnce({
        success: true,
        data: { stateCode: 0, userId, json: null },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { stateCode: 0, userId, json: null },
      });

    mockContributeSource
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce({ data: [{ id: rootId }], error: null, status: 200 });

    const result = await contributeDatasetWithRefs({
      id: rootId,
      version: rootVersion,
      rootType: 'process data set',
      loadDetail: async () => ({ data: [] }),
    });

    expect(result.success).toBe(true);
    expect(extractContributeDataError(result)).toBeNull();
  });

  it('skips failed ref lookups, non-owned/public/team refs, and returns success=false on thrown or invalid-table items', async () => {
    const nestedJson = { nested: true };
    mockGetAllRefObj.mockImplementation((value: any) => {
      if (value?.root) {
        return [
          { '@refObjectId': 'contact-1', '@version': rootVersion, '@type': 'contact data set' },
          { '@refObjectId': 'contact-1', '@version': rootVersion, '@type': 'contact data set' },
          { '@refObjectId': 'unknown-1', '@version': rootVersion, '@type': 'unknown data set' },
          { '@refObjectId': 'missing-1', '@version': rootVersion, '@type': 'source data set' },
          { '@refObjectId': 'boom-1', '@version': rootVersion, '@type': 'source data set' },
        ];
      }
      if (value === nestedJson) {
        return [
          { '@refObjectId': 'public-1', '@version': rootVersion, '@type': 'source data set' },
          { '@refObjectId': 'team-1', '@version': rootVersion, '@type': 'source data set' },
          { '@refObjectId': 'other-1', '@version': rootVersion, '@type': 'source data set' },
          { '@refObjectId': 'contact-1', '@version': rootVersion, '@type': 'contact data set' },
        ];
      }
      return [];
    });

    mockGetRefData.mockImplementation(async (refId: string) => {
      if (refId === 'contact-1') {
        return { success: true, data: { stateCode: 10, userId, json: nestedJson } };
      }
      if (refId === 'public-1') {
        return { success: true, data: { stateCode: 100, userId, json: {} } };
      }
      if (refId === 'team-1') {
        return { success: true, data: { stateCode: 200, userId, json: {} } };
      }
      if (refId === 'other-1') {
        return { success: true, data: { stateCode: 10, userId: 'other-user', json: {} } };
      }
      if (refId === 'boom-1') {
        throw new Error('ref fetch failed');
      }
      return { success: false, data: null };
    });

    mockContributeSource.mockRejectedValueOnce(new Error('network failure'));
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await contributeDatasetWithRefs({
      id: rootId,
      version: rootVersion,
      rootType: 'unknown root type',
      loadDetail: async () => ({ root: true }),
    });

    expect(result.success).toBe(false);
    expect(result.needContribute).toEqual([
      expect.objectContaining({ id: 'contact-1', type: 'contact data set' }),
      { id: rootId, version: rootVersion, type: 'unknown root type' },
    ]);
    expect(result.contributeResults).toEqual([
      {
        success: false,
        error: expect.any(Error),
        id: 'contact-1',
        version: rootVersion,
      },
      {
        success: false,
        error: 'Invalid table name',
        id: rootId,
        version: rootVersion,
      },
    ]);
    expect(consoleSpy).toHaveBeenCalledWith('Error fetching ref data:', expect.any(Error));
    expect(consoleSpy).toHaveBeenCalledWith('Error contributing data:', expect.any(Error));
    consoleSpy.mockRestore();
  });
});
