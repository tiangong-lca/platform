import {
  getLifeCycleModelDetail,
  getLifeCycleModelTableAll,
  lifeCycleModel_hybrid_search,
} from '@/services/lifeCycleModels/api';
import {
  contact_hybrid_search,
  getContactDetail,
  getContactTableAll,
} from '@/services/contacts/api';
import {
  flowproperty_hybrid_search,
  getFlowpropertyDetail,
  getFlowpropertyTableAll,
} from '@/services/flowproperties/api';
import { flow_hybrid_search, getFlowDetail, getFlowTableAll } from '@/services/flows/api';
import { getLangText, jsonToList } from '@/services/general/util';
import {
  getProcessDetail,
  getProcessTableAll,
  getProcessTablePgroongaSearch,
} from '@/services/processes/api';
import { getSourceDetail, getSourceTableAll, source_hybrid_search } from '@/services/sources/api';
import {
  getUnitGroupDetail,
  getUnitGroupTableAll,
  unitgroup_hybrid_search,
} from '@/services/unitgroups/api';
import type { DatasetEntityType, QuickEntityOption } from './types';

type EntityRecord = Record<string, any>;
export type EntityDetailResult = { data: EntityRecord | null; success: boolean };
export type EntityReference = {
  roleKey: string;
  type: DatasetEntityType;
  id: string;
  version: string;
  label: string;
};

const detailFetchers: Record<DatasetEntityType, (id: string, version: string) => Promise<unknown>> =
  {
    lifecyclemodel: getLifeCycleModelDetail,
    process: getProcessDetail,
    flow: getFlowDetail,
    flowproperty: getFlowpropertyDetail,
    unitgroup: getUnitGroupDetail,
    contact: getContactDetail,
    source: getSourceDetail,
  };
const datasetPaths: Record<DatasetEntityType, [string, string]> = {
  lifecyclemodel: ['lifeCycleModelDataSet', 'lifeCycleModelInformation'],
  process: ['processDataSet', 'processInformation'],
  flow: ['flowDataSet', 'flowInformation'],
  flowproperty: ['flowPropertyDataSet', 'flowPropertiesInformation'],
  unitgroup: ['unitGroupDataSet', 'unitGroupInformation'],
  contact: ['contactDataSet', 'contactInformation'],
  source: ['sourceDataSet', 'sourceInformation'],
};
const cache = new Map<string, { result: EntityDetailResult; expiresAt: number }>();
const inFlight = new Map<string, Promise<EntityDetailResult>>();
// Keep recently read details separately so labels can be re-localized after a language change.
const recent = new Map<string, EntityRecord>();
const listeners = new Set<() => void>();
const TTL_MS = 60_000;
let cacheRevision = 0;

export function makeEntityKey(type: DatasetEntityType, id: string, version: string) {
  return `${type}:${id}:${version}`;
}

export function parseEntityKey(key: string) {
  const parts = key.split(':');
  if (
    parts.length !== 3 ||
    !Object.prototype.hasOwnProperty.call(detailFetchers, parts[0]) ||
    !parts[1] ||
    !parts[2]
  ) {
    return null;
  }
  return { type: parts[0] as DatasetEntityType, id: parts[1], version: parts[2] };
}

function record(value: unknown): EntityRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function text(value: unknown): string {
  return typeof value === 'string' && value.trim() && value !== '-' ? value : '';
}

function localized(value: unknown, lang: string): string {
  return text(value) || text(getLangText(value, lang));
}

function detailRow(detail: unknown): EntityRecord {
  const envelope = record(detail);
  if (envelope.success === false || envelope.error) return {};
  return 'data' in envelope ? record(envelope.data) : envelope;
}

function readJson(value: unknown): EntityRecord {
  try {
    return record(typeof value === 'string' ? JSON.parse(value) : value);
  } catch {
    return {};
  }
}

function normalizeDetail(value: unknown): EntityDetailResult {
  const envelope = record(value);
  const row = detailRow(value);
  const json = readJson(row.json);
  if (envelope.success === false || envelope.error || !Object.keys(json).length) {
    return { data: null, success: false };
  }
  return { data: { ...row, json }, success: true };
}

/** Preserves the service envelope; failed or unreadable details are never cached. */
export function fetchEntityDetailCached(
  type: DatasetEntityType,
  id: string,
  version: string,
  options?: { force?: boolean },
): Promise<EntityDetailResult> {
  const key = makeEntityKey(type, id, version);
  const cached = cache.get(key);
  if (!options?.force && cached && cached.expiresAt > Date.now()) {
    if (cached.result.data) {
      recent.delete(key);
      recent.set(key, cached.result.data);
    }
    return Promise.resolve(cached.result);
  }
  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = Promise.resolve()
    .then(() => detailFetchers[type](id, version))
    .then(normalizeDetail)
    .catch((): EntityDetailResult => ({ data: null, success: false }))
    .then((result) => {
      // An invalidation detaches old requests; they must never repopulate the cache.
      if (inFlight.get(key) === request) {
        inFlight.delete(key);
        if (result.success && result.data) {
          cache.set(key, { result, expiresAt: Date.now() + TTL_MS });
          recent.delete(key);
          recent.set(key, result.data);
          if (recent.size > 50) recent.delete(recent.keys().next().value!);
        }
      }
      return result;
    });
  inFlight.set(key, request);
  return request;
}

export function subscribeEntityCache(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getEntityCacheRevision() {
  return cacheRevision;
}

export function invalidateEntityCache(type?: DatasetEntityType, id?: string, version?: string) {
  for (const entries of [cache, inFlight, recent]) {
    for (const key of entries.keys()) {
      const entity = parseEntityKey(key);
      if (
        entity &&
        (type === undefined || entity.type === type) &&
        (id === undefined || entity.id === id) &&
        (version === undefined || entity.version === version)
      ) {
        entries.delete(key);
      }
    }
  }
  cacheRevision += 1;
  listeners.forEach((listener) => listener());
}

const referenceTypes: Record<string, DatasetEntityType> = {
  lifecyclemodeldataset: 'lifecyclemodel',
  processdataset: 'process',
  flowdataset: 'flow',
  flowpropertydataset: 'flowproperty',
  unitgroupdataset: 'unitgroup',
  contactdataset: 'contact',
  sourcedataset: 'source',
};
const referenceRoles: Record<string, DatasetEntityType> = {
  referenceToFlowDataSet: 'flow',
  referenceToFlowPropertyDataSet: 'flowproperty',
  referenceToReferenceUnitGroup: 'unitgroup',
  referenceToProcess: 'process',
  referenceToDataSource: 'source',
};

function extractReferences(dataset: EntityRecord, lang: string): EntityReference[] {
  const references = new Map<string, EntityReference>();
  const visited = new WeakSet<object>();
  const visit = (value: unknown, roleKey: string) => {
    if (!value || typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, roleKey));
      return;
    }
    const ref = record(value);
    const typeName = text(ref['@type'])
      .toLowerCase()
      .replace(/[^a-z]/g, '');
    const type = typeName ? referenceTypes[typeName] : referenceRoles[roleKey];
    const id = text(ref['@refObjectId']);
    const version = text(ref['@version']);
    if (type && id && version) {
      references.set(`${roleKey}:${makeEntityKey(type, id, version)}`, {
        roleKey,
        type,
        id,
        version,
        label: localized(ref['common:shortDescription'], lang) || id,
      });
      return;
    }
    Object.entries(ref).forEach(([key, child]) => visit(child, key));
  };
  visit(dataset, '');
  return [...references.values()];
}

export function extractEntitySummary(type: DatasetEntityType, detail: unknown, lang: string) {
  const row = detailRow(detail);
  const json = readJson(row.json ?? row);
  const [root, informationKey] = datasetPaths[type];
  const dataset = record(json[root]);
  const information = record(dataset[informationKey]);
  const data = record(information.dataSetInformation);
  const structuredName = record(data.name);
  const nameParts = [
    structuredName.baseName,
    structuredName.treatmentStandardsRoutes,
    structuredName.mixAndLocationTypes,
    type === 'process' || type === 'lifecyclemodel'
      ? structuredName.functionalUnitFlowProperties
      : structuredName.flowProperties,
  ]
    .map((part) => localized(part, lang))
    .filter(Boolean);
  const name =
    nameParts.join('; ') ||
    localized(data['common:name'], lang) ||
    localized(data['common:shortName'], lang) ||
    localized(data.name, lang) ||
    text(row.id) ||
    '-';
  const classification = jsonToList(data.classificationInformation?.['common:classification'])
    .flatMap((item) => jsonToList(item?.['common:class']))
    .map((item) => localized(item, lang))
    .filter(Boolean)
    .join(' / ');
  const referenceUnit = jsonToList(dataset.units?.unit).find(
    (unit) =>
      String(unit?.['@dataSetInternalID']) ===
      String(information.quantitativeReference?.referenceToReferenceUnit),
  );
  const refUnit = localized(referenceUnit?.name, lang);
  const typeOfDataSet = text(
    dataset.modellingAndValidation?.LCIMethodAndAllocation?.typeOfDataSet ??
      dataset.modellingAndValidation?.LCIMethod?.typeOfDataSet,
  );
  const version =
    text(row.version) ||
    text(dataset.administrativeInformation?.publicationAndOwnership?.['common:dataSetVersion']);
  const metadata = [
    classification,
    refUnit,
    typeOfDataSet,
    type === 'contact' ? text(data.email) : '',
    type === 'source' ? text(data.sourceCitation) : '',
    type === 'flowproperty'
      ? localized(
          information.quantitativeReference?.referenceToReferenceUnitGroup?.[
            'common:shortDescription'
          ],
          lang,
        )
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    id: text(row.id),
    name,
    version,
    userId: text(row.userId ?? row.user_id) || undefined,
    stateCode:
      typeof (row.stateCode ?? row.state_code) === 'number'
        ? ((row.stateCode ?? row.state_code) as number)
        : undefined,
    ruleVerification:
      typeof (row.ruleVerification ?? row.rule_verification) === 'boolean'
        ? ((row.ruleVerification ?? row.rule_verification) as boolean)
        : undefined,
    classification,
    refUnit: refUnit || undefined,
    typeOfDataSet: typeOfDataSet || undefined,
    metadata,
    references: extractReferences(dataset, lang),
  };
}

function quickOption(
  type: DatasetEntityType,
  value: unknown,
  lang: string,
): QuickEntityOption | null {
  const row = record(value);
  const id = text(row.id);
  const version = text(row.version);
  if (!id || !version) return null;
  const summary = extractEntitySummary(type, row, lang);
  return {
    id,
    version,
    name: localized(row.name, lang) || localized(row.shortName, lang) || summary.name,
    classification: text(row.classification) || summary.classification || undefined,
    userId: summary.userId,
    stateCode: summary.stateCode,
    ruleVerification: summary.ruleVerification,
    refUnit: text(row.refUnit ?? row.refUnitName) || summary.refUnit,
    typeOfDataSet: text(row.typeOfDataSet ?? row.flowType) || summary.typeOfDataSet,
  };
}

async function queryEntities(
  type: DatasetEntityType,
  keyword: string,
  lang: string,
  source: string,
) {
  const params = { current: 1, pageSize: 20 };
  if (keyword) {
    const searchers = {
      lifecyclemodel: lifeCycleModel_hybrid_search,
      process: getProcessTablePgroongaSearch,
      flow: flow_hybrid_search,
      flowproperty: flowproperty_hybrid_search,
      unitgroup: unitgroup_hybrid_search,
      contact: contact_hybrid_search,
      source: source_hybrid_search,
    };
    return searchers[type](params, lang, source, keyword, {});
  }
  if (type === 'lifecyclemodel') {
    return getLifeCycleModelTableAll(params, { modified_at: 'descend' }, lang, source, '');
  }
  const listers = {
    process: getProcessTableAll,
    flow: getFlowTableAll,
    flowproperty: getFlowpropertyTableAll,
    unitgroup: getUnitGroupTableAll,
    contact: getContactTableAll,
    source: getSourceTableAll,
  };
  return listers[type](params, { modified_at: 'descend' }, lang, source, []);
}

export async function searchEntitiesQuick(
  type: DatasetEntityType,
  keyword: string,
  lang: string,
  dataSource = 'my',
): Promise<{ data: QuickEntityOption[]; success: boolean }> {
  let success = false;
  for (const source of dataSource === 'my' ? ['my', 'tg'] : [dataSource]) {
    try {
      const response = await queryEntities(type, keyword.trim(), lang, source);
      if (response?.success !== true || !Array.isArray(response.data)) continue;
      success = true;
      const data: QuickEntityOption[] = response.data
        .map((row: unknown) => quickOption(type, row, lang))
        .filter((row: QuickEntityOption | null): row is QuickEntityOption => row !== null);
      const unique = new Map(data.map((row) => [makeEntityKey(type, row.id, row.version), row]));
      if (unique.size) return { data: [...unique.values()], success: true };
    } catch {
      // The fallback source may still be available when one request fails.
    }
  }
  return { data: [], success };
}

export function listRecentEntities(type: DatasetEntityType, lang: string): QuickEntityOption[] {
  return [...recent.entries()]
    .reverse()
    .filter(([key]) => parseEntityKey(key)?.type === type)
    .map(([key, row]) => quickOption(type, { ...row, ...parseEntityKey(key) }, lang))
    .filter((row: QuickEntityOption | null): row is QuickEntityOption => row !== null);
}
