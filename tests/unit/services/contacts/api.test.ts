import type { Mock, MockInstance } from 'vitest';
/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import * as classificationsCache from '@/services/classifications/cache';
import * as api from '@/services/contacts/api';
import {
  contact_hybrid_search,
  createContact,
  createContactVersion,
  deleteContact,
  getContactDetail,
  getContactTableAll,
  getContactTablePgroongaSearch,
  getContactTableUuidMentionSearch,
  updateContact,
} from '@/services/contacts/api';
import * as contactsUtil from '@/services/contacts/util';
import * as generalApi from '@/services/general/api';
import * as generalUtil from '@/services/general/util';
import { supabase } from '@/services/supabase';

// Mock TIDAS SDK
vi.mock('@tiangong-lca/tidas-sdk/core', () => ({
  __esModule: true,
  createContact: vi.fn().mockReturnValue({
    validateEnhanced: vi.fn().mockReturnValue({ success: true }),
  }),
}));

// Mock dependencies
vi.mock('@/services/supabase', () => ({
  __esModule: true,
  supabase: {
    from: vi.fn(),
    auth: { getSession: vi.fn() },
    functions: { invoke: vi.fn() },
    rpc: vi.fn(),
  },
}));
vi.mock('@/services/general/api');
vi.mock('@/services/classifications/cache');
vi.mock('@/services/general/util');
vi.mock('@/services/contacts/util');

const attachLangNormalizationMetadata =
  generalApi.attachLangNormalizationMetadata as unknown as Mock;
const buildLangNormalizationMetadata = generalApi.buildLangNormalizationMetadata as unknown as Mock;
const getDataDetail = generalApi.getDataDetail as unknown as Mock;
const getTeamIdByUserId = generalApi.getTeamIdByUserId as unknown as Mock;
const invokeDatasetCommand = generalApi.invokeDatasetCommand as unknown as Mock;
const invokeDatasetCreateVersion = generalApi.invokeDatasetCreateVersion as unknown as Mock;
const normalizeLangPayloadForSave = generalApi.normalizeLangPayloadForSave as unknown as Mock;
const getCachedClassificationData =
  classificationsCache.getCachedClassificationData as unknown as Mock;
const getLangText = generalUtil.getLangText as unknown as Mock;
const jsonToList = generalUtil.jsonToList as unknown as Mock;
const genLocalizedClassification = generalUtil.genLocalizedClassification as unknown as Mock;
const classificationToString = generalUtil.classificationToString as unknown as Mock;
const genContactJsonOrdered = contactsUtil.genContactJsonOrdered as unknown as Mock;

describe('Contacts API Service', () => {
  let mockFrom: Mock;
  let mockAuth: Mock;
  let mockFunctions: Mock;
  let mockRpc: Mock;

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup Supabase mock chain
    mockFrom = vi.fn().mockReturnThis();
    mockAuth = vi.fn();
    mockFunctions = vi.fn();
    mockRpc = vi.fn();

    Object.assign(supabase, {
      from: mockFrom,
      auth: { getSession: mockAuth },
      functions: { invoke: mockFunctions },
      rpc: mockRpc,
    });
    mockAuth.mockResolvedValue({
      data: {
        session: {
          user: { id: 'user-123' },
        },
      },
    });
    getTeamIdByUserId.mockResolvedValue('team-123');

    // Default mock implementations
    genContactJsonOrdered.mockImplementation((id: string, data: any) => ({
      contactDataSet: {
        contactInformation: {
          dataSetInformation: {
            'common:UUID': id,
            'common:shortName': data?.contactInformation?.dataSetInformation?.['common:shortName'],
          },
        },
      },
    }));
    normalizeLangPayloadForSave.mockImplementation(async (value: any) => ({
      payload: value,
      validationError: undefined,
    }));
    buildLangNormalizationMetadata.mockImplementation((normalizedResult: any, rawPayload: any) => ({
      normalizedJsonOrdered: normalizedResult?.payload ?? rawPayload,
      langSupplementedPlaceholderPaths: normalizedResult?.supplementedEnglishPlaceholderPaths ?? [],
      langTranslatedPaths: normalizedResult?.translatedPaths ?? [],
    }));
    attachLangNormalizationMetadata.mockImplementation((result: any) => result);
    getLangText.mockImplementation((value: any) => value?.[0]?.['#text'] || '');
    jsonToList.mockImplementation((value: any) => (Array.isArray(value) ? value : [value]));
    genLocalizedClassification.mockReturnValue([{ '@level': '0', '#text': 'Test Classification' }]);
    classificationToString.mockReturnValue('Test Classification');
  });

  describe('createContact', () => {
    it('should create a contact with generated JSON and rule verification', async () => {
      invokeDatasetCommand.mockResolvedValue({
        data: [{ id: 'contact-123', json_ordered: {} }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const testData = {
        contactInformation: {
          dataSetInformation: {
            'common:shortName': [{ '@xml:lang': 'en', '#text': 'Test Contact' }],
          },
        },
      };

      const result = await createContact('contact-123', testData);

      expect(genContactJsonOrdered).toHaveBeenCalledWith('contact-123', testData);
      expect(invokeDatasetCommand).toHaveBeenCalledWith(
        'app_dataset_create',
        expect.objectContaining({
          id: 'contact-123',
          table: 'contacts',
          jsonOrdered: expect.any(Object),
          ruleVerification: true,
        }),
        {
          ruleVerification: true,
        },
      );
      expect(result.data).toBeDefined();
    });

    it('should create a contact when the user has no team id', async () => {
      getTeamIdByUserId.mockResolvedValue(null);
      invokeDatasetCommand.mockResolvedValue({
        data: [{ id: 'contact-no-team', json_ordered: {} }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const result = await createContact('contact-no-team', {});

      expect(invokeDatasetCommand).toHaveBeenCalledWith(
        'app_dataset_create',
        expect.objectContaining({
          id: 'contact-no-team',
          table: 'contacts',
        }),
        expect.any(Object),
      );
      expect(result.data).toBeDefined();
    });

    it('should handle create with invalid data', async () => {
      invokeDatasetCommand.mockResolvedValue({
        data: [{ id: 'contact-123', rule_verification: false }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const result = await createContact('contact-123', {});

      expect(result.data?.[0].rule_verification).toBe(false);
    });

    it('should create a new contact version through the create-version command', async () => {
      invokeDatasetCreateVersion.mockResolvedValue({
        data: [{ id: 'contact-123', version: '01.00.001', rule_verification: true }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const result = await createContactVersion('contact-123', '01.00.000', {});

      expect(invokeDatasetCreateVersion).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'contact-123',
          table: 'contacts',
          sourceVersion: '01.00.000',
          jsonOrdered: expect.any(Object),
          ruleVerification: true,
        }),
        {
          ruleVerification: true,
        },
      );
      expect(result.data?.[0].version).toBe('01.00.001');
    });

    it('should create a new contact version when the user has no team id', async () => {
      getTeamIdByUserId.mockResolvedValue(null);
      invokeDatasetCreateVersion.mockResolvedValue({
        data: [{ id: 'contact-no-team', version: '01.00.001' }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const result = await createContactVersion('contact-no-team', '01.00.000', {});

      expect(invokeDatasetCreateVersion).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'contact-no-team',
          table: 'contacts',
          sourceVersion: '01.00.000',
        }),
        expect.any(Object),
      );
      expect(result.data?.[0].version).toBe('01.00.001');
    });

    it('should return a validation error when language normalization fails during create-version', async () => {
      normalizeLangPayloadForSave.mockResolvedValue({
        payload: undefined,
        validationError: 'invalid_multilang_contact_version',
      });

      const result = await createContactVersion('contact-123', '01.00.000', {});

      expect(invokeDatasetCreateVersion).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        data: null,
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        error: {
          code: 'LANG_VALIDATION_ERROR',
          message: 'invalid_multilang_contact_version',
        },
      });
    });

    it('should return a validation error when language normalization fails during create', async () => {
      normalizeLangPayloadForSave.mockResolvedValue({
        payload: undefined,
        validationError: 'invalid_multilang_contact',
      });

      const result = await createContact('contact-123', {});

      expect(mockFrom).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        data: null,
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        error: {
          message: 'invalid_multilang_contact',
          code: 'LANG_VALIDATION_ERROR',
        },
      });
    });
  });

  describe('updateContact', () => {
    it('should update contact via edge function with session', async () => {
      invokeDatasetCommand.mockResolvedValue({
        data: [{ id: 'contact-123', rule_verification: true }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const testData = {
        contactInformation: {
          dataSetInformation: {
            'common:name': [{ '@xml:lang': 'en', '#text': 'Updated Name' }],
          },
        },
      };

      const result = await updateContact('contact-123', 'v1.0', testData);

      expect(invokeDatasetCommand).toHaveBeenCalledWith(
        'app_dataset_save_draft',
        {
          id: 'contact-123',
          version: 'v1.0',
          table: 'contacts',
          jsonOrdered: expect.any(Object),
          ruleVerification: true,
        },
        {
          ruleVerification: true,
        },
      );
      expect(result).toEqual({
        data: [{ id: 'contact-123', rule_verification: true }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });
    });

    it('should not update contact when no session', async () => {
      invokeDatasetCommand.mockResolvedValue(undefined);

      const result = await updateContact('contact-123', 'v1.0', {});

      expect(invokeDatasetCommand).toHaveBeenCalled();
      expect(result).toBeUndefined();
    });

    it('should handle edge function error', async () => {
      invokeDatasetCommand.mockResolvedValue({
        data: null,
        error: { message: 'Update failed', code: 'FUNCTION_ERROR', details: '', hint: '' },
        count: null,
        status: 500,
        statusText: 'FUNCTION_ERROR',
      });

      const result = await updateContact('contact-123', 'v1.0', {});

      expect(result).toEqual({
        data: null,
        error: { message: 'Update failed', code: 'FUNCTION_ERROR', details: '', hint: '' },
        count: null,
        status: 500,
        statusText: 'FUNCTION_ERROR',
      });
    });

    it('should return a validation error when language normalization fails during update', async () => {
      normalizeLangPayloadForSave.mockResolvedValue({
        payload: undefined,
        validationError: 'invalid_contact_update',
      });

      const result = await updateContact('contact-123', 'v1.0', {});

      expect(invokeDatasetCommand).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        data: null,
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        error: {
          message: 'invalid_contact_update',
          code: 'LANG_VALIDATION_ERROR',
        },
      });
    });

    it('should use an empty bearer token and raw payload fallback when the normalized payload is missing', async () => {
      normalizeLangPayloadForSave.mockResolvedValue({
        payload: undefined,
        validationError: undefined,
      });
      invokeDatasetCommand.mockResolvedValue({
        data: [{ success: true, rule_verification: true }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const result = await updateContact('contact-123', 'v1.0', {
        contactInformation: {
          dataSetInformation: {
            'common:name': [{ '@xml:lang': 'en', '#text': 'Fallback Payload' }],
          },
        },
      });

      expect(invokeDatasetCommand).toHaveBeenCalledWith(
        'app_dataset_save_draft',
        {
          id: 'contact-123',
          version: 'v1.0',
          table: 'contacts',
          jsonOrdered: expect.objectContaining({
            contactDataSet: expect.any(Object),
          }),
          ruleVerification: true,
        },
        {
          ruleVerification: true,
        },
      );
      expect(result).toEqual({
        data: [{ success: true, rule_verification: true }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });
    });

    it('should update a contact when the user has no team id', async () => {
      getTeamIdByUserId.mockResolvedValue(null);
      invokeDatasetCommand.mockResolvedValue({
        data: [{ success: true, rule_verification: true }],
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const result = await updateContact('contact-no-team', '01.00.000', {});

      expect(invokeDatasetCommand).toHaveBeenCalledWith(
        'app_dataset_save_draft',
        expect.objectContaining({
          id: 'contact-no-team',
          table: 'contacts',
        }),
        expect.any(Object),
      );
      expect(result.data).toEqual([{ success: true, rule_verification: true }]);
    });
  });

  describe('deleteContact', () => {
    it('should delete contact by id and version', async () => {
      invokeDatasetCommand.mockResolvedValue({
        data: null,
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      });

      const result = await deleteContact('contact-123', 'v1.0');

      expect(invokeDatasetCommand).toHaveBeenCalledWith('app_dataset_delete', {
        id: 'contact-123',
        version: 'v1.0',
        table: 'contacts',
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

  describe('getContactTableAll', () => {
    const latestContactRow = (overrides: any = {}) => ({
      id: 'contact-1',
      version: '01.00.002',
      modified_at: '2023-01-01T00:00:00Z',
      team_id: 'team-1',
      total_count: 1,
      json: {
        contactDataSet: {
          contactInformation: {
            dataSetInformation: {
              'common:shortName': [{ '@xml:lang': 'en', '#text': 'Contact 1' }],
              'common:name': [{ '@xml:lang': 'en', '#text': 'Full Name 1' }],
              classificationInformation: {
                'common:classification': {
                  'common:class': [{ '@level': '0', '#text': 'Category' }],
                },
              },
              email: 'test@example.com',
            },
          },
        },
      },
      ...overrides,
    });

    it('should fetch latest contact versions with pagination and sorting', async () => {
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });
      getLangText.mockImplementation((value: any) => value?.[0]?.['#text'] ?? '-');
      jsonToList.mockReturnValue([{ '@level': '0', '#text': 'Category' }]);
      classificationToString.mockReturnValue('Category');

      const result = await getContactTableAll(
        { current: 1, pageSize: 10 },
        { modifiedAt: 'descend' },
        'en',
        'tg',
        [],
      );

      expect(mockRpc).toHaveBeenCalledWith('get_latest_contact_versions', {
        page_size: 10,
        page_current: 1,
        data_source: 'tg',
        this_user_id: 'user-123',
        team_id_filter: null,
        state_code_filter: null,
        sort_by: 'modified_at',
        sort_direction: 'desc',
      });
      expect(result).toMatchObject({ page: 1, success: true, total: 1 });
      expect(result.data[0]).toMatchObject({
        id: 'contact-1',
        shortName: 'Contact 1',
        version: '01.00.002',
      });
      expect(getCachedClassificationData).toHaveBeenCalledWith('Contact', 'en', ['all']);
      expect(genLocalizedClassification).toHaveBeenCalled();
      expect(result.data[0]).not.toHaveProperty('latestVersion');
    });

    it('should map Chinese classification rows', async () => {
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });
      getCachedClassificationData.mockResolvedValue([{ '@id': 'cat-1' }]);
      genLocalizedClassification.mockReturnValue(['联系人分类']);
      classificationToString.mockReturnValue('联系人分类');
      getLangText.mockReturnValue('联系人');

      const result = await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'zh', 'tg', []);

      expect(getCachedClassificationData).toHaveBeenCalledWith('Contact', 'zh', ['all']);
      expect(genLocalizedClassification).toHaveBeenCalled();
      expect(result.data[0]).toMatchObject({
        shortName: '联系人',
        classification: '联系人分类',
      });
    });

    it.each([
      ['de', 'Kontakt', 'Kontaktkategorie'],
      ['fr', 'Contact', 'Catégorie de contact'],
    ])(
      'keeps %s content text while resolving classification labels through the manifest cache',
      async (lang, localizedName, localizedClassification) => {
        const shortNames = [
          { '@xml:lang': 'en', '#text': 'Contact' },
          { '@xml:lang': lang, '#text': localizedName },
        ];
        const names = [
          { '@xml:lang': 'en', '#text': 'Full contact name' },
          { '@xml:lang': lang, '#text': `${localizedName} full` },
        ];
        const classifications = [{ '@level': '0', '#text': 'People' }];
        const classificationData = [
          { id: 'people', value: 'People', label: localizedClassification, children: [] },
        ];
        const localizedPath = [{ '@level': '0', '#text': localizedClassification }];

        mockRpc.mockResolvedValue({
          data: [
            latestContactRow({
              json: {
                contactDataSet: {
                  contactInformation: {
                    dataSetInformation: {
                      'common:shortName': shortNames,
                      'common:name': names,
                      classificationInformation: {
                        'common:classification': { 'common:class': classifications },
                      },
                    },
                  },
                },
              },
            }),
          ],
          error: null,
        });
        getCachedClassificationData.mockResolvedValue(classificationData);
        jsonToList.mockReturnValue(classifications);
        genLocalizedClassification.mockReturnValue(localizedPath);
        classificationToString.mockReturnValue(localizedClassification);
        getLangText.mockImplementation((value: any, requestedLanguage: string) => {
          const values = Array.isArray(value) ? value : [value];
          return values.find((item: any) => item?.['@xml:lang'] === requestedLanguage)?.['#text'];
        });

        const result = await getContactTableAll({}, {}, lang, 'tg', []);

        expect(getCachedClassificationData).toHaveBeenCalledWith('Contact', lang, ['all']);
        expect(genLocalizedClassification).toHaveBeenCalledWith(
          classifications,
          classificationData,
        );
        expect(getLangText).toHaveBeenCalledWith(shortNames, lang);
        expect(result.data[0]).toMatchObject({
          shortName: localizedName,
          classification: localizedClassification,
        });
      },
    );

    it('should map sparse Chinese contact rows with default display fields', async () => {
      mockRpc.mockResolvedValue({
        data: [
          latestContactRow({
            modified_at: null,
            json: {
              contactDataSet: {
                contactInformation: {
                  dataSetInformation: {
                    'common:shortName': [{ '@xml:lang': 'zh', '#text': '稀疏联系人' }],
                    'common:name': [{ '@xml:lang': 'zh', '#text': '稀疏联系人全称' }],
                    classificationInformation: {
                      'common:classification': { 'common:class': [] },
                    },
                    email: undefined,
                  },
                },
              },
            },
          }),
        ],
        error: null,
      });
      getCachedClassificationData.mockResolvedValue([{ '@id': 'cat-1' }]);
      genLocalizedClassification.mockReturnValue(['联系人分类']);
      classificationToString.mockReturnValue('联系人分类');
      getLangText.mockImplementation((value: any) => value?.[0]?.['#text'] ?? '-');

      const result = await getContactTableAll({}, {}, 'zh', 'tg', []);

      expect(result.data[0]).toMatchObject({
        email: '-',
      });
      expect(result.data[0].modifiedAt).toBeInstanceOf(Date);
    });

    it('should normalize createdAt sorting and fall back on Chinese mapping errors', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });
      jsonToList.mockImplementation(() => {
        throw new Error('Chinese contact transformation error');
      });

      const result = await getContactTableAll(
        { current: 1, pageSize: 10 },
        { createdAt: 'ascend' },
        'zh',
        'tg',
        [],
      );

      expect(mockRpc).toHaveBeenCalledWith(
        'get_latest_contact_versions',
        expect.objectContaining({
          sort_by: 'created_at',
          sort_direction: 'asc',
        }),
      );
      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(result.data[0]).toEqual({ id: 'contact-1' });

      consoleErrorSpy.mockRestore();
    });

    it.each(['co', 'ex'])('preserves optional institution filtering for %s', async (scope) => {
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });

      await getContactTableAll({}, {}, 'en', scope, 'team-co');

      expect(mockRpc).toHaveBeenCalledWith(
        'get_latest_contact_versions',
        expect.objectContaining({
          data_source: scope,
          team_id_filter: 'team-co',
        }),
      );
    });

    it('should use an empty user id when the session omits user details', async () => {
      mockAuth.mockResolvedValue({ data: { session: {} } });
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });

      await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'tg', []);

      expect(mockRpc).toHaveBeenCalledWith(
        'get_latest_contact_versions',
        expect.objectContaining({
          this_user_id: '',
        }),
      );
    });

    it('should include owner and state filters for my data', async () => {
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });

      await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'my', [], 100);

      expect(mockRpc).toHaveBeenCalledWith(
        'get_latest_contact_versions',
        expect.objectContaining({
          data_source: 'my',
          this_user_id: 'user-123',
          team_id_filter: null,
          state_code_filter: 100,
        }),
      );
    });

    it('should return empty data when my data has no session', async () => {
      mockAuth.mockResolvedValue({ data: { session: null } });

      const result = await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'my', []);

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result).toEqual({ data: [], success: false });
    });

    it('should include team filters for team data and skip when no team exists', async () => {
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });

      await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'te', [], 100);

      expect(getTeamIdByUserId).toHaveBeenCalled();
      expect(mockRpc).toHaveBeenCalledWith(
        'get_latest_contact_versions',
        expect.objectContaining({
          data_source: 'te',
          team_id_filter: 'team-123',
          state_code_filter: 100,
        }),
      );

      mockRpc.mockClear();
      getTeamIdByUserId.mockResolvedValue(null);

      const result = await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'te', []);

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result).toEqual({ data: [], success: true });
    });

    it('should handle empty and error results', async () => {
      mockRpc.mockResolvedValueOnce({ data: [], error: null });

      await expect(
        getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'tg', []),
      ).resolves.toEqual({
        data: [],
        success: true,
      });

      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'Database error' } });

      const result = await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'tg', []);

      expect(consoleLogSpy).toHaveBeenCalledWith('error', { message: 'Database error' });
      expect(result).toEqual({ data: [], success: false });
      consoleLogSpy.mockRestore();
    });

    it('should fall back to id-only rows when contact table mapping throws', async () => {
      mockRpc.mockResolvedValue({ data: [latestContactRow()], error: null });
      getLangText.mockImplementation(() => {
        throw new Error('Transform failed');
      });

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = await getContactTableAll({ current: 1, pageSize: 10 }, {}, 'en', 'tg', []);

      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(result.data[0]).toEqual({ id: 'contact-1' });
      consoleErrorSpy.mockRestore();
    });

    it('should use default paging and sparse field fallbacks', async () => {
      mockRpc.mockResolvedValue({
        data: [
          latestContactRow({
            id: 'contact-defaults',
            modified_at: null,
            total_count: null,
            json: {
              contactDataSet: {
                contactInformation: {
                  dataSetInformation: {
                    'common:shortName': [{ '@xml:lang': 'en', '#text': 'Contact Defaults' }],
                    'common:name': [{ '@xml:lang': 'en', '#text': 'Full Defaults' }],
                    classificationInformation: {
                      'common:classification': { 'common:class': [] },
                    },
                    email: undefined,
                  },
                },
              },
            },
          }),
        ],
        error: null,
      });

      const result = await getContactTableAll({}, {}, 'en', 'tg', []);

      expect(mockRpc).toHaveBeenCalledWith(
        'get_latest_contact_versions',
        expect.objectContaining({
          page_size: 10,
          page_current: 1,
          sort_by: 'modified_at',
          sort_direction: 'desc',
        }),
      );
      expect(result).toMatchObject({ page: 1, total: 0, success: true });
      expect(result.data[0]).toMatchObject({
        id: 'contact-defaults',
        email: '-',
      });
    });
  });

  describe('getContactTablePgroongaSearch', () => {
    const latestSearchRow = (overrides: any = {}) => ({
      id: 'contact-1',
      version: '01.00.002',
      modified_at: '2023-01-01T00:00:00Z',
      team_id: 'team-1',
      total_count: 1,
      json: {
        contactDataSet: {
          contactInformation: {
            dataSetInformation: {
              'common:shortName': [{ '@xml:lang': 'en', '#text': 'Search Result' }],
              'common:name': [{ '@xml:lang': 'en', '#text': 'Full Name' }],
              classificationInformation: {
                'common:classification': {
                  'common:class': [{ '@level': '0', '#text': 'Category' }],
                },
              },
              email: 'search@example.com',
            },
          },
        },
      },
      ...overrides,
    });

    it('routes Contact Hybrid Search through the Edge Function with visibility context', async () => {
      mockFunctions.mockResolvedValue({ data: { data: [latestSearchRow()] }, error: null });
      getLangText.mockImplementation((value: any) => value?.[0]?.['#text'] ?? '-');
      jsonToList.mockReturnValue([{ '@level': '0', '#text': 'Category' }]);
      classificationToString.mockReturnValue('Category');

      const result = await contact_hybrid_search(
        { current: 2, pageSize: 25 },
        'en',
        'tg',
        'contact query',
        { status: 'active' },
        100,
        'c3000000-0000-4000-8000-000000000297',
      );

      expect(mockFunctions).toHaveBeenCalledWith(
        'contact_hybrid_search',
        expect.objectContaining({
          body: {
            query: 'contact query',
            filter_condition: { status: 'active' },
            data_source: 'tg',
            page_size: 25,
            page_current: 2,
            state_code: 100,
            team_id: 'c3000000-0000-4000-8000-000000000297',
          },
        }),
      );
      expect(result).toMatchObject({ page: 2, success: true, total: 1 });
      expect(result.data[0]).toMatchObject({ id: 'contact-1', email: 'search@example.com' });

      await contact_hybrid_search({ current: 1 }, 'en', 'my', 'owner query', {}, 0);
      expect(mockFunctions).toHaveBeenLastCalledWith(
        'contact_hybrid_search',
        expect.objectContaining({
          body: expect.not.objectContaining({ team_id: expect.anything() }),
        }),
      );
    });

    it('should perform latest-version full-text search with pgroonga', async () => {
      mockRpc.mockResolvedValue({ data: [latestSearchRow()], error: null });
      getLangText.mockImplementation((value: any) => value?.[0]?.['#text'] ?? '-');
      jsonToList.mockReturnValue([{ '@level': '0', '#text': 'Category' }]);
      classificationToString.mockReturnValue('Category');

      const result = await getContactTablePgroongaSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'test query',
        {},
        100,
        'team-1',
      );

      expect(mockAuth).toHaveBeenCalled();
      expect(mockRpc).toHaveBeenCalledWith('search_contacts', {
        query_text: 'test query',
        filter_condition: {},
        page_size: 10,
        page_current: 1,
        data_source: 'tg',
        this_user_id: 'user-123',
        team_id_filter: 'team-1',
        state_code_filter: 100,
      });
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.data[0]).not.toHaveProperty('latestVersion');
    });

    it('should handle empty search results', async () => {
      mockRpc.mockResolvedValue({
        data: [],
        error: null,
      });

      const result = await getContactTablePgroongaSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'no results',
        {},
      );

      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should search without state_code parameter', async () => {
      mockRpc.mockResolvedValue({
        data: [],
        error: null,
      });

      await getContactTablePgroongaSearch({ current: 1, pageSize: 10 }, 'en', 'tg', 'query', {});

      expect(mockRpc).toHaveBeenCalledWith('search_contacts', {
        query_text: 'query',
        filter_condition: {},
        page_size: 10,
        page_current: 1,
        data_source: 'tg',
        this_user_id: 'user-123',
        team_id_filter: null,
        state_code_filter: null,
      });
    });

    it('should return unauthorized failure when there is no session for pgroonga search', async () => {
      mockAuth.mockResolvedValue({
        data: { session: null },
      });

      const result = await getContactTablePgroongaSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'query',
        {},
      );

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result).toEqual({ data: [], success: false, error: 'unauthorized' });
    });

    it('should preserve session retrieval error instead of misclassifying as unauthorized', async () => {
      mockAuth.mockResolvedValueOnce({
        data: { session: null },
        error: { message: 'refresh network error' },
      });

      const result = await getContactTablePgroongaSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'query',
        {},
      );

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result).toEqual({
        data: [],
        success: false,
        error: 'refresh network error',
      });
    });

    it('should fall back to auth_session_error when session error message is empty', async () => {
      mockAuth.mockResolvedValueOnce({
        data: { session: null },
        error: { message: '' },
      });

      const result = await getContactTablePgroongaSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'query',
        {},
      );

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result).toEqual({
        data: [],
        success: false,
        error: 'auth_session_error',
      });
    });

    it('should log rpc errors and return the raw rpc response', async () => {
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: 'RPC failed' },
      });

      const result = await getContactTablePgroongaSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'query',
        {},
      );

      expect(consoleLogSpy).toHaveBeenCalledWith('error', { message: 'RPC failed' });
      expect(result).toEqual({
        data: null,
        error: { message: 'RPC failed' },
      });

      consoleLogSpy.mockRestore();
    });

    it('should fall back to id-only rows when pgroonga mapping throws', async () => {
      mockRpc.mockResolvedValue({ data: [latestSearchRow()], error: null });
      getLangText.mockImplementation(() => {
        throw new Error('Transform failed');
      });

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = await getContactTablePgroongaSearch(
        { current: 1, pageSize: 10 },
        'en',
        'tg',
        'broken query',
        {},
      );

      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(result.data[0]).toEqual({ id: 'contact-1' });

      consoleErrorSpy.mockRestore();
    });

    it('should use default paging with state_code and fall back empty pgroonga fields', async () => {
      mockAuth.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-defaults' },
          },
        },
      });

      mockRpc.mockResolvedValue({
        data: [
          latestSearchRow({
            id: 'contact-search-defaults',
            total_count: null,
            json: {
              contactDataSet: {
                contactInformation: {
                  dataSetInformation: {
                    'common:shortName': [{ '@xml:lang': 'en', '#text': 'Search Defaults' }],
                    'common:name': [{ '@xml:lang': 'en', '#text': 'Search Full Defaults' }],
                    classificationInformation: {
                      'common:classification': {
                        'common:class': [{ '@level': '0', '#text': 'Category' }],
                      },
                    },
                    email: undefined,
                  },
                },
              },
            },
          }),
        ],
        error: null,
      });

      const result = await getContactTablePgroongaSearch(
        {},
        'en',
        'my',
        'defaults',
        { status: 'active' },
        0,
      );

      expect(mockRpc).toHaveBeenCalledWith('search_contacts', {
        query_text: 'defaults',
        filter_condition: { status: 'active' },
        page_size: 10,
        page_current: 1,
        data_source: 'my',
        this_user_id: 'user-defaults',
        team_id_filter: null,
        state_code_filter: 0,
      });
      expect(result).toMatchObject({
        page: 1,
        total: 0,
        success: true,
      });
      expect(result.data[0]).toMatchObject({
        id: 'contact-search-defaults',
        email: '-',
      });
    });

    it('should use default paging for pgroonga searches without state_code', async () => {
      mockAuth.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-defaults' },
          },
        },
      });

      mockRpc.mockResolvedValue({
        data: [],
        error: null,
      });

      await getContactTablePgroongaSearch({}, 'en', 'tg', 'defaults', { level: 1 });

      expect(mockRpc).toHaveBeenCalledWith('search_contacts', {
        query_text: 'defaults',
        filter_condition: { level: 1 },
        page_size: 10,
        page_current: 1,
        data_source: 'tg',
        this_user_id: 'user-defaults',
        team_id_filter: null,
        state_code_filter: null,
      });
    });

    it('should map Chinese search rows and skip team data without a team id', async () => {
      mockRpc.mockResolvedValue({ data: [latestSearchRow({ total_count: 3 })], error: null });
      getCachedClassificationData.mockResolvedValue([{ '@id': 'cat-zh' }]);
      genLocalizedClassification.mockReturnValue(['联系人分类']);
      classificationToString.mockReturnValue('联系人分类');
      getLangText.mockReturnValue('联系人');

      const result = await getContactTablePgroongaSearch({}, 'zh', 'tg', '联系人', {});

      expect(getCachedClassificationData).toHaveBeenCalledWith('Contact', 'zh', ['all']);
      expect(result).toMatchObject({ page: 1, success: true, total: 3 });
      expect(result.data[0]).toMatchObject({
        shortName: '联系人',
        classification: '联系人分类',
      });

      mockRpc.mockClear();
      getTeamIdByUserId.mockResolvedValue(null);

      await expect(getContactTablePgroongaSearch({}, 'en', 'te', 'team', {})).resolves.toEqual({
        data: [],
        success: true,
      });
      expect(mockRpc).not.toHaveBeenCalled();
    });
  });

  describe('getContactTableUuidMentionSearch', () => {
    const mentionRow = (overrides: any = {}) => ({
      matched_by: 'json',
      matched_entity_table: 'contacts',
      rank: 1,
      total_count: 1,
      source_entity_kind: 'contact',
      source_id: 'contact-ref',
      source_json: {
        contactDataSet: {
          contactInformation: {
            dataSetInformation: {
              'common:shortName': [{ '@xml:lang': 'en', '#text': 'Referenced contact' }],
              'common:name': [{ '@xml:lang': 'en', '#text': 'Reference Contact Full Name' }],
              classificationInformation: {
                'common:classification': {
                  'common:class': [{ '@level': '0', '#text': 'People' }],
                },
              },
              email: 'ref@example.com',
            },
          },
        },
      },
      source_modified_at: '2024-01-01T00:00:00Z',
      source_team_id: 'team-ref',
      source_version: '01.00.000',
      ...overrides,
    });

    it('maps reference lookup rows into contact table rows', async () => {
      mockRpc.mockResolvedValue({
        data: [mentionRow()],
        error: null,
      });
      getLangText.mockImplementation((value: any) => value?.[0]?.['#text'] ?? '-');
      jsonToList.mockReturnValue([{ '@level': '0', '#text': 'People' }]);
      classificationToString.mockReturnValue('People');

      const result = await getContactTableUuidMentionSearch(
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
          p_dataset_kind: 'contact',
          p_state_code: 100,
          p_team_id: 'team-1',

          p_uuid: 'd1380000-0000-4000-8000-000000000001',
        }),
      );
      expect(result).toMatchObject({
        data: [
          expect.objectContaining({
            id: 'contact-ref',
            shortName: 'Referenced contact',
            name: 'Reference Contact Full Name',
            classification: 'People',
            email: 'ref@example.com',
            teamId: 'team-ref',
            version: '01.00.000',
          }),
        ],
        success: true,
        total: 1,
      });
    });

    it('returns empty table data when reference lookup fails', async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: 'lookup failed' },
      });

      const result = await getContactTableUuidMentionSearch(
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
          p_dataset_kind: 'contact',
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

  describe('getContactDetail', () => {
    it('should delegate to getDataDetail with contacts table', async () => {
      const mockDetail = { data: { id: 'contact-detail' }, success: true };

      getDataDetail.mockResolvedValue(mockDetail);

      const result = await getContactDetail('contact-detail', '01.00.000');

      expect(getDataDetail).toHaveBeenCalledWith('contact-detail', '01.00.000', 'contacts');
      expect(result).toBe(mockDetail);
    });
  });
  describe('contact server classification query contract', () => {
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
      rpc = vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: [], error: null } as any);
      session = vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
        data: { session: { user: { id: 'actor' }, access_token: 'token' } },
      } as any);
    });
    afterEach(() => {
      rpc?.mockRestore();
      session?.mockRestore();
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
      const result = await api.getContactTableAll(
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
          p_dataset_kind: 'contact',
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
      await api.getContactTablePgroongaSearch(
        params,
        'en',
        'my',
        'query',
        { datasetId: 'old' },
        'all',
        '',
      );
      expect(rpc).toHaveBeenCalledWith(
        'search_contacts',
        expect.objectContaining({
          filter_condition: filters,
          page_size: 100,
          page_current: 4,
        }),
      );
    });

    it('passes complete filters to UUID server pagination', async () => {
      await api.getContactTableUuidMentionSearch(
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
          p_dataset_kind: 'contact',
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
      await api.contact_hybrid_search(params, 'en', 'my', 'query', { datasetId: 'old' }, 'all', '');
      expect(invoke).toHaveBeenCalledWith(
        'contact_hybrid_search',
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
      await api.getContactTableAll(params, {}, 'en', 'tg', '', 'all', true);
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
});
