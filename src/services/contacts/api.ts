import { validateDatasetRuleVerification } from '@/pages/Utils/review';
import {
  classificationToString,
  genLocalizedClassification,
  getLangText,
  jsonToList,
} from '../general/util';

import { supabase } from '@/services/supabase';
import { hasDatasetCatalogFilters, queryMappedDatasetCatalog } from '../datasetCatalog/api';
import {
  withDatasetClassification,
  type DatasetTableParams,
} from '../general/datasetClassification';
import { normalizeDeleteCommandResult } from '@/services/supabase/data';
import { getCachedClassificationData } from '../classifications/cache';
import {
  mapDatasetUuidMentionRowsToListRows,
  normalizeDatasetUuidMentionTeamId,
  searchDatasetJsonUuidMentionPage,
} from '../datasetUuidMentionSearch/api';
import {
  attachLangNormalizationMetadata,
  buildLangNormalizationMetadata,
  getDataDetail,
  getTeamIdByUserId,
  invokeDatasetCommand,
  invokeDatasetCreateVersion,
  normalizeLangPayloadForSave,
  type NormalizeLangPayloadForSaveOptions,
} from '../general/api';
import { invokeFoundationHybridSearch } from '../general/hybridSearch';
import { queryMappedOpenDataCatalog } from '../openDataCatalog/api';
import { resolveTableSort, type SortOrder } from '../general/tableSort';
import { genContactJsonOrdered } from './util';

type ContactListRpcRow = {
  id?: string;
  json?: any;
  version?: string;
  modified_at?: string;
  team_id?: string;
  total_count?: number | string | null;
};

function normalizeContactTotalCount(row?: ContactListRpcRow): number {
  return Number(row?.total_count ?? 0) || 0;
}

function normalizeContactSortBy(sortBy: string): string {
  if (sortBy === 'modifiedAt') {
    return 'modified_at';
  }
  if (sortBy === 'createdAt') {
    return 'created_at';
  }
  return sortBy;
}

function normalizeContactSortDirection(orderBy: SortOrder): 'asc' | 'desc' {
  return orderBy === 'ascend' ? 'asc' : 'desc';
}

function getOptionalTeamId(tid: string | []): string | null {
  if (typeof tid === 'string' && tid.length > 0) {
    return tid;
  }
  return null;
}

async function getContactTeamFilter(dataSource: string, tid: string | []) {
  if (dataSource === 'te') {
    return await getTeamIdByUserId();
  }
  if (dataSource === 'tg' || dataSource === 'co' || dataSource === 'ex') {
    return getOptionalTeamId(tid);
  }
  return null;
}

async function mapContactListRows(rows: ContactListRpcRow[], lang: string): Promise<any[]> {
  const classificationData = await getCachedClassificationData('Contact', lang, ['all']);

  return rows.map((i) => {
    try {
      const dataInfo = i.json?.contactDataSet?.contactInformation?.dataSetInformation;
      const classifications = jsonToList(
        dataInfo?.classificationInformation?.['common:classification']?.['common:class'],
      );

      return {
        key: i.id + ':' + i.version,
        id: i.id,
        shortName: getLangText(dataInfo?.['common:shortName'], lang),
        name: getLangText(dataInfo?.['common:name'], lang),
        classification: classificationToString(
          genLocalizedClassification(classifications, classificationData),
        ),
        email: dataInfo?.email ?? '-',
        version: i.version,
        modifiedAt: new Date(i.modified_at ?? ''),
        teamId: i.team_id,
      };
    } catch (e) {
      console.error(e);
      return {
        id: i.id,
      };
    }
  });
}

export async function createContact(
  id: string,
  data: any,
  options?: NormalizeLangPayloadForSaveOptions,
) {
  const rawData = genContactJsonOrdered(id, data);
  const normalizedResult = await normalizeLangPayloadForSave(rawData, options);
  const newData = normalizedResult?.payload ?? rawData;
  const validationError = normalizedResult?.validationError;
  const langMetadata = buildLangNormalizationMetadata(normalizedResult, rawData);
  if (validationError) {
    return attachLangNormalizationMetadata(
      {
        data: null,
        error: {
          message: validationError,
          code: 'LANG_VALIDATION_ERROR',
          details: '',
          hint: '',
          name: 'LangValidationError',
        },
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        count: null,
      },
      langMetadata,
      options,
    );
  }
  const userTeamId = (await getTeamIdByUserId()) ?? '';
  const { ruleVerification: rule_verification } = await validateDatasetRuleVerification(
    'contact data set',
    newData,
    userTeamId,
  );
  const result = await invokeDatasetCommand(
    'app_dataset_create',
    {
      id,
      table: 'contacts',
      jsonOrdered: newData,
      ruleVerification: rule_verification,
    },
    {
      ruleVerification: rule_verification,
    },
  );
  return attachLangNormalizationMetadata(result, langMetadata, options);
}

export async function createContactVersion(
  id: string,
  sourceVersion: string,
  data: any,
  options?: NormalizeLangPayloadForSaveOptions,
) {
  const rawData = genContactJsonOrdered(id, data);
  const normalizedResult = await normalizeLangPayloadForSave(rawData, options);
  const newData = normalizedResult?.payload ?? rawData;
  const validationError = normalizedResult?.validationError;
  const langMetadata = buildLangNormalizationMetadata(normalizedResult, rawData);
  if (validationError) {
    return attachLangNormalizationMetadata(
      {
        data: null,
        error: {
          message: validationError,
          code: 'LANG_VALIDATION_ERROR',
          details: '',
          hint: '',
          name: 'LangValidationError',
        },
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        count: null,
      },
      langMetadata,
      options,
    );
  }
  const userTeamId = (await getTeamIdByUserId()) ?? '';
  const { ruleVerification: rule_verification } = await validateDatasetRuleVerification(
    'contact data set',
    newData,
    userTeamId,
  );
  const result = await invokeDatasetCreateVersion(
    {
      id,
      table: 'contacts',
      sourceVersion,
      jsonOrdered: newData,
      ruleVerification: rule_verification,
    },
    {
      ruleVerification: rule_verification,
    },
  );
  return attachLangNormalizationMetadata(result, langMetadata, options);
}

export async function updateContact(
  id: string,
  version: string,
  data: any,
  options?: NormalizeLangPayloadForSaveOptions,
) {
  const rawData = genContactJsonOrdered(id, data);
  const normalizedResult = await normalizeLangPayloadForSave(rawData, options);
  const newData = normalizedResult?.payload ?? rawData;
  const validationError = normalizedResult?.validationError;
  const langMetadata = buildLangNormalizationMetadata(normalizedResult, rawData);
  if (validationError) {
    return attachLangNormalizationMetadata(
      {
        data: null,
        error: {
          message: validationError,
          code: 'LANG_VALIDATION_ERROR',
          details: '',
          hint: '',
          name: 'LangValidationError',
        },
        status: 400,
        statusText: 'LANG_VALIDATION_ERROR',
        count: null,
      },
      langMetadata,
      options,
    );
  }
  const userTeamId = (await getTeamIdByUserId()) ?? '';
  const { ruleVerification: rule_verification } = await validateDatasetRuleVerification(
    'contact data set',
    newData,
    userTeamId,
  );
  const result = await invokeDatasetCommand(
    'app_dataset_save_draft',
    {
      id,
      version,
      table: 'contacts',
      jsonOrdered: newData,
      ruleVerification: rule_verification,
    },
    {
      ruleVerification: rule_verification,
    },
  );
  return attachLangNormalizationMetadata(result, langMetadata, options);
}

export async function deleteContact(id: string, version: string) {
  const result = await invokeDatasetCommand('app_dataset_delete', {
    id,
    version,
    table: 'contacts',
  });
  return normalizeDeleteCommandResult(result);
}

export async function getContactTableAll(
  params: DatasetTableParams,
  sort: Record<string, SortOrder>,
  lang: string,
  dataSource: string,
  tid: string | [],
  stateCode?: string | number,
  useOpenDataCatalog?: boolean,
) {
  const filterCondition = withDatasetClassification(params, {});
  const { field: sortBy, order: orderBy } = resolveTableSort(sort, 'modified_at');
  if (dataSource === 'tg' && useOpenDataCatalog) {
    return queryMappedOpenDataCatalog(
      {
        datasetKind: 'contact',
        filterCondition,
        mode: 'list',
        pageCurrent: params.current,
        pageSize: params.pageSize,
        sortBy: normalizeContactSortBy(sortBy),
        sortDirection: normalizeContactSortDirection(orderBy),
      },
      (rows) => mapContactListRows(rows, lang),
    );
  }

  const session = await supabase.auth.getSession();
  if (dataSource === 'my' && !session.data.session) {
    return Promise.resolve({
      data: [],
      success: false,
    });
  }

  const teamId = await getContactTeamFilter(dataSource, tid);
  if (dataSource === 'te' && !teamId) {
    return Promise.resolve({
      data: [],
      success: true,
    });
  }

  if (hasDatasetCatalogFilters(params)) {
    return queryMappedDatasetCatalog(
      {
        datasetKind: 'contact',
        dataSource,
        filterCondition,
        stateCode,
        teamId,
        pageCurrent: params.current,
        pageSize: params.pageSize,
        sortBy: normalizeContactSortBy(sortBy),
        sortDirection: normalizeContactSortDirection(orderBy),
      },
      // eslint-disable-next-line no-use-before-define
      (rows) => mapContactListRows(rows, lang),
    );
  }

  const result = await supabase.rpc('get_latest_contact_versions', {
    page_size: params.pageSize ?? 10,
    page_current: params.current ?? 1,
    data_source: dataSource,
    this_user_id: session.data.session?.user?.id ?? '',
    team_id_filter: teamId,
    state_code_filter: typeof stateCode === 'number' ? stateCode : null,
    sort_by: normalizeContactSortBy(sortBy),
    sort_direction: normalizeContactSortDirection(orderBy),
  });

  if (result.error) {
    console.log('error', result.error);
  }

  if (result.data) {
    if (result.data.length === 0) {
      return Promise.resolve({
        data: [],
        success: true,
      });
    }

    const data = await mapContactListRows(result.data, lang);

    return Promise.resolve({
      data: data,
      page: params.current ?? 1,
      success: true,
      total: normalizeContactTotalCount(result.data[0]),
    });
  }
  return Promise.resolve({
    data: [],
    success: false,
  });
}

export async function getContactTablePgroongaSearch(
  params: DatasetTableParams,
  // sort: Record<string, SortOrder>,
  lang: string,
  dataSource: string,
  queryText: string,
  rawFilterCondition: any,
  stateCode?: string | number,
  tid: string | [] = [],
  useOpenDataCatalog?: boolean,
) {
  const filterCondition = withDatasetClassification(params, rawFilterCondition);
  if (dataSource === 'tg' && useOpenDataCatalog) {
    return queryMappedOpenDataCatalog(
      {
        datasetKind: 'contact',
        filterCondition,
        mode: 'lexical',
        pageCurrent: params.current,
        pageSize: params.pageSize,
        queryText,
        queryTerms: [queryText],
      },
      (rows) => mapContactListRows(rows, lang),
    );
  }
  const session = await supabase.auth.getSession();
  if (session.error) {
    return {
      data: [],
      success: false,
      error: session.error.message || 'auth_session_error',
    };
  }
  if (!session.data.session) {
    return {
      data: [],
      success: false,
      error: 'unauthorized',
    };
  }
  const teamId = await getContactTeamFilter(dataSource, tid);
  if (dataSource === 'te' && !teamId) {
    return Promise.resolve({
      data: [],
      success: true,
    });
  }

  const result: any = await supabase.rpc('search_contacts', {
    query_text: queryText,
    filter_condition: filterCondition,
    page_size: params.pageSize ?? 10,
    page_current: params.current ?? 1,
    data_source: dataSource,
    this_user_id: session.data.session.user?.id,
    team_id_filter: teamId,
    state_code_filter: typeof stateCode === 'number' ? stateCode : null,
  });
  if (result.error) {
    console.log('error', result.error);
  }
  if (result.data) {
    if (result.data.length === 0) {
      return Promise.resolve({
        data: [],
        success: true,
      });
    }

    const data = await mapContactListRows(result.data, lang);

    return Promise.resolve({
      data: data,
      page: params.current ?? 1,
      success: true,
      total: normalizeContactTotalCount(result.data[0]),
    });
  }
  return result;
}

export async function contact_hybrid_search(
  params: DatasetTableParams,
  lang: string,
  dataSource: string,
  queryText: string,
  rawFilterCondition: unknown,
  stateCode?: string | number,
  tid: string | [] = [],
  useOpenDataCatalog?: boolean,
) {
  const filterCondition = withDatasetClassification(params, rawFilterCondition);
  return invokeFoundationHybridSearch({
    dataSource,
    filterCondition,
    functionName: 'contact_hybrid_search',
    lang,
    mapRows: mapContactListRows,
    params,
    queryText,
    stateCode,
    teamId: await getContactTeamFilter(dataSource, tid),
    useOpenDataCatalog,
  });
}

export async function getContactTableUuidMentionSearch(
  params: DatasetTableParams,
  lang: string,
  dataSource: string,
  uuid: string,
  stateCode?: string | number,
  tid?: string | [],
  useOpenDataCatalog?: boolean,
) {
  const filterCondition = withDatasetClassification(params, {});
  if (dataSource === 'tg' && useOpenDataCatalog) {
    return queryMappedOpenDataCatalog(
      {
        datasetKind: 'contact',
        filterCondition,
        mode: 'uuid',
        pageCurrent: params.current,
        pageSize: params.pageSize,
        queryText: uuid,
      },
      (rows) => mapContactListRows(rows, lang),
    );
  }
  const result = await searchDatasetJsonUuidMentionPage({
    dataSource,
    filterCondition,
    pageCurrent: params.current,
    pageSize: params.pageSize,
    sourceEntityKinds: ['contact'],
    stateCode,
    teamId: normalizeDatasetUuidMentionTeamId(tid),
    uuid,
  });
  if (!result.success) {
    return { ...result, data: [] };
  }

  return {
    ...result,
    data: await mapContactListRows(mapDatasetUuidMentionRowsToListRows(result.data), lang),
  };
}

export async function getContactDetail(id: string, version: string) {
  return getDataDetail(id, version, 'contacts');
}
