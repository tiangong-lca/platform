import { classificationFormNameMatcher } from '@/pages/Utils/validation/classification';
import type { ValidationIssueSdkDetail } from '@/pages/Utils/review';
import {
  normalizeSimpleDatasetSdkValidationDetails,
  toPathArray,
} from '@/pages/Utils/validation/sdkDetails';
import { resolveContentLanguage } from '@/services/general/contentLanguageRegistry';
import { getLangText } from '@/services/general/util';
import type {
  LifeCycleModelGraphEdge,
  LifeCycleModelGraphNode,
} from '@/services/lifeCycleModels/data';

const LIFECYCLEMODEL_REQUIRED_LANG_TEXT_FIELDS = new Set<string>([
  'lifeCycleModelInformation.dataSetInformation.name.baseName',
  'lifeCycleModelInformation.dataSetInformation.name.treatmentStandardsRoutes',
  'lifeCycleModelInformation.dataSetInformation.name.mixAndLocationTypes',
  'lifeCycleModelInformation.dataSetInformation.common:generalComment',
  'administrativeInformation.common:commissionerAndGoal.common:intendedApplications',
]);

const LIFECYCLEMODEL_FIELD_LABELS_BY_KEY: Record<string, string> = {
  'common:accessRestrictions': 'Access and use restrictions',
  'common:copyright': 'Copyright?',
  'common:dataSetVersion': 'Data set version',
  'common:generalComment': 'General comment',
  'common:intendedApplications': 'Intended applications',
  'common:licenseType': 'License type',
  'common:name': 'Life cycle model name',
  'common:permanentDataSetURI': 'Permanent data set URI',
  'common:project': 'Project',
  'common:referenceToDataSetFormat': 'Data set format(s)',
  'common:referenceToOwnershipOfDataSet': 'Owner of data set',
  'common:referenceToPersonOrEntityEnteringTheData': 'Data entry by',
  'common:timeStamp': 'Time stamp (last saved)',
  '@classId': 'Classification',
  '@refObjectId': 'Reference identifier',
  baseName: 'Base name',
  functionalUnitFlowProperties: 'Quantitative product or process properties',
  mixAndLocationTypes: 'Mix and location types',
  referenceToDiagram: 'Life cycle model diagram(s) or screenshot(s)',
  referenceToExternalDocumentation: 'Data set report, background info',
  showValue: 'Classification',
  treatmentStandardsRoutes: 'Treatment, standards, routes',
};

const LIFECYCLEMODEL_METADATA_TABS = new Set([
  'administrativeInformation',
  'lifeCycleModelInformation',
  'modellingAndValidation',
]);

const LIFECYCLEMODEL_PROCESS_INSTANCE_PATH_PREFIX = [
  'lifeCycleModelInformation',
  'technology',
  'processes',
  'processInstance',
] as const;

const MULTIPLICATION_FACTOR_KEY = '@multiplicationFactor';

const normalizeString = (value?: string | null) =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

const toLocaleLang = (locale?: string) => resolveContentLanguage(locale);

const toProcessInstanceList = (value: any) => {
  if (Array.isArray(value)) {
    return value;
  }

  if (value === null || value === undefined) {
    return [];
  }

  return [value];
};

const isProcessInstanceFieldDetail = (detail: ValidationIssueSdkDetail) => {
  return (
    Array.isArray(detail.formName) &&
    detail.formName[0] === LIFECYCLEMODEL_PROCESS_INSTANCE_PATH_PREFIX[0] &&
    detail.formName[1] === LIFECYCLEMODEL_PROCESS_INSTANCE_PATH_PREFIX[1] &&
    detail.formName[2] === LIFECYCLEMODEL_PROCESS_INSTANCE_PATH_PREFIX[2] &&
    detail.formName[3] === LIFECYCLEMODEL_PROCESS_INSTANCE_PATH_PREFIX[3] &&
    typeof detail.formName[4] === 'number'
  );
};

const getProcessInstanceDisplayLabel = (processInstance: any, locale?: string) => {
  const localizedShortDescription = normalizeString(
    getLangText(
      processInstance?.referenceToProcess?.['common:shortDescription'],
      toLocaleLang(locale),
    ),
  );

  if (localizedShortDescription && localizedShortDescription !== '-') {
    return localizedShortDescription;
  }

  return (
    normalizeString(processInstance?.referenceToProcess?.['@refObjectId']) ??
    normalizeString(processInstance?.['@dataSetInternalID'])
  );
};

const toProcessInstanceFieldDetail = (
  detail: ValidationIssueSdkDetail,
  orderedJson: any,
  locale?: string,
): ValidationIssueSdkDetail | null => {
  if (!isProcessInstanceFieldDetail(detail)) {
    return null;
  }

  const formName = detail.formName!;
  const processInstanceIndex = Number(formName[4]);
  const processInstance = toProcessInstanceList(
    orderedJson?.lifeCycleModelDataSet?.lifeCycleModelInformation?.technology?.processes
      ?.processInstance,
  )[processInstanceIndex];
  const processInstanceInternalId = normalizeString(processInstance?.['@dataSetInternalID']);

  if (!processInstanceInternalId) {
    return null;
  }

  const strippedFormName = formName.slice(5);
  const fallbackFieldPath = detail.fieldPath.split('.').slice(5).join('.');
  const serializedFieldPath =
    strippedFormName.length > 0 ? strippedFormName.map(String).join('.') : fallbackFieldPath;
  const fieldPathPrefix = `processInstance[#${processInstanceInternalId}]`;
  const fieldPath = serializedFieldPath
    ? `${fieldPathPrefix}.${serializedFieldPath}`
    : fieldPathPrefix;
  const detailTabName = detail.tabName && detail.tabName.trim() ? detail.tabName : 'unknown';
  const detailValidationCode =
    detail.validationCode && detail.validationCode.trim()
      ? detail.validationCode
      : detail.rawCode && detail.rawCode.trim()
        ? detail.rawCode
        : 'unknown';

  return {
    ...detail,
    fieldPath,
    formName: strippedFormName,
    key: [
      detailTabName,
      processInstanceInternalId,
      fieldPath,
      detailValidationCode,
      JSON.stringify(detail.validationParams ?? {}),
    ].join(':'),
    presentation: 'highlight-only',
    processInstanceInternalId,
    processInstanceLabel: getProcessInstanceDisplayLabel(processInstance, locale),
    tabName: 'lifeCycleModelInformation',
  };
};

export const getLifeCycleModelSdkIssueTabName = (issuePath?: PropertyKey[] | string) => {
  const path = toPathArray(issuePath);
  const [section, child] = path[0] === 'lifeCycleModelDataSet' ? path.slice(1) : path;
  if (
    section === 'modellingAndValidation' &&
    (child === 'validation' || child === 'complianceDeclarations')
  ) {
    return child;
  }
  return typeof section === 'string' ? section : undefined;
};

export const normalizeLifeCycleModelSdkValidationDetails = (issues: any[], orderedJson: any) => {
  const metadataIssues = issues.filter((issue) => {
    const path = toPathArray(issue?.path);
    const rootSegment = path[0] === 'lifeCycleModelDataSet' ? path[1] : path[0];

    return (
      typeof rootSegment === 'string' &&
      LIFECYCLEMODEL_METADATA_TABS.has(rootSegment) &&
      !path.includes('processInstance')
    );
  });

  return normalizeSimpleDatasetSdkValidationDetails(metadataIssues, orderedJson, {
    datasetKey: 'lifeCycleModelDataSet',
    fieldLabelsByKey: LIFECYCLEMODEL_FIELD_LABELS_BY_KEY,
    requiredLangTextFields: LIFECYCLEMODEL_REQUIRED_LANG_TEXT_FIELDS,
    specialTabNames: [
      {
        match: /^modellingAndValidation(?:\.|$)/,
        tabName: ({ rootPath }) => getLifeCycleModelSdkIssueTabName(rootPath),
      },
    ],
    specialFormNames: [
      classificationFormNameMatcher(orderedJson, {
        datasetKey: 'lifeCycleModelDataSet',
        dataType: 'LifeCycleModel',
      }),
    ],
  });
};

export const normalizeLifeCycleModelProcessInstanceSdkValidationDetails = (
  issues: any[],
  orderedJson: any,
  locale?: string,
) => {
  const processInstanceIssues = issues.filter((issue) =>
    toPathArray(issue?.path).includes('processInstance'),
  );

  return normalizeSimpleDatasetSdkValidationDetails(processInstanceIssues, orderedJson, {
    datasetKey: 'lifeCycleModelDataSet',
    fieldLabelsByKey: LIFECYCLEMODEL_FIELD_LABELS_BY_KEY,
    requiredLangTextFields: LIFECYCLEMODEL_REQUIRED_LANG_TEXT_FIELDS,
    specialFormNames: [
      classificationFormNameMatcher(orderedJson, {
        datasetKey: 'lifeCycleModelDataSet',
        dataType: 'LifeCycleModel',
      }),
    ],
  }).flatMap((detail) => {
    const normalizedDetail = toProcessInstanceFieldDetail(detail, orderedJson, locale);

    return normalizedDetail ? [normalizedDetail] : [];
  });
};

export const collectConnectedProcessInstanceInternalIds = (
  nodes: LifeCycleModelGraphNode[] = [],
  edges: LifeCycleModelGraphEdge[] = [],
): Set<string> => {
  const validNodeIds = new Set<string>();
  const nodeById = new Map<string, LifeCycleModelGraphNode>();
  const queue: string[] = [];

  nodes.forEach((node) => {
    const nodeId = normalizeString(node?.id);
    if (!nodeId) {
      return;
    }
    validNodeIds.add(nodeId);
    nodeById.set(nodeId, node);
    if (node?.data?.quantitativeReference === '1') {
      queue.push(nodeId);
    }
  });

  if (queue.length === 0) {
    return new Set<string>();
  }

  const adjacency = new Map<string, string[]>();
  const addNeighbor = (fromId: string, toId: string) => {
    const neighbors = adjacency.get(fromId);
    if (neighbors) {
      neighbors.push(toId);
    } else {
      adjacency.set(fromId, [toId]);
    }
  };

  edges.forEach((edge) => {
    const sourceId = normalizeString(edge?.source?.cell);
    const targetId = normalizeString(edge?.target?.cell);
    if (!sourceId || !targetId || sourceId === targetId) {
      return;
    }
    if (!validNodeIds.has(sourceId) || !validNodeIds.has(targetId)) {
      return;
    }
    addNeighbor(sourceId, targetId);
    addNeighbor(targetId, sourceId);
  });

  const visited = new Set<string>(queue);
  for (let head = 0; head < queue.length; head += 1) {
    const currentId = queue[head];
    const neighbors = adjacency.get(currentId) ?? [];
    neighbors.forEach((neighborId) => {
      if (!visited.has(neighborId)) {
        visited.add(neighborId);
        queue.push(neighborId);
      }
    });
  }

  const connectedInternalIds = new Set<string>();
  visited.forEach((nodeId) => {
    const node = nodeById.get(nodeId);
    const rawIndex = node?.data?.index;
    const internalId = normalizeString(
      rawIndex === undefined || rawIndex === null ? undefined : String(rawIndex),
    );
    if (internalId) {
      connectedInternalIds.add(internalId);
    }
  });

  return connectedInternalIds;
};

const resolveProcessInstanceForMultiplicationFactorIssue = (
  issuePath: PropertyKey[] | string | undefined,
  processInstances: any[],
) => {
  const rawPath = toPathArray(issuePath);
  const segments = rawPath[0] === 'lifeCycleModelDataSet' ? rawPath.slice(1) : rawPath;
  const hasPrefix = LIFECYCLEMODEL_PROCESS_INSTANCE_PATH_PREFIX.every(
    (segment, index) => segments[index] === segment,
  );
  if (!hasPrefix) {
    return undefined;
  }

  if (
    segments.length === 6 &&
    typeof segments[4] === 'number' &&
    segments[5] === MULTIPLICATION_FACTOR_KEY
  ) {
    return processInstances[segments[4]];
  }

  if (
    segments.length === 5 &&
    segments[4] === MULTIPLICATION_FACTOR_KEY &&
    processInstances.length === 1
  ) {
    return processInstances[0];
  }

  return undefined;
};

export const filterConnectedUncalculatedMultiplicationFactorIssues = <
  T extends { path?: PropertyKey[] | string },
>(
  issues: T[],
  orderedJson: any,
  graph: { nodes?: LifeCycleModelGraphNode[]; edges?: LifeCycleModelGraphEdge[] } = {},
): T[] => {
  const connectedInternalIds = collectConnectedProcessInstanceInternalIds(graph.nodes, graph.edges);
  if (connectedInternalIds.size === 0) {
    return issues;
  }

  const processInstances = toProcessInstanceList(
    orderedJson?.lifeCycleModelDataSet?.lifeCycleModelInformation?.technology?.processes
      ?.processInstance,
  );

  return issues.filter((issue) => {
    const processInstance = resolveProcessInstanceForMultiplicationFactorIssue(
      issue?.path,
      processInstances,
    );
    if (!processInstance) {
      return true;
    }

    const factor = processInstance[MULTIPLICATION_FACTOR_KEY];
    const isMissingFactor =
      factor === undefined ||
      factor === null ||
      (typeof factor === 'string' && factor.trim() === '');
    if (!isMissingFactor) {
      return true;
    }

    const rawInternalId = processInstance['@dataSetInternalID'];
    const internalId = normalizeString(
      rawInternalId === undefined || rawInternalId === null ? undefined : String(rawInternalId),
    );
    return !(internalId && connectedInternalIds.has(internalId));
  });
};

export const lifeCycleModelSdkValidationTestUtils = {
  getProcessInstanceDisplayLabel,
  toProcessInstanceFieldDetail,
  toProcessInstanceList,
  toLocaleLang,
};
