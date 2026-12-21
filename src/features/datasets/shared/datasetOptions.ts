import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import type { TaxonomyNode, TaxonomySelection } from '@/components/shared/TaxonomyCascader';
import { getNewVersionShortDescription } from '@/pages/Utils/updateReference';
import {
  getCachedClassificationData,
  getCachedFlowCategorizationAll,
} from '@/services/classifications/cache';
import { getDataDetail } from '@/services/general/api';
import type { Classification, LangTextValue } from '@/services/general/data';
import type { RuntimeIntlShapeLike } from '@/services/general/runtimeLocale';
import { getLangList } from '@/services/general/util';
import { getILCDLocationAll } from '@/services/locations/api';
import { getSourceDetail } from '@/services/sources/api';
import { genSourceFromData } from '@/services/sources/util';

export interface LocalizedOption {
  value: string;
  id: string;
  defaultMessage: string;
}

export function formatLocalizedOption(
  options: readonly LocalizedOption[],
  value: unknown,
  intl: RuntimeIntlShapeLike,
): string {
  // Unset imported process fields can be empty objects.
  if (typeof value !== 'string' || !value) return '-';
  const match = options.find((opt) => opt.value === value);
  return match ? intl.formatMessage({ id: match.id, defaultMessage: match.defaultMessage }) : value;
}

export const WORKFLOW_STATUS_OPTIONS = [
  {
    value: 'all',
    id: 'pages.table.filter.all.workflowStatus',
    defaultMessage: 'All workflow statuses',
  },
  {
    value: '0',
    id: 'pages.table.filter.workflowStatus.workingDraft',
    defaultMessage: 'Working draft',
  },
  {
    value: '20',
    id: 'pages.table.filter.workflowStatus.finalDraftForExternalReview',
    defaultMessage: 'Final draft for external review',
  },
  {
    value: '100',
    id: 'pages.table.filter.workflowStatus.dataSetFinalised',
    defaultMessage: 'Data set finalised; entirely published',
  },
] as const;

export const PUBLICATION_TYPE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Undefined',
    id: 'pages.source.view.sourceInformation.publicationType.undefined',
    defaultMessage: 'Undefined',
  },
  {
    value: 'Article in periodical',
    id: 'pages.source.view.sourceInformation.publicationType.articleInPeriodical',
    defaultMessage: 'Article in periodical',
  },
  {
    value: 'Chapter in anthology',
    id: 'pages.source.view.sourceInformation.publicationType.chapterInAnthology',
    defaultMessage: 'Chapter in anthology',
  },
  {
    value: 'Monograph',
    id: 'pages.source.view.sourceInformation.publicationType.monograph',
    defaultMessage: 'Monograph',
  },
  {
    value: 'Direct measurement',
    id: 'pages.source.view.sourceInformation.publicationType.directMeasurement',
    defaultMessage: 'Direct measurement',
  },
  {
    value: 'Oral communication',
    id: 'pages.source.view.sourceInformation.publicationType.oralCommunication',
    defaultMessage: 'Oral communication',
  },
  {
    value: 'Personal written communication',
    id: 'pages.source.view.sourceInformation.publicationType.personalWrittenCommunication',
    defaultMessage: 'Personal written communication',
  },
  {
    value: 'Questionnaire',
    id: 'pages.source.view.sourceInformation.publicationType.questionnaire',
    defaultMessage: 'Questionnaire',
  },
  {
    value: 'Software or database',
    id: 'pages.source.view.sourceInformation.publicationType.softwareOrDatabase',
    defaultMessage: 'Software or database',
  },
  {
    value: 'Other unpublished and grey literature',
    id: 'pages.source.view.sourceInformation.publicationType.otherUnpublishedAndGreyLiterature',
    defaultMessage: 'Other unpublished and grey literature',
  },
];

export const FLOW_TYPE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Elementary flow',
    id: 'pages.flow.view.modellingAndValidation.typeOfDataSet.elementaryFlow',
    defaultMessage: 'Elementary flow',
  },
  {
    value: 'Product flow',
    id: 'pages.flow.view.modellingAndValidation.typeOfDataSet.productFlow',
    defaultMessage: 'Product flow',
  },
  {
    value: 'Waste flow',
    id: 'pages.flow.view.modellingAndValidation.typeOfDataSet.wasteFlow',
    defaultMessage: 'Waste flow',
  },
  {
    value: 'Other flow',
    id: 'pages.flow.view.modellingAndValidation.typeOfDataSet.otherFlow',
    defaultMessage: 'Other flow',
  },
];

export const MY_FLOW_TYPE_OPTIONS: readonly LocalizedOption[] = [
  FLOW_TYPE_OPTIONS[1],
  FLOW_TYPE_OPTIONS[2],
];

export const COMPLIANCE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Fully compliant',
    id: 'pages.flow.view.modellingAndValidation.approvalOfOverallCompliance.fullyCompliant',
    defaultMessage: 'Fully compliant',
  },
  {
    value: 'Not compliant',
    id: 'pages.flow.view.modellingAndValidation.approvalOfOverallCompliance.notCompliant',
    defaultMessage: 'Not compliant',
  },
  {
    value: 'Not defined',
    id: 'pages.flow.view.modellingAndValidation.approvalOfOverallCompliance.notDefined',
    defaultMessage: 'Not defined',
  },
];

export const DATA_DERIVATION_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Measured',
    id: 'pages.flow.view.flowProperties.dataDerivationType.measured',
    defaultMessage: 'Measured',
  },
  {
    value: 'Calculated',
    id: 'pages.flow.view.flowProperties.dataDerivationType.calculated',
    defaultMessage: 'Calculated',
  },
  {
    value: 'Estimated',
    id: 'pages.flow.view.flowProperties.dataDerivationType.estimated',
    defaultMessage: 'Estimated',
  },
  {
    value: 'Unknown derivation',
    id: 'pages.flow.view.flowProperties.dataDerivationType.unknown',
    defaultMessage: 'Unknown derivation',
  },
];

export const UNCERTAINTY_DISTRIBUTION_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'undefined',
    id: 'pages.flow.view.flowProperties.uncertaintyDistributionType.undefined',
    defaultMessage: 'undefined',
  },
  {
    value: 'log-normal',
    id: 'pages.flow.view.flowProperties.uncertaintyDistributionType.logNormal',
    defaultMessage: 'log-normal',
  },
  {
    value: 'normal',
    id: 'pages.flow.view.flowProperties.uncertaintyDistributionType.normal',
    defaultMessage: 'normal',
  },
  {
    value: 'triangular',
    id: 'pages.flow.view.flowProperties.uncertaintyDistributionType.triangular',
    defaultMessage: 'triangular',
  },
  {
    value: 'uniform',
    id: 'pages.flow.view.flowProperties.uncertaintyDistributionType.uniform',
    defaultMessage: 'uniform',
  },
];

export const DEFAULT_SOURCE_UUIDS = {
  ilcdFormat: 'a97a0155-0234-4b87-b4ce-a45da52f2a40',
  complianceNonProcess: '9ba3ac1e-6797-4cc0-afd5-1b8f7bf28c6a',
  complianceEntryLevel: 'd92a1a12-2545-49e2-a585-55c259997756',
} as const;

export type DefaultSourceKey = keyof typeof DEFAULT_SOURCE_UUIDS;

export const ALL_VERSIONS_COLUMNS_SQL = {
  contacts: `
    id,
    json->contactDataSet->contactInformation->dataSetInformation->"common:shortName",
    json->contactDataSet->contactInformation->dataSetInformation->"common:name",
    json->contactDataSet->contactInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
    json->contactDataSet->contactInformation->dataSetInformation->>email,
    version,
    modified_at,
    team_id,
    state_code
  `,
  sources: `
    id,
    json->sourceDataSet->sourceInformation->dataSetInformation->"common:shortName",
    json->sourceDataSet->sourceInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
    json->sourceDataSet->sourceInformation->dataSetInformation->>sourceCitation,
    json->sourceDataSet->sourceInformation->dataSetInformation->>publicationType,
    version,
    modified_at,
    team_id,
    state_code
  `,
  unitgroups: `
    id,
    json->unitGroupDataSet->unitGroupInformation->dataSetInformation->"common:name",
    json->unitGroupDataSet->unitGroupInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
    json->unitGroupDataSet->unitGroupInformation->quantitativeReference->>referenceToReferenceUnit,
    json->unitGroupDataSet->units->unit,
    version,
    modified_at,
    team_id,
    state_code
  `,
  flowproperties: `
    id,
    json->flowPropertyDataSet->flowPropertiesInformation->dataSetInformation->"common:name",
    json->flowPropertyDataSet->flowPropertiesInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
    json->flowPropertyDataSet->flowPropertiesInformation->dataSetInformation->"common:generalComment",
    json->flowPropertyDataSet->flowPropertiesInformation->quantitativeReference->referenceToReferenceUnitGroup->>"@refObjectId",
    json->flowPropertyDataSet->flowPropertiesInformation->quantitativeReference->referenceToReferenceUnitGroup->"common:shortDescription",
    version,
    modified_at,
    team_id,
    state_code
  `,
  flows: `
    id,
    json->flowDataSet->flowInformation->dataSetInformation->name,
    json->flowDataSet->flowInformation->dataSetInformation->classificationInformation,
    json->flowDataSet->flowInformation->dataSetInformation->"common:synonyms",
    json->flowDataSet->flowInformation->dataSetInformation->>CASNumber,
    json->flowDataSet->flowInformation->geography->>locationOfSupply,
    json->flowDataSet->modellingAndValidation->LCIMethod->>typeOfDataSet,
    json->flowDataSet->flowProperties->flowProperty->referenceToFlowPropertyDataSet,
    version,
    modified_at,
    state_code,
    team_id
  `,
} as const;

export type ReferenceDatasetKind =
  'contacts' | 'sources' | 'unitgroups' | 'flowproperties' | 'flows' | 'processes';

const REF_TYPE_BY_TABLE: Record<ReferenceDatasetKind, string> = {
  contacts: 'contact data set',
  sources: 'source data set',
  unitgroups: 'unit group data set',
  flowproperties: 'flow property data set',
  flows: 'flow data set',
  processes: 'process data set',
};

export function buildReferenceValue(
  table: ReferenceDatasetKind,
  id: string,
  version: string,
  shortDescription?: LangTextValue | unknown,
): TidasReferenceValue {
  return {
    '@refObjectId': id,
    '@type': REF_TYPE_BY_TABLE[table],
    '@uri': `../${table}/${id}.xml`,
    '@version': version,
    'common:shortDescription': getLangList(shortDescription),
  };
}

export async function resolveDefaultSourceReference(
  key: DefaultSourceKey,
): Promise<TidasReferenceValue | null> {
  const sourceId = DEFAULT_SOURCE_UUIDS[key];
  const result = await getSourceDetail(sourceId, '');
  if (!result?.success || !result.data) {
    return null;
  }
  const parsed = genSourceFromData(result.data.json?.sourceDataSet ?? {});
  return buildReferenceValue(
    'sources',
    sourceId,
    result.data.version ?? '',
    parsed.sourceInformation?.dataSetInformation?.['common:shortName'] ?? [],
  );
}

export async function refreshReferenceToLatest(
  table: ReferenceDatasetKind,
  current: TidasReferenceValue | null | undefined,
): Promise<TidasReferenceValue | null> {
  const refId = current?.['@refObjectId'];
  if (!refId) return null;
  const result = await getDataDetail(refId, '', table);
  if (!result?.success || !result.data) return null;
  const refType = REF_TYPE_BY_TABLE[table];
  const shortDesc = getNewVersionShortDescription(result.data.json, refType);
  return buildReferenceValue(
    table,
    refId,
    result.data.version ?? current['@version'] ?? '',
    shortDesc,
  );
}

export function classificationTreeToTaxonomyNodes(
  nodes: Classification[] | undefined,
): TaxonomyNode[] {
  if (!Array.isArray(nodes)) return [];
  return nodes.map((node) => ({
    id: node.id,
    value: node.value,
    label: node.label,
    children: node.children?.length ? classificationTreeToTaxonomyNodes(node.children) : undefined,
  }));
}

export function findTaxonomyLabelsForValues(
  options: TaxonomyNode[],
  values: string[],
  ids?: string[],
): string[] {
  const labels: string[] = [];
  let level = options;
  for (let idx = 0; idx < values.length; idx += 1) {
    const val = values[idx];
    const targetId = ids?.[idx];
    const match =
      (targetId && level.find((node) => node.id === targetId)) ||
      level.find((node) => node.value === val);
    if (!match) {
      // Preserve every remaining ancestor and leaf of a custom or unmapped path.
      labels.push(...values.slice(idx));
      break;
    }
    labels.push(match.label || match.value || val);
    level = match.children ?? [];
  }
  return labels;
}

export function formClassToTaxonomySelection(
  raw: { id?: string[]; value?: string[] } | undefined | null,
  options: TaxonomyNode[],
): TaxonomySelection {
  const values = Array.isArray(raw?.value) ? raw.value.filter(Boolean) : [];
  const ids = Array.isArray(raw?.id) ? raw.id : [];
  if (values.length === 0) {
    return { ids: [], values: [], labels: [] };
  }
  return {
    ids: ids.length === values.length && ids.every(Boolean) ? ids : values,
    values,
    labels: findTaxonomyLabelsForValues(options, values, ids),
  };
}

export function formatClassificationValues(values?: readonly string[] | null): string {
  if (!Array.isArray(values)) return '-';
  const parts = values.map((v) => v.trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(' > ') : '-';
}

export function taxonomySelectionToFormClass(
  selection: TaxonomySelection,
): { id: string[]; value: string[] } | undefined {
  if (selection.values.length === 0) return undefined;
  return {
    id: selection.ids.length === selection.values.length ? selection.ids : selection.values,
    value: selection.values,
  };
}

export async function loadClassificationTaxonomy(
  categoryType:
    'Contact' | 'Source' | 'UnitGroup' | 'FlowProperty' | 'Flow' | 'Process' | 'LifeCycleModel',
  lang: string,
  elementaryFlow = false,
): Promise<TaxonomyNode[]> {
  if (categoryType === 'Flow') {
    const all = await getCachedFlowCategorizationAll(lang);
    const tree = elementaryFlow ? all.categoryElementaryFlow : all.category;
    return classificationTreeToTaxonomyNodes(tree);
  }
  const tree = await getCachedClassificationData(categoryType, lang, ['all']);
  return classificationTreeToTaxonomyNodes(tree);
}

export interface LocationOption {
  value: string;
  label: string;
}

export async function loadLocationOptions(lang: string): Promise<LocationOption[]> {
  const res = await getILCDLocationAll(lang);
  const raw = res?.data?.[0]?.location;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => typeof entry?.['@value'] === 'string')
    .map((entry) => {
      const code = String(entry['@value']);
      const text =
        typeof entry['#text'] === 'string' && entry['#text'].trim() ? entry['#text'].trim() : '';
      return {
        value: code,
        label: text ? `${code} (${text})` : code,
      };
    });
}
