import { validateDatasetRuleVerification } from '@/pages/Utils/review';
import { readMatchedHybridRows } from '@/services/general/hybridVersions';
import { type SupportedContentLanguage } from '@/services/general/contentLanguageRegistry';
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
import { publicEntity } from '@/services/supabase/public';
import { FunctionRegion } from '@supabase/supabase-js';
import { getCachedFlowCategorizationAll } from '../classifications/cache';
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
import {
  createTidasScalarValidationError,
  validateFlowTidasScalarStorage,
} from '../general/tidasScalarStorage';
import { resolveTableSort, type SortOrder } from '../general/tableSort';
import { getILCDLocationByValues } from '../locations/api';
import { getCachedLocationData } from '../locations/cache';
import { addOpenDataCatalogScope, queryMappedOpenDataCatalog } from '../openDataCatalog/api';
import type { FlowTable } from './data';
import { genFlowJsonOrdered, genFlowName } from './util';

const getFlowTidasScalarValidationError = (payload: unknown) => {
  const issues = validateFlowTidasScalarStorage(payload);
  return issues.length > 0 ? createTidasScalarValidationError(issues) : undefined;
};

function normalizeLocationData(response: any): any[] {
  if (Array.isArray(response)) {
    return response;
  }
  if (Array.isArray(response?.data)) {
    return response.data;
  }
  return [];
}

async function fetchLocationLookup(
  lang: string,
  locations: Array<string | string[] | null | undefined>,
) {
  const codes = Array.from(
    new Set(
      locations
        .flat()
        .filter((code): code is string => typeof code === 'string' && code.trim().length > 0),
    ),
  );

  if (codes.length === 0) {
    await getCachedLocationData(lang, []);
    return [];
  }

  let locationData = normalizeLocationData(await getCachedLocationData(lang, codes));

  if (locationData.length === 0) {
    const fallback = await getILCDLocationByValues(lang, codes);
    locationData = normalizeLocationData(fallback);
  }

  return locationData;
}

function resolveLocationOfSupply(
  code: string | string[] | undefined,
  locationData: Array<Record<string, any>>,
) {
  if (!code) {
    return '-';
  }
  return (Array.isArray(code) ? code : [code])
    .map((value) => locationData.find((item) => item?.['@value'] === value)?.['#text'] ?? value)
    .join('; ');
}

type FlowClassificationFilter = {
  scope: 'elementary' | 'classification';
  code: string;
};

type FlowSearchFilters = {
  flowType?: string;
  asInput?: boolean;
  classification?: FlowClassificationFilter[];
};

type FlowSearchOrderBy = {
  key: 'common:class' | 'baseName';
  lang?: SupportedContentLanguage;
  order: 'asc' | 'desc';
};

type FlowListRpcRow = {
  id?: string;
  json?: any;
  version?: string;
  modified_at?: string;
  team_id?: string;
  total_count?: number | string | null;
};

function normalizeFlowTotalCount(row?: FlowListRpcRow): number {
  return Number(row?.total_count ?? 0) || 0;
}

function normalizeFlowResultTotalCount(resultData: FlowListRpcRow[], resultBody?: any): number {
  return (
    normalizeFlowTotalCount(resultData[0]) ||
    Number((resultData as any).total_count ?? 0) ||
    Number(resultBody?.total_count ?? 0) ||
    0
  );
}

function normalizeFlowSortBy(sortBy: string): string {
  if (sortBy === 'modifiedAt') {
    return 'modified_at';
  }
  if (sortBy === 'createdAt') {
    return 'created_at';
  }
  return sortBy;
}

function normalizeFlowSortDirection(orderBy: SortOrder): 'asc' | 'desc' {
  return orderBy === 'ascend' ? 'asc' : 'desc';
}

function getLocalizedFlowClassification(
  classificationInformation: any,
  typeOfDataSet: string | undefined,
  categorizationData: Awaited<ReturnType<typeof getCachedFlowCategorizationAll>> | null | undefined,
): string {
  const elementaryFlow = typeOfDataSet === 'Elementary flow';
  const classificationSource = elementaryFlow
    ? classificationInformation?.['common:elementaryFlowCategorization']?.['common:category']
    : classificationInformation?.['common:classification']?.['common:class'];
  const classificationTree = elementaryFlow
    ? (categorizationData?.categoryElementaryFlow ?? [])
    : (categorizationData?.category ?? []);

  return classificationToString(
    genLocalizedClassification(jsonToList(classificationSource), classificationTree),
  );
}

function getOptionalTeamId(tid: string | []): string | null {
  if (typeof tid === 'string' && tid.length > 0) {
    return tid;
  }
  return null;
}

async function getFlowTeamFilter(dataSource: string, tid: string | []): Promise<string | null> {
  if (dataSource === 'te') {
    return (await getTeamIdByUserId()) ?? null;
  }
  return getOptionalTeamId(tid);
}

export async function createFlows(
  id: string,
  data: any,
  options?: NormalizeLangPayloadForSaveOptions,
) {
  const rawData = genFlowJsonOrdered(id, data);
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
  const scalarValidationError = getFlowTidasScalarValidationError(newData);
  if (scalarValidationError) {
    return attachLangNormalizationMetadata(scalarValidationError, langMetadata, options);
  }
  const userTeamId = (await getTeamIdByUserId()) ?? '';
  const { ruleVerification: rule_verification } = await validateDatasetRuleVerification(
    'flow data set',
    newData,
    userTeamId,
  );
  const result = await invokeDatasetCommand(
    'app_dataset_create',
    {
      id,
      table: 'flows',
      jsonOrdered: newData,
      ruleVerification: rule_verification,
    },
    {
      ruleVerification: rule_verification,
    },
  );
  return attachLangNormalizationMetadata(result, langMetadata, options);
}

export async function createFlowsVersion(
  id: string,
  sourceVersion: string,
  data: any,
  options?: NormalizeLangPayloadForSaveOptions,
) {
  const rawData = genFlowJsonOrdered(id, data);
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
  const scalarValidationError = getFlowTidasScalarValidationError(newData);
  if (scalarValidationError) {
    return attachLangNormalizationMetadata(scalarValidationError, langMetadata, options);
  }
  const userTeamId = (await getTeamIdByUserId()) ?? '';
  const { ruleVerification: rule_verification } = await validateDatasetRuleVerification(
    'flow data set',
    newData,
    userTeamId,
  );
  const result = await invokeDatasetCreateVersion(
    {
      id,
      table: 'flows',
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

export async function updateFlows(
  id: string,
  version: string,
  data: any,
  options?: NormalizeLangPayloadForSaveOptions,
) {
  const rawData = genFlowJsonOrdered(id, data);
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
  const scalarValidationError = getFlowTidasScalarValidationError(newData);
  if (scalarValidationError) {
    return attachLangNormalizationMetadata(scalarValidationError, langMetadata, options);
  }
  const userTeamId = (await getTeamIdByUserId()) ?? '';
  const { ruleVerification: rule_verification } = await validateDatasetRuleVerification(
    'flow data set',
    newData,
    userTeamId,
  );
  const result = await invokeDatasetCommand(
    'app_dataset_save_draft',
    {
      id,
      version,
      table: 'flows',
      jsonOrdered: newData,
      ruleVerification: rule_verification,
    },
    {
      ruleVerification: rule_verification,
    },
  );
  return attachLangNormalizationMetadata(result, langMetadata, options);
}

export async function deleteFlows(id: string, version: string) {
  const result = await invokeDatasetCommand('app_dataset_delete', {
    id,
    version,
    table: 'flows',
  });
  return normalizeDeleteCommandResult(result);
}

export async function getFlowTableAll(
  params: DatasetTableParams,
  sort: Record<string, SortOrder>,
  lang: string,
  dataSource: string,
  tid: string | [],
  filters?: FlowSearchFilters,
  stateCode?: string | number,
  useOpenDataCatalog?: boolean,
) {
  const filterCondition = withDatasetClassification(params, filters);
  const { field: sortBy, order: orderBy } = resolveTableSort(sort, 'modified_at');
  if (dataSource === 'tg' && useOpenDataCatalog) {
    return queryMappedOpenDataCatalog(
      {
        datasetKind: 'flow',
        filterCondition,
        mode: 'list',
        pageCurrent: params.current,
        pageSize: params.pageSize,
        sortBy: normalizeFlowSortBy(sortBy),
        sortDirection: normalizeFlowSortDirection(orderBy),
      },
      // eslint-disable-next-line no-use-before-define
      (rows) => mapFlowMentionRows(rows, lang),
    );
  }

  const session = await supabase.auth.getSession();
  if (dataSource === 'my' && !session.data.session) {
    return Promise.resolve({
      data: [],
      success: false,
    });
  }

  const teamId = await getFlowTeamFilter(dataSource, tid);
  if (dataSource === 'te' && !teamId) {
    return Promise.resolve({
      data: [],
      success: true,
    });
  }

  if (hasDatasetCatalogFilters(params)) {
    return queryMappedDatasetCatalog(
      {
        datasetKind: 'flow',
        dataSource,
        filterCondition,
        stateCode,
        teamId,
        pageCurrent: params.current,
        pageSize: params.pageSize,
        sortBy: normalizeFlowSortBy(sortBy),
        sortDirection: normalizeFlowSortDirection(orderBy),
      },
      // eslint-disable-next-line no-use-before-define
      (rows) => mapFlowMentionRows(rows, lang),
    );
  }

  const rpcResult = await supabase.rpc('get_latest_flow_versions', {
    page_size: params.pageSize ?? 10,
    page_current: params.current ?? 1,
    data_source: dataSource,
    this_user_id: session.data.session?.user?.id ?? '',
    team_id_filter: teamId,
    state_code_filter: typeof stateCode === 'number' ? stateCode : null,
    filter_condition: filterCondition,
    sort_by: normalizeFlowSortBy(sortBy),
    sort_direction: normalizeFlowSortDirection(orderBy),
  });

  const result = {
    ...rpcResult,
    count:
      normalizeFlowTotalCount(rpcResult.data?.[0]) ||
      rpcResult.count ||
      rpcResult.data?.length ||
      0,
    data: rpcResult.data?.map((i: FlowListRpcRow) => ({
      id: i.id,
      name: i.json?.flowDataSet?.flowInformation?.dataSetInformation?.name ?? (i as any).name,
      classificationInformation:
        i.json?.flowDataSet?.flowInformation?.dataSetInformation?.classificationInformation ??
        (i as any).classificationInformation,
      'common:synonyms':
        i.json?.flowDataSet?.flowInformation?.dataSetInformation?.['common:synonyms'] ??
        (i as any)['common:synonyms'],
      CASNumber:
        i.json?.flowDataSet?.flowInformation?.dataSetInformation?.CASNumber ?? (i as any).CASNumber,
      locationOfSupply:
        i.json?.flowDataSet?.flowInformation?.geography?.locationOfSupply ??
        (i as any).locationOfSupply,
      typeOfDataSet:
        i.json?.flowDataSet?.modellingAndValidation?.LCIMethod?.typeOfDataSet ??
        (i as any).typeOfDataSet,
      referenceToFlowPropertyDataSet:
        i.json?.flowDataSet?.flowProperties?.flowProperty?.referenceToFlowPropertyDataSet ??
        (i as any).referenceToFlowPropertyDataSet,
      version: i.version,
      modified_at: i.modified_at,
      team_id: i.team_id,
    })),
  };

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

    const locations = result.data.map((i: any) => i['locationOfSupply']);

    const [locationData, categorizationData] = await Promise.all([
      fetchLocationLookup(lang, locations),
      getCachedFlowCategorizationAll(lang),
    ]);

    const data = result.data.map((i: any) => {
      try {
        return {
          key: i.id + ':' + i.version,
          id: i.id,
          name: genFlowName(i?.name ?? {}, lang),
          flowType: i?.typeOfDataSet ?? '-',
          classification: getLocalizedFlowClassification(
            i?.classificationInformation,
            i?.typeOfDataSet,
            categorizationData,
          ),
          synonyms: getLangText(i?.['common:synonyms'], lang),
          CASNumber: i?.CASNumber ?? '-',
          refFlowPropertyId: i?.referenceToFlowPropertyDataSet?.['@refObjectId'] ?? '-',
          locationOfSupply: resolveLocationOfSupply(i['locationOfSupply'], locationData),
          version: i.version,
          modifiedAt: new Date(i?.modified_at),
          teamId: i?.team_id,
        };
      } catch (e) {
        console.error(e);
        return {
          id: i.id,
        };
      }
    });

    return Promise.resolve({
      data: data,
      page: params.current ?? 1,
      success: true,
      total: result.count,
    });
  }
  return Promise.resolve({
    data: [],
    success: false,
  });
}

export async function getFlowTablePgroongaSearch(
  params: DatasetTableParams,
  // sort: Record<string, SortOrder>,
  lang: string,
  dataSource: string,
  queryText: string,
  rawFilter: FlowSearchFilters,
  stateCode?: string | number,
  _orderBy?: FlowSearchOrderBy,
  tid: string | [] = [],
  useOpenDataCatalog?: boolean,
) {
  const filter = withDatasetClassification(params, rawFilter);
  if (dataSource === 'tg' && useOpenDataCatalog) {
    return queryMappedOpenDataCatalog(
      {
        datasetKind: 'flow',
        filterCondition: filter,
        mode: 'lexical',
        pageCurrent: params.current,
        pageSize: params.pageSize,
        queryText,
        queryTerms: [queryText],
      },
      // eslint-disable-next-line no-use-before-define
      (rows) => mapFlowMentionRows(rows, lang),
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

  const teamId = await getFlowTeamFilter(dataSource, tid);
  if (dataSource === 'te' && !teamId) {
    return Promise.resolve({
      data: [],
      success: true,
    });
  }

  const result: any = await supabase.rpc(
    'search_flows',
    typeof stateCode === 'number'
      ? {
          query_text: queryText,
          filter_condition: filter,
          page_size: params.pageSize ?? 10,
          page_current: params.current ?? 1,
          data_source: dataSource,
          this_user_id: session.data.session.user?.id,
          team_id_filter: teamId,
          state_code_filter: stateCode,
          query_terms: [queryText],
        }
      : {
          query_text: queryText,
          filter_condition: filter,
          page_size: params.pageSize ?? 10,
          page_current: params.current ?? 1,
          data_source: dataSource,
          this_user_id: session.data.session.user?.id,
          team_id_filter: teamId,
          state_code_filter: null,
          query_terms: [queryText],
        },
  );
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
    const totalCount = result.data[0].total_count;

    const [locationData, categorizationData] = await Promise.all([
      fetchLocationLookup(
        lang,
        result.data.map(
          (i: any) => i.json?.flowDataSet?.flowInformation?.geography?.locationOfSupply,
        ),
      ),
      getCachedFlowCategorizationAll(lang),
    ]);

    const data = result.data.map((i: any) => {
      try {
        const dataInfo = i.json?.flowDataSet?.flowInformation?.dataSetInformation;
        const typeOfDataSet = i.json?.flowDataSet?.modellingAndValidation?.LCIMethod?.typeOfDataSet;

        return {
          key: i.id + ':' + i.version,
          id: i.id,
          name: genFlowName(dataInfo?.name ?? {}, lang),
          synonyms: getLangText(dataInfo?.['common:synonyms'] ?? {}, lang),
          classification: getLocalizedFlowClassification(
            dataInfo?.classificationInformation,
            typeOfDataSet,
            categorizationData,
          ),
          flowType: typeOfDataSet ?? '-',
          CASNumber: dataInfo?.CASNumber ?? '-',
          locationOfSupply: resolveLocationOfSupply(
            i.json?.flowDataSet?.flowInformation?.geography?.locationOfSupply,
            locationData,
          ),
          version: i.version,
          modifiedAt: new Date(i?.modified_at),
          teamId: i?.team_id,
        };
      } catch (e) {
        console.error(e);
        return {
          id: i.id,
        };
      }
    });

    return Promise.resolve({
      data: data,
      page: params.current ?? 1,
      success: true,
      total: totalCount ?? 0,
    });
  }
  return Promise.resolve({
    data: [],
    success: false,
  });
}

async function mapFlowMentionRows(rows: FlowListRpcRow[], lang: string): Promise<FlowTable[]> {
  const [locationData, categorizationData] = await Promise.all([
    fetchLocationLookup(
      lang,
      rows.map((i: any) => i.json?.flowDataSet?.flowInformation?.geography?.locationOfSupply),
    ),
    getCachedFlowCategorizationAll(lang),
  ]);

  return rows.map((i: any) => {
    try {
      const typeOfDataSet = i.json?.flowDataSet?.modellingAndValidation?.LCIMethod?.typeOfDataSet;
      const dataInfo = i.json?.flowDataSet?.flowInformation?.dataSetInformation;
      const classification = getLocalizedFlowClassification(
        dataInfo?.classificationInformation,
        typeOfDataSet,
        categorizationData,
      );

      return {
        key: i.id + ':' + i.version,
        id: i.id,
        name: genFlowName(dataInfo?.name ?? {}, lang) ?? '-',
        flowType: typeOfDataSet ?? '-',
        classification,
        synonyms: getLangText(dataInfo?.['common:synonyms'], lang),
        CASNumber: dataInfo?.CASNumber ?? '-',
        refFlowPropertyId:
          i.json?.flowDataSet?.flowProperties?.flowProperty?.referenceToFlowPropertyDataSet?.[
            '@refObjectId'
          ] ?? '-',
        locationOfSupply: resolveLocationOfSupply(
          i.json?.flowDataSet?.flowInformation?.geography?.locationOfSupply,
          locationData,
        ),
        version: i.version ?? '',
        modifiedAt: new Date(i.modified_at ?? 0),
        teamId: i.team_id ?? '',
      };
    } catch (e) {
      console.error(e);
      return {
        id: i.id,
        version: i.version ?? '',
        modifiedAt: new Date(i.modified_at ?? 0),
        teamId: i.team_id ?? '',
        name: '-',
        synonyms: '',
        classification: '',
        flowType: '-',
        CASNumber: '-',
        locationOfSupply: '-',
        refFlowPropertyId: '-',
      };
    }
  });
}

export async function getFlowTableUuidMentionSearch(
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
        datasetKind: 'flow',
        filterCondition,
        mode: 'uuid',
        pageCurrent: params.current,
        pageSize: params.pageSize,
        queryText: uuid,
      },
      (rows) => mapFlowMentionRows(rows, lang),
    );
  }
  const result = await searchDatasetJsonUuidMentionPage({
    dataSource,
    filterCondition,
    pageCurrent: params.current,
    pageSize: params.pageSize,
    sourceEntityKinds: ['flow'],
    stateCode,
    teamId: normalizeDatasetUuidMentionTeamId(tid),
    uuid,
  });
  if (!result.success) {
    return { ...result, data: [] };
  }

  return {
    ...result,
    data: await mapFlowMentionRows(mapDatasetUuidMentionRowsToListRows(result.data), lang),
  };
}

export async function flow_hybrid_search(
  params: DatasetTableParams,
  // sort: Record<string, SortOrder>,
  lang: string,
  dataSource: string,
  query: string,
  filter: FlowSearchFilters,
  stateCode?: string | number,
  tid: string | [] = [],
  useOpenDataCatalog?: boolean,
): Promise<{ data: FlowTable[]; success: boolean; total?: number; page?: number }> {
  const teamId = await getFlowTeamFilter(dataSource, tid);
  if (dataSource === 'te' && !teamId) {
    return {
      data: [],
      success: true,
      page: params.current ?? 1,
      total: 0,
    };
  }
  const filterCondition: FlowSearchFilters = withDatasetClassification(params, filter);
  if (!filterCondition.flowType?.trim()) {
    delete filterCondition.flowType;
  }
  if (filterCondition.classification?.length === 0) {
    delete filterCondition.classification;
  }
  let result: any = {};
  const bodyParams: Record<string, any> = addOpenDataCatalogScope(
    {
      query,
      version_scope: 'matched',
      match_count: 200,
      filter_condition: filterCondition,
      data_source: dataSource,
      page_size: params.pageSize ?? 10,
      page_current: params.current ?? 1,
    },
    useOpenDataCatalog,
  );
  if (typeof stateCode === 'number') {
    bodyParams.state_code = stateCode;
  }
  if (teamId) {
    bodyParams.team_id = teamId;
  }
  const session = await supabase.auth.getSession();
  if (session.data.session) {
    result = await supabase.functions.invoke('flow_hybrid_search', {
      headers: {
        Authorization: `Bearer ${session.data.session?.access_token ?? ''}`,
      },
      body: bodyParams,
      region: FunctionRegion.UsEast1,
    });
  }
  if (result.error) {
    console.log('error', result.error);
  }
  const resultData = result.error ? null : readMatchedHybridRows(result.data);
  if (resultData) {
    const totalCount = normalizeFlowResultTotalCount(resultData, result.data);

    if (resultData.length === 0) {
      return Promise.resolve({
        data: [],
        success: true,
        total: totalCount,
        page: params.current ?? 1,
      });
    }

    const [locationData, categorizationData] = await Promise.all([
      fetchLocationLookup(
        lang,
        resultData.map(
          (i: any) => i.json?.flowDataSet?.flowInformation?.geography?.locationOfSupply,
        ),
      ),
      getCachedFlowCategorizationAll(lang),
    ]);

    const data = resultData.map((i: any): FlowTable => {
      try {
        const dataInfo = i.json?.flowDataSet?.flowInformation?.dataSetInformation;
        const typeOfDataSet = i.json?.flowDataSet?.modellingAndValidation?.LCIMethod?.typeOfDataSet;

        return {
          key: i.id + ':' + i.version,
          id: i.id,
          name: genFlowName(dataInfo?.name ?? {}, lang) ?? '-',
          synonyms: getLangText(dataInfo?.['common:synonyms'] ?? {}, lang),
          classification: getLocalizedFlowClassification(
            dataInfo?.classificationInformation,
            typeOfDataSet,
            categorizationData,
          ),
          flowType: typeOfDataSet ?? '-',
          CASNumber: dataInfo?.CASNumber ?? '-',
          refFlowPropertyId:
            i.json?.flowDataSet?.flowProperties?.flowProperty?.referenceToFlowPropertyDataSet?.[
              '@refObjectId'
            ] ?? '-',
          locationOfSupply: resolveLocationOfSupply(
            i.json?.flowDataSet?.flowInformation?.geography?.locationOfSupply,
            locationData,
          ),
          version: i.version,
          modifiedAt: new Date(i?.modified_at),
          teamId: i?.team_id,
        };
      } catch (e) {
        console.error(e);
        return {
          id: i.id,
          version: i.version,
          key: i.id + ':' + i.version,
          modifiedAt: new Date(i.modified_at),
          teamId: i.team_id,
          name: '-',
          synonyms: '-',
          classification: '-',
          flowType: '-',
          CASNumber: '-',
          locationOfSupply: '-',
          refFlowPropertyId: '-',
        };
      }
    });
    return Promise.resolve({
      data: data,
      page: params.current ?? 1,
      success: true,
      total: totalCount,
    });
  }
  return Promise.resolve({
    data: [],
    success: false,
  });
}

export async function getFlowDetail(id: string, version: string) {
  return getDataDetail(id, version, 'flows');
}

export async function getFlowProperties(params: { id: string; version: string }[]) {
  let result: any = [];
  const selectStr = `
        id,
        version,
        json->flowDataSet->flowInformation->dataSetInformation->name,
        json->flowDataSet->modellingAndValidation->LCIMethod->>typeOfDataSet,
        json->flowDataSet->flowInformation->quantitativeReference->referenceToReferenceFlowProperty,
        json->flowDataSet->flowProperties->flowProperty
    `;

  let _ids = params.map((item) => item.id);
  let ids = _ids.filter((id) => id && id.length === 36);

  if (ids.length > 0) {
    const { data, error } = await publicEntity('flows')
      .select(selectStr)
      .in('id', ids)
      .order('version', { ascending: false });

    if (error) return Promise.resolve({ data: [], success: false, error });

    if (data && data.length > 0) {
      result = params.map((item: any) => {
        let property: any = data.find((i: any) => i.id === item.id && i.version === item.version);
        if (!property) {
          property = data.find((i: any) => i.id === item.id);
        }

        const dataList = jsonToList(property?.flowProperty);
        const reference = property?.referenceToReferenceFlowProperty;
        const refData = dataList.find(
          (item) =>
            String(reference ?? '').trim() !== '' && item?.['@dataSetInternalID'] === reference,
        );

        return {
          id: property?.id,
          version: property?.version,
          name: property?.name ?? '-',
          typeOfDataSet: property?.typeOfDataSet ?? '-',
          refFlowPropertytId: refData?.referenceToFlowPropertyDataSet?.['@refObjectId'] ?? '-',
          refFlowPropertyVersion: refData?.referenceToFlowPropertyDataSet?.['@version'],
          refFlowPropertyShortDescription:
            refData?.referenceToFlowPropertyDataSet?.['shortDescription'] ?? {},
        };
      });
      return Promise.resolve({
        data: result,
        success: true,
      });
    }
  }
  return Promise.resolve({
    data: [],
    success: false,
  });
}

export async function getReferenceProperty(id: string, version: string) {
  let result: any = {};
  const selectStr = `
        id,
        version,
        json->flowDataSet->flowInformation->dataSetInformation->name,
        json->flowDataSet->flowInformation->quantitativeReference->referenceToReferenceFlowProperty,
        json->flowDataSet->flowProperties->flowProperty
    `;
  if (id && id.length === 36) {
    if (version && version.length === 9) {
      result = await publicEntity('flows').select(selectStr).eq('id', id).eq('version', version);
      if (result.data === null || result.data.length === 0) {
        result = await publicEntity('flows')
          .select(selectStr)
          .eq('id', id)
          .order('version', { ascending: false })
          .range(0, 0);
      }
    } else {
      result = await publicEntity('flows')
        .select(selectStr)
        .eq('id', id)
        .order('version', { ascending: false })
        .range(0, 0);
    }
    if (result?.data && result.data.length > 0) {
      const data = result.data[0];
      const dataList = jsonToList(data?.flowProperty);
      const refData = dataList.find(
        (item) => item?.['@dataSetInternalID'] === data?.referenceToReferenceFlowProperty,
      );
      return Promise.resolve({
        data: {
          id: data.id,
          version: data.version,
          name: data?.name ?? '-',
          refFlowPropertytId: refData?.referenceToFlowPropertyDataSet?.['@refObjectId'] ?? '-',
          refFlowPropertyShortDescription:
            refData?.referenceToFlowPropertyDataSet?.['shortDescription'] ?? {},
        },
        success: true,
      });
    }
    return Promise.resolve({
      data: null,
      success: false,
    });
  }
}
export async function getFlowStateCodeByIdsAndVersions(
  params: { id: string; version: string }[],
  lang: string,
): Promise<{
  error: unknown;
  data: Array<{
    id: string;
    version?: string;
    stateCode?: number;
    classification?: string;
    locationOfSupply?: string;
  }>;
}> {
  if (!params || params.length === 0) {
    return { error: null, data: [] };
  }
  const filter = params.map((p) => `and(id.eq.${p.id},version.eq.${p.version})`).join(',');
  const result = await publicEntity('flows')
    .select(
      `
      state_code,
      id,
      version,
      json->flowDataSet->flowInformation->dataSetInformation->name,
      json->flowDataSet->flowInformation->dataSetInformation->classificationInformation,
      json->flowDataSet->flowInformation->dataSetInformation->"common:synonyms",
      json->flowDataSet->flowInformation->dataSetInformation->>CASNumber,
      json->flowDataSet->flowInformation->geography->>locationOfSupply,
      json->flowDataSet->modellingAndValidation->LCIMethod->>typeOfDataSet,
      json->flowDataSet->flowProperties->flowProperty->referenceToFlowPropertyDataSet,
      modified_at,
      team_id
      `,
    )
    .or(filter);

  if (!result || !result.data || !result.data.length) {
    return { error: result.error, data: [] };
  }
  const locations = result.data.map((i: any) => i['locationOfSupply']);

  const [locationData, categorizationData] = await Promise.all([
    fetchLocationLookup(lang, locations),
    getCachedFlowCategorizationAll(lang),
  ]);

  const data = result.data.map((i: any) => {
    try {
      return {
        key: i.id + ':' + i.version,
        id: i.id,
        version: i.version,
        stateCode: i.state_code,
        classification: getLocalizedFlowClassification(
          i?.classificationInformation,
          i?.typeOfDataSet,
          categorizationData,
        ),
        locationOfSupply: resolveLocationOfSupply(i?.locationOfSupply, locationData),
      };
    } catch (e) {
      console.error(e);
      return {
        id: i.id,
      };
    }
  });
  return { error: null, data };
}
