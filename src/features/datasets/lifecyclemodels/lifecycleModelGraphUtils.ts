import {
  DEFAULT_FLOW_NODE_HEIGHT,
  DEFAULT_FLOW_NODE_WIDTH,
  reactFlowToXflow,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';
import {
  collectCanvasProviderRelations,
  findConflictingProviderEdges,
} from '@/pages/LifeCycleModels/Components/toolbar/utils/providerRelations';
import { getFirstProcessExchangeAllocation } from '@/services/processes/data';
import type { ProcessDetailByVersionItem, ProcessExchangeData } from '@/services/processes/data';
import { genProcessFromData, genProcessNameJson } from '@/services/processes/util';
import { formatDateTime, getLangText } from '@/services/general/util';
import { initVersion } from '@/services/general/data';
import type {
  LifeCycleModelEditorFormState,
  LifeCycleModelGraphNode,
  LifeCycleModelMutationRecord,
  LifeCycleModelMutationResult,
  LifeCycleModelPortItem,
  LifeCycleModelTargetAmount,
} from '@/services/lifeCycleModels/data';
import { toReferenceProcessNumber } from '@/services/lifeCycleModels/referenceProcess';
import { genPortLabel, getLifeCycleModelPortFlowVersion } from '@/services/lifeCycleModels/util';
import type { LocalizedOption } from '../shared/datasetOptions';

export const LIFECYCLE_MODEL_ALL_VERSIONS_COLUMNS_SQL = `
  id,
  json->lifeCycleModelDataSet->lifeCycleModelInformation->dataSetInformation->name,
  json->lifeCycleModelDataSet->lifeCycleModelInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
  json->lifeCycleModelDataSet->lifeCycleModelInformation->dataSetInformation->"common:generalComment",
  version,
  modified_at,
  state_code,
  team_id
`;

export const LIFECYCLE_MODEL_COPYRIGHT_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'true',
    id: 'pages.lifeCycleModel.view.administrativeInformation.copyright.yes',
    defaultMessage: 'Yes',
  },
  {
    value: 'false',
    id: 'pages.lifeCycleModel.view.administrativeInformation.copyright.no',
    defaultMessage: 'No',
  },
];

export const LIFECYCLE_MODEL_LICENSE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Free of charge for all users and uses',
    id: 'pages.lifeCycleModel.administrativeInformation.licenseType.freeOfChargeForAllUsersAndUses',
    defaultMessage: 'Free of charge for all users and uses',
  },
  {
    value: 'Free of charge for some user types or use types',
    id: 'pages.lifeCycleModel.administrativeInformation.licenseType.freeOfChargeForSomeUserTypesOrUseTypes',
    defaultMessage: 'Free of charge for some user types or use types',
  },
  {
    value: 'Free of charge for members only',
    id: 'pages.lifeCycleModel.administrativeInformation.licenseType.freeOfChargeForMembersOnly',
    defaultMessage: 'Free of charge for members only',
  },
  {
    value: 'License fee',
    id: 'pages.lifeCycleModel.administrativeInformation.licenseType.licenseFee',
    defaultMessage: 'License fee',
  },
  {
    value: 'Other',
    id: 'pages.lifeCycleModel.administrativeInformation.licenseType.other',
    defaultMessage: 'Other',
  },
];

export const CALCULATION_ERROR_CATALOG: Record<string, { id: string; defaultMessage: string }> = {
  EMPTY_MODEL: {
    id: 'pages.lifecyclemodel.calculation.error.EMPTY_MODEL',
    defaultMessage: 'The model has no processes. Add a process before calculating.',
  },
  INVALID_REFERENCE: {
    id: 'pages.lifecyclemodel.calculation.error.INVALID_REFERENCE',
    defaultMessage: 'Select exactly one reference process (★) before calculating.',
  },
  INVALID_TARGET_AMOUNT: {
    id: 'pages.lifecyclemodel.calculation.error.INVALID_TARGET_AMOUNT',
    defaultMessage:
      'The target amount must be a finite number greater than 0. Update it and try again.',
  },
  INVALID_REFERENCE_EXCHANGE: {
    id: 'pages.lifecyclemodel.calculation.error.INVALID_REFERENCE_EXCHANGE',
    defaultMessage:
      'The reference exchange is missing or its amount is invalid. Check the reference exchange and its amount in the affected process.',
  },
  MULTIPLE_PROVIDERS: {
    id: 'pages.lifecyclemodel.calculation.error.MULTIPLE_PROVIDERS',
    defaultMessage:
      'This input flow is connected to multiple providers. Keep only one provider connection before calculating.',
  },
  INVALID_CONNECTION: {
    id: 'pages.lifecyclemodel.calculation.error.INVALID_CONNECTION',
    defaultMessage:
      'The connection is invalid. Check the processes and input/output flows at both ends.',
  },
  INCOMPATIBLE_FLOW: {
    id: 'pages.lifecyclemodel.calculation.error.INCOMPATIBLE_FLOW',
    defaultMessage:
      'The flows, versions, or units at the two ends are incompatible. Use matching data and reconnect them.',
  },
  INVALID_EXCHANGE_AMOUNT: {
    id: 'pages.lifecyclemodel.calculation.error.INVALID_EXCHANGE_AMOUNT',
    defaultMessage:
      'An exchange amount is invalid. Check the amount for the affected flow and try again.',
  },
  INVALID_ALLOCATION: {
    id: 'pages.lifecyclemodel.calculation.error.INVALID_ALLOCATION',
    defaultMessage:
      'Product allocation data is invalid or incomplete. Check the allocation targets and fractions, then try again.',
  },
  MODEL_NOT_SOLVABLE: {
    id: 'pages.lifecyclemodel.calculation.error.MODEL_NOT_SOLVABLE',
    defaultMessage:
      'A unique result cannot be calculated for this model. Check the process connections and amounts, then try again.',
  },
  NUMERIC_RESULT_INVALID: {
    id: 'pages.lifecyclemodel.calculation.error.NUMERIC_RESULT_INVALID',
    defaultMessage:
      'The result failed numerical validation. Check the data magnitudes and process connections, then try again.',
  },
  NEGATIVE_ACTIVITY: {
    id: 'pages.lifecyclemodel.calculation.error.NEGATIVE_ACTIVITY',
    defaultMessage:
      'The result requires negative activity amounts for some processes, which is not allowed by the current model rules. Check the process connections and amounts.',
  },
  SOURCE_UNAVAILABLE: {
    id: 'pages.lifecyclemodel.calculation.error.SOURCE_UNAVAILABLE',
    defaultMessage:
      'Data required for the calculation could not be loaded. Check that the data is accessible and your network connection is working, then try again.',
  },
  LOCAL_LIMIT_EXCEEDED: {
    id: 'pages.lifecyclemodel.calculation.error.LOCAL_LIMIT_EXCEEDED',
    defaultMessage:
      'The model exceeds the current local calculation limits. Reduce the model scope and try again.',
  },
  CALCULATION_FAILED: {
    id: 'pages.lifecyclemodel.calculation.error.CALCULATION_FAILED',
    defaultMessage:
      'The calculation could not be completed. Try again. If the problem persists, contact support.',
  },
};

export const MISSING_REFERENCE_PROCESS_MESSAGE =
  'The model is missing reference process information. Complete or rebind the reference process, then try again.';

const NODE_ROW_GAP = 40;
const NODE_COL_GAP = 60;
const NODE_ROWS_PER_COLUMN = 5;
const NODE_COLLISION_PADDING = 12;

export function formatPortLabelWithAllocation(
  label: string,
  allocations: ProcessExchangeData['allocations'],
  direction: string,
): string {
  const allocatedFraction = getFirstProcessExchangeAllocation(allocations?.allocation)?.[
    '@allocatedFraction'
  ];
  const raw = typeof allocatedFraction === 'string' ? allocatedFraction.replace('%', '') : '';
  const num = Number(raw);
  if (num > 0 && direction.toUpperCase() === 'OUTPUT') {
    return `[${num}%]${label}`;
  }
  return label;
}

export function buildEmptyModelInfoData(
  id: string,
  version = initVersion,
  defaultUri = 'Automatically generated',
): LifeCycleModelEditorFormState {
  return {
    id,
    version,
    modellingAndValidation: {
      complianceDeclarations: {},
    },
    administrativeInformation: {
      dataEntryBy: {
        'common:timeStamp': formatDateTime(new Date()),
      },
      publicationAndOwnership: {
        'common:dataSetVersion': version,
        'common:permanentDataSetURI': defaultUri,
      },
    },
  };
}

function resolveNextNodePosition(
  occupied: Array<{ x: number; y: number; width: number; height: number }>,
  width: number,
  height: number,
): { x: number; y: number } {
  for (let index = 0; ; index += 1) {
    const x = 80 + Math.floor(index / NODE_ROWS_PER_COLUMN) * (width + NODE_COL_GAP);
    const y = 80 + (index % NODE_ROWS_PER_COLUMN) * (height + NODE_ROW_GAP);
    const collides = occupied.some(
      (b) =>
        x < b.x + b.width + NODE_COLLISION_PADDING &&
        x + width + NODE_COLLISION_PADDING > b.x &&
        y < b.y + b.height + NODE_COLLISION_PADDING &&
        y + height + NODE_COLLISION_PADDING > b.y,
    );
    if (!collides) return { x, y };
  }
}

function extractFlowRef(exchange: ProcessExchangeData | undefined) {
  const ref = exchange?.referenceToFlowDataSet;
  return Array.isArray(ref) ? ref[0] : ref;
}

function nextNodeIndex(existingNodes: FlowProcessNode[]): number {
  const used = new Set<number>();
  for (const node of existingNodes) {
    const idx = toReferenceProcessNumber(node.data.modelData.index);
    if (idx !== undefined && Number.isSafeInteger(idx)) used.add(idx);
  }
  let candidate = 0;
  while (used.has(candidate)) candidate += 1;
  return candidate;
}

export function buildProcessFlowNodesFromDetails({
  details,
  existingNodes,
  lang,
  createId,
}: {
  details: ProcessDetailByVersionItem[];
  existingNodes: FlowProcessNode[];
  lang: string;
  createId: () => string;
}): FlowProcessNode[] {
  const occupied = existingNodes.map((node) => ({
    x: node.position.x,
    y: node.position.y,
    width: node.measured?.width ?? node.width ?? DEFAULT_FLOW_NODE_WIDTH,
    height: node.measured?.height ?? node.height ?? DEFAULT_FLOW_NODE_HEIGHT,
  }));
  const hasReferenceAlready = existingNodes.some(
    (node) => node.data.modelData.quantitativeReference === '1',
  );
  let indexCursor = nextNodeIndex(existingNodes);
  const usedIndices = new Set(
    existingNodes
      .map((node) => toReferenceProcessNumber(node.data.modelData.index))
      .filter((num) => Number.isSafeInteger(num)),
  );

  return details.map((detail, idx) => {
    while (usedIndices.has(indexCursor)) indexCursor += 1;
    const assignedIndex = String(indexCursor);
    usedIndices.add(indexCursor);
    indexCursor += 1;

    const processDataSet = (detail?.json?.processDataSet ?? {}) as Record<string, any>;
    const parsed = genProcessFromData(processDataSet);
    const exchanges = (parsed?.exchanges?.exchange ?? []) as ProcessExchangeData[];
    const refExchange = exchanges.find((item) => item?.quantitativeReference === true);
    const refFlow = extractFlowRef(refExchange);
    const direction = refExchange?.exchangeDirection ?? '';
    const isInput = direction.toUpperCase() === 'INPUT';
    const flowDirection = isInput ? 'INPUT' : 'OUTPUT';
    const flowId = refFlow?.['@refObjectId'] ?? '-';
    const rawLabel = getLangText(refFlow?.['common:shortDescription'], lang);
    const displayLabel = formatPortLabelWithAllocation(
      rawLabel,
      refExchange?.allocations,
      direction,
    );

    const portItem: LifeCycleModelPortItem = {
      id: `${flowDirection}:${flowId}`,
      args: { x: isInput ? 0 : '100%', y: 65 },
      attrs: {
        text: {
          text: genPortLabel(displayLabel, lang, DEFAULT_FLOW_NODE_WIDTH),
          title: displayLabel,
          cursor: 'pointer',
          'font-weight': refExchange?.quantitativeReference ? 'bold' : 'normal',
        },
      },
      group: direction.toUpperCase() === 'OUTPUT' ? 'groupOutput' : 'groupInput',
      data: {
        textLang: refFlow?.['common:shortDescription'],
        flowId: refFlow?.['@refObjectId'],
        flowVersion: refFlow?.['@version'],
        quantitativeReference: refExchange?.quantitativeReference,
        allocations: refExchange?.allocations,
      },
    };

    const name = processDataSet?.processInformation?.dataSetInformation?.name ?? {};
    const isReference = !hasReferenceAlready && idx === 0;
    const position = resolveNextNodePosition(
      occupied,
      DEFAULT_FLOW_NODE_WIDTH,
      DEFAULT_FLOW_NODE_HEIGHT,
    );
    occupied.push({
      ...position,
      width: DEFAULT_FLOW_NODE_WIDTH,
      height: DEFAULT_FLOW_NODE_HEIGHT,
    });

    return {
      id: createId(),
      type: 'processNode',
      position,
      width: DEFAULT_FLOW_NODE_WIDTH,
      height: DEFAULT_FLOW_NODE_HEIGHT,
      data: {
        lang,
        ports: [portItem],
        modelData: {
          id: detail.id,
          version: detail.version,
          index: assignedIndex,
          label: name,
          shortDescription: genProcessNameJson(name),
          quantitativeReference: isReference ? '1' : '0',
          ...(isReference && refExchange?.meanAmount !== undefined
            ? {
                targetAmount: refExchange.meanAmount,
                originalAmount: refExchange.meanAmount,
                scalingFactor: 1,
              }
            : {}),
        },
      },
    };
  });
}

export function buildPortSelectionForNode({
  node,
  direction,
  selectedExchanges,
  lang,
}: {
  node: FlowProcessNode;
  direction: 'Input' | 'Output';
  selectedExchanges: ProcessExchangeData[];
  lang: string;
}): FlowProcessNode {
  const group = direction === 'Output' ? 'groupOutput' : 'groupInput';
  const kept = node.data.ports.filter((item) => item.group !== group);
  const nodeWidth = node.measured?.width ?? node.width ?? DEFAULT_FLOW_NODE_WIDTH;
  const baseY = group === 'groupOutput' ? 65 + kept.length * 20 : 65;

  const added: LifeCycleModelPortItem[] = selectedExchanges.map((item, idx) => {
    const refFlow = extractFlowRef(item);
    const flowDirection = direction.toUpperCase();
    const flowId = refFlow?.['@refObjectId'] ?? '-';
    const rawLabel = getLangText(refFlow?.['common:shortDescription'], lang);
    const labelWithAlloc = formatPortLabelWithAllocation(rawLabel, item.allocations, flowDirection);
    return {
      id: `${flowDirection}:${flowId}`,
      args: { x: group === 'groupOutput' ? '100%' : 0, y: baseY + idx * 20 },
      attrs: {
        text: {
          text: genPortLabel(labelWithAlloc, lang, nodeWidth),
          title: labelWithAlloc,
          cursor: 'pointer',
          'font-weight': item.quantitativeReference ? 'bold' : 'normal',
        },
      },
      group,
      data: {
        textLang: refFlow?.['common:shortDescription'],
        flowId: refFlow?.['@refObjectId'],
        flowVersion: refFlow?.['@version'],
        quantitativeReference: item.quantitativeReference,
        allocations: item.allocations,
      },
    };
  });

  const nextPorts =
    group === 'groupInput'
      ? [
          ...added,
          ...kept.map((item, idx) => ({
            ...item,
            args: { ...item.args, y: 65 + (added.length + idx) * 20 },
          })),
        ]
      : [...kept, ...added];

  return {
    ...node,
    height: Math.max(DEFAULT_FLOW_NODE_HEIGHT, 60 + nextPorts.length * 20),
    data: {
      ...node.data,
      ports: nextPorts,
    },
  };
}

export type BuildFlowEdgeResult =
  | { ok: true; edge: FlowExchangeEdge }
  | { ok: false; reason: 'invalidConnection' | 'singleProvider' };

export function buildFlowEdgeFromConnection({
  connection,
  nodes,
  edges,
  createId,
}: {
  connection: {
    source?: string | null;
    target?: string | null;
    sourceHandle?: string | null;
    targetHandle?: string | null;
  };
  nodes: FlowProcessNode[];
  edges: FlowExchangeEdge[];
  createId: () => string;
}): BuildFlowEdgeResult {
  const sourceId = connection.source ?? '';
  const targetId = connection.target ?? '';
  const sourceHandle = connection.sourceHandle ?? '';
  const targetHandle = connection.targetHandle ?? '';

  if (
    !sourceId ||
    !targetId ||
    sourceId === targetId ||
    !sourceHandle.toUpperCase().includes('OUTPUT') ||
    !targetHandle.toUpperCase().includes('INPUT')
  ) {
    return { ok: false, reason: 'invalidConnection' };
  }

  const sourceParts = sourceHandle.split(':');
  const targetParts = targetHandle.split(':');
  const sourceFlowUUID = sourceParts[sourceParts.length - 1];
  const targetFlowUUID = targetParts[targetParts.length - 1];
  if (!sourceFlowUUID || sourceFlowUUID !== targetFlowUUID) {
    return { ok: false, reason: 'invalidConnection' };
  }

  const sourceNode = nodes.find((n) => n.id === sourceId);
  const targetNode = nodes.find((n) => n.id === targetId);
  if (!sourceNode || !targetNode) {
    return { ok: false, reason: 'invalidConnection' };
  }

  const xflow = reactFlowToXflow(nodes, edges);
  const relations = collectCanvasProviderRelations(xflow.nodes, xflow.edges);
  const conflicts = findConflictingProviderEdges(relations, {
    upstreamIndex: String(sourceNode.data.modelData.index ?? ''),
    downstreamIndex: String(targetNode.data.modelData.index ?? ''),
    inputFlowId: targetFlowUUID,
  });
  if (conflicts.length > 0) {
    return { ok: false, reason: 'singleProvider' };
  }

  const xflowSource = xflow.nodes.find((n) => n.id === sourceId);
  const xflowTarget = xflow.nodes.find((n) => n.id === targetId);
  const sourceFlowVersion = getLifeCycleModelPortFlowVersion(
    xflowSource,
    sourceHandle,
    sourceFlowUUID,
    'groupOutput',
  );
  const targetFlowVersion = getLifeCycleModelPortFlowVersion(
    xflowTarget,
    targetHandle,
    targetFlowUUID,
    'groupInput',
  );

  return {
    ok: true,
    edge: {
      id: createId(),
      type: 'exchangeEdge',
      source: sourceId,
      target: targetId,
      sourceHandle,
      targetHandle,
      data: {
        modelData: {
          connection: {
            outputExchange: {
              '@flowUUID': sourceFlowUUID,
              '@version': sourceFlowVersion,
              downstreamProcess: {
                '@flowUUID': targetFlowUUID,
                '@version': targetFlowVersion,
              },
            },
          },
          node: {
            sourceNodeID: sourceId,
            targetNodeID: targetId,
            sourceProcessId: sourceNode.data.modelData.id,
            sourceProcessVersion: sourceNode.data.modelData.version,
            targetProcessId: targetNode.data.modelData.id,
            targetProcessVersion: targetNode.data.modelData.version,
          },
        },
      },
    },
  };
}

export function setReferenceProcessNode(
  nodes: FlowProcessNode[],
  targetNodeId: string,
): FlowProcessNode[] {
  return nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      modelData: {
        ...node.data.modelData,
        quantitativeReference: node.id === targetNodeId ? '1' : '0',
      },
    },
  }));
}

export function updateNodeTargetAmount(
  nodes: FlowProcessNode[],
  targetNodeId: string,
  amount: LifeCycleModelTargetAmount,
): FlowProcessNode[] {
  return nodes.map((node) =>
    node.id === targetNodeId
      ? {
          ...node,
          data: {
            ...node.data,
            modelData: {
              ...node.data.modelData,
              targetAmount: amount.targetAmount,
              originalAmount: amount.originalAmount,
              scalingFactor: amount.scalingFactor,
            },
          },
        }
      : node,
  );
}

export function duplicateSelectedFlowElements({
  nodes,
  edges,
  createId,
}: {
  nodes: FlowProcessNode[];
  edges: FlowExchangeEdge[];
  createId: () => string;
}): { nodes: FlowProcessNode[]; edges: FlowExchangeEdge[]; duplicatedCount: number } {
  const selectedNodes = nodes.filter((n) => n.selected);
  if (selectedNodes.length === 0) {
    return { nodes, edges, duplicatedCount: 0 };
  }

  let cursor = nextNodeIndex(nodes);
  const idMap = new Map<string, string>();
  const clonedNodes: FlowProcessNode[] = selectedNodes.map((node) => {
    const nextId = createId();
    idMap.set(node.id, nextId);
    const assignedIndex = String(cursor);
    cursor += 1;
    return {
      ...node,
      id: nextId,
      selected: true,
      position: { x: node.position.x + 48, y: node.position.y + 48 },
      data: {
        ...node.data,
        ports: node.data.ports.map((p) => ({ ...p, ...(p.data ? { data: { ...p.data } } : {}) })),
        modelData: {
          ...node.data.modelData,
          index: assignedIndex,
          quantitativeReference: '0',
        },
      },
    };
  });

  const clonedEdges: FlowExchangeEdge[] = edges
    .filter((edge) => idMap.has(edge.source) && idMap.has(edge.target))
    .map((edge) => {
      const nextSource = idMap.get(edge.source)!;
      const nextTarget = idMap.get(edge.target)!;
      const prevConn = edge.data?.modelData?.connection;
      return {
        ...edge,
        id: createId(),
        source: nextSource,
        target: nextTarget,
        selected: false,
        data: {
          modelData: {
            ...edge.data?.modelData,
            connection: prevConn
              ? {
                  outputExchange: prevConn.outputExchange
                    ? {
                        ...prevConn.outputExchange,
                        downstreamProcess: prevConn.outputExchange.downstreamProcess
                          ? { ...prevConn.outputExchange.downstreamProcess }
                          : undefined,
                      }
                    : undefined,
                }
              : undefined,
            node: {
              ...edge.data?.modelData?.node,
              sourceNodeID: nextSource,
              targetNodeID: nextTarget,
            },
          },
        },
      };
    });

  return {
    nodes: [...nodes.map((n) => ({ ...n, selected: false })), ...clonedNodes],
    edges: [...edges, ...clonedEdges],
    duplicatedCount: clonedNodes.length,
  };
}

export function removeSelectedFlowElements({
  nodes,
  edges,
}: {
  nodes: FlowProcessNode[];
  edges: FlowExchangeEdge[];
}): { nodes: FlowProcessNode[]; edges: FlowExchangeEdge[]; removedCount: number } {
  const removedNodeIds = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
  const nextNodes = nodes.filter((n) => !removedNodeIds.has(n.id));
  const nextEdges = edges.filter(
    (e) => !e.selected && !removedNodeIds.has(e.source) && !removedNodeIds.has(e.target),
  );
  const removedCount = nodes.length - nextNodes.length + (edges.length - nextEdges.length);
  return { nodes: nextNodes, edges: nextEdges, removedCount };
}

export function buildLifecycleModelSavePayload({
  infoData,
  nodes,
  edges,
  storedNodes,
}: {
  infoData: LifeCycleModelEditorFormState;
  nodes: FlowProcessNode[];
  edges: FlowExchangeEdge[];
  storedNodes?: LifeCycleModelGraphNode[];
}): LifeCycleModelEditorFormState {
  // React Flow measures rendered content as locale and fonts change. These
  // measurements are presentation state, not an authored node resize.
  const rawXflow = reactFlowToXflow(
    nodes.map((node) => {
      const { measured, ...authoredNode } = node;
      void measured;
      return authoredNode;
    }),
    edges,
  );
  const indexByNode = new Map<string, string>();
  const reserved = new Set<string>();
  for (const node of storedNodes ?? rawXflow.nodes) {
    const parsed = toReferenceProcessNumber(node.data?.index);
    const index = String(parsed);
    if (node.id && Number.isSafeInteger(parsed) && !reserved.has(index)) {
      indexByNode.set(node.id, index);
      reserved.add(index);
    }
  }
  let nextIdx = 0;
  const persistedNodes: LifeCycleModelGraphNode[] = rawXflow.nodes.map((node) => {
    const { selected, ...rest } = node;
    void selected;
    let index = indexByNode.get(node.id!);
    if (index === undefined) {
      while (reserved.has(String(nextIdx))) nextIdx += 1;
      index = String(nextIdx);
      reserved.add(index);
    }
    return {
      ...rest,
      data: {
        ...rest.data,
        index,
      },
    };
  });

  const persistedEdges = rawXflow.edges.map((edge) => {
    const { selected, ...rest } = edge;
    void selected;
    const { x, y, ...targetRest } = rest.target!;
    void x;
    void y;
    return { ...rest, target: targetRest };
  });

  return {
    ...infoData,
    model: {
      nodes: persistedNodes,
      edges: persistedEdges,
    },
  };
}

export function buildModelGraphSignature(
  nodes: FlowProcessNode[],
  edges: FlowExchangeEdge[],
): string {
  return JSON.stringify({
    nodes: nodes.map((n) => [
      n.id,
      n.position,
      n.width,
      n.height,
      n.data.modelData,
      n.data.ports,
      n.data.rawMeta,
    ]),
    edges: edges.map((e) => [e.id, e.source, e.target, e.sourceHandle, e.targetHandle, e.data]),
  });
}

export function mergeSavedProcessInstances(
  infoData: LifeCycleModelEditorFormState,
  savedModel?: Pick<LifeCycleModelMutationRecord, 'json'> | null,
): LifeCycleModelEditorFormState {
  const savedProcessInstances =
    savedModel?.json?.lifeCycleModelDataSet?.lifeCycleModelInformation?.technology?.processes
      ?.processInstance;
  if (savedProcessInstances === undefined) {
    return infoData;
  }
  return {
    ...infoData,
    lifeCycleModelInformation: {
      ...infoData.lifeCycleModelInformation,
      technology: {
        ...infoData.lifeCycleModelInformation?.technology,
        processes: {
          ...infoData.lifeCycleModelInformation?.technology?.processes,
          processInstance: savedProcessInstances,
        },
      },
    },
  };
}

export function refreshNodesFromProcessDetails(
  nodes: FlowProcessNode[],
  detailsByKey: Map<string, ProcessDetailByVersionItem>,
  lang: string,
): FlowProcessNode[] {
  return nodes.map((node) => {
    const pid = node.data.modelData.id;
    const pver = node.data.modelData.version;
    const detail = pid && pver ? detailsByKey.get(`${pid}@${pver}`) : undefined;
    if (!detail) return node;
    const processDataSet = (detail.json?.processDataSet ?? {}) as Record<string, any>;
    const newLabel = processDataSet.processInformation?.dataSetInformation?.name ?? {};
    const exchanges = (genProcessFromData(processDataSet)?.exchanges?.exchange ??
      []) as ProcessExchangeData[];

    const nextPorts = node.data.ports.map((item) => {
      const parts = item.id.split(':');
      const flowUuid = parts[parts.length - 1];
      const matched = exchanges.find((ex) => {
        const refFlow = extractFlowRef(ex);
        return (
          `${(ex.exchangeDirection ?? '-').toUpperCase()}:${refFlow?.['@refObjectId'] ?? '-'}` ===
          `${parts[0].toUpperCase()}:${flowUuid}`
        );
      });
      if (!matched) return item;
      const refFlow = extractFlowRef(matched);
      const rawTitle = getLangText(refFlow?.['common:shortDescription'], lang);
      const formatted = formatPortLabelWithAllocation(
        rawTitle,
        matched.allocations,
        matched.exchangeDirection ?? '',
      );
      return {
        ...item,
        attrs: {
          ...item.attrs,
          text: {
            ...item.attrs?.text,
            text: genPortLabel(formatted, lang, DEFAULT_FLOW_NODE_WIDTH),
            title: formatted,
            'font-weight': matched.quantitativeReference ? 'bold' : 'normal',
          },
        },
        data: {
          ...item.data,
          textLang: refFlow?.['common:shortDescription'],
          flowId: refFlow?.['@refObjectId'],
          flowVersion: refFlow?.['@version'],
          quantitativeReference: matched.quantitativeReference,
          allocations: matched.allocations,
        },
      };
    });

    return {
      ...node,
      data: {
        ...node.data,
        lang,
        ports: nextPorts,
        modelData: {
          ...node.data.modelData,
          label: newLabel,
          shortDescription: genProcessNameJson(newLabel),
          version: detail.version ?? pver,
        },
      },
    };
  });
}

export function resolveSaveFailureNotice(
  result: Extract<LifeCycleModelMutationResult, { ok: false }>,
): { kind: 'info' | 'warning' | 'error'; id?: string; defaultMessage: string } {
  switch (result.code) {
    case 'CALCULATION_CANCELLED':
      return {
        kind: 'info',
        id: 'pages.lifecyclemodel.calculation.status.cancelled',
        defaultMessage: 'Calculation cancelled.',
      };
    case 'RESULT_DISCARDED':
      return {
        kind: 'info',
        id: 'pages.lifecyclemodel.calculation.status.resultDiscarded',
        defaultMessage: 'The model has changed, so this result was not applied. Calculate again.',
      };
    case 'SAVE_STATUS_UNKNOWN':
      return {
        kind: 'warning',
        id: 'pages.lifecyclemodel.calculation.status.saveStatusUnknown',
        defaultMessage:
          'The save status could not be confirmed. Check whether the results were saved before retrying.',
      };
    case 'PRIMARY_PRODUCT_CHANGED':
      return {
        kind: 'error',
        id: 'pages.lifecyclemodel.error.primaryProductChanged',
        defaultMessage: 'Create a new Model version to change the primary product.',
      };
    case 'SAVE_REJECTED':
      return {
        kind: 'error',
        id: 'pages.lifecyclemodel.calculation.status.saveRejected',
        defaultMessage:
          'The calculation completed, but the results could not be saved. Try saving again.',
      };
    case 'MISSING_REFERENCE_PROCESS':
      return {
        kind: 'error',
        id: 'pages.lifecyclemodel.error.missingReferenceProcess',
        defaultMessage: MISSING_REFERENCE_PROCESS_MESSAGE,
      };
    case 'VERSION_CONFLICT':
      return {
        kind: 'error',
        id: 'pages.button.create.error.duplicateId',
        defaultMessage: 'Data with the same ID and version already exists.',
      };
    case 'OPEN_DATA':
      return {
        kind: 'error',
        id: 'pages.review.openData',
        defaultMessage: 'This data is open data, save failed',
      };
    case 'UNDER_REVIEW':
      return {
        kind: 'error',
        id: 'pages.review.underReview',
        defaultMessage: 'Data is under review, save failed',
      };
    default: {
      const calcEntry = CALCULATION_ERROR_CATALOG[result.code];
      if (calcEntry) {
        return { kind: 'error', id: calcEntry.id, defaultMessage: calcEntry.defaultMessage };
      }
      return {
        kind: 'error',
        defaultMessage: result.message || 'Action failed',
      };
    }
  }
}
