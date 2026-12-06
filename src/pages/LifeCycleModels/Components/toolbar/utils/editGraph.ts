import { getContentGraphTextWidthDivisor } from '@/services/general/contentLanguageRegistry';
import { getLangText } from '@/services/general/util';
import type {
  LifeCycleModelEditorFormState,
  LifeCycleModelGraphData,
  LifeCycleModelGraphEdge,
  LifeCycleModelGraphNode,
  LifeCycleModelMutationRecord,
  LifeCycleModelPortItem,
  LifeCycleModelSelectedPortPayload,
  LifeCycleModelThemeToken,
} from '@/services/lifeCycleModels/data';
import { toReferenceProcessNumber } from '@/services/lifeCycleModels/referenceProcess';
import { genLifeCycleModelNodeName, genPortLabel } from '@/services/lifeCycleModels/util';
import type {
  ProcessDetailByVersionItem,
  ProcessDetailResponse,
  ProcessExchangeData,
} from '@/services/processes/data';
import { genProcessFromData, genProcessNameJson } from '@/services/processes/util';
import type { Graph, Edge as X6Edge, Node as X6Node } from '@antv/x6';
import { getEdgeLabel, type EdgeLabelText } from './edge';
import {
  getPortLabelWithAllocation,
  getPortTextColor,
  getPortTextStyle,
  nodeTitleTool,
} from './node';

type ToolbarToolContext = {
  refTool: any;
  nonRefTool: any;
  inputFlowTool: any;
  outputFlowTool: any;
  token: LifeCycleModelThemeToken;
  lang: string;
  nodeTemplateWidth: number;
};

type ToolbarNodeHydrationContext = ToolbarToolContext & {
  nodeAttrs: LifeCycleModelGraphNode['attrs'];
  portsGroups: NonNullable<LifeCycleModelGraphNode['ports']>['groups'];
};

type GraphNodeLike = Pick<LifeCycleModelGraphNode, 'id' | 'selected'>;
type GraphEdgeLike = Pick<LifeCycleModelGraphEdge, 'id' | 'selected' | 'source' | 'target'>;

export type EditorGraphHydrationBaseline = {
  storedGraph: LifeCycleModelGraphData;
  hydratedGraph: LifeCycleModelGraphData;
};

const getNodeWidth = (
  node: Pick<LifeCycleModelGraphNode, 'size' | 'width'> | undefined,
  fallbackWidth: number,
) => node?.size?.width ?? node?.width ?? fallbackWidth;

const getPortTextLimit = (lang: string, nodeWidth: number) =>
  nodeWidth / getContentGraphTextWidthDivisor(lang) - 4;

const getDisplayPortText = (labelWithAllocation: string, lang: string, nodeWidth: number) => {
  const limit = getPortTextLimit(lang, nodeWidth);
  const truncated = labelWithAllocation.substring(0, limit);

  if (labelWithAllocation.length > limit) {
    return `${truncated}...`;
  }

  return labelWithAllocation;
};

const buildDisplayPortItem = (
  item: LifeCycleModelPortItem,
  nodeWidth: number,
  lang: string,
  token: LifeCycleModelThemeToken,
) => {
  const itemText = getLangText(item?.data?.textLang, lang);
  const itemTextWithAllocation = getPortLabelWithAllocation(
    itemText ?? '',
    item?.data?.allocations,
    item?.group === 'groupOutput' ? 'OUTPUT' : 'INPUT',
  );

  return {
    ...item,
    attrs: {
      ...item?.attrs,
      text: {
        ...item?.attrs?.text,
        text: `${genPortLabel(itemTextWithAllocation, lang, nodeWidth)}`,
        title: itemTextWithAllocation,
        fill: getPortTextColor(item?.data?.quantitativeReference, item?.data?.allocations, token),
        'font-weight': getPortTextStyle(item?.data?.quantitativeReference),
      },
    },
  };
};

export const buildEditorNodeTools = ({
  isReference,
  nodeData,
  nodeWidth,
  refTool,
  nonRefTool,
  inputFlowTool,
  outputFlowTool,
  token,
  lang,
}: ToolbarToolContext & {
  isReference: boolean;
  nodeData: LifeCycleModelGraphNode['data'];
  nodeWidth: number;
}) => [
  isReference ? refTool : nonRefTool,
  nodeTitleTool(nodeWidth, genLifeCycleModelNodeName(nodeData, lang) ?? '', token, lang),
  inputFlowTool,
  outputFlowTool,
];

/**
 * Rebuilds only locale-dependent node visuals from the multilingual payload
 * already stored on the graph node. The returned patch deliberately excludes
 * identity, position, size, selection and edge/topology data so a locale
 * switch cannot overwrite an in-progress editor session.
 */
export const buildLocalizedGraphNodeVisualUpdate = ({
  node,
  ...toolContext
}: ToolbarToolContext & { node: LifeCycleModelGraphNode }) => {
  const nodeWidth = getNodeWidth(node, toolContext.nodeTemplateWidth);
  return {
    ports: {
      ...node.ports,
      items: node.ports?.items?.map((item) =>
        buildDisplayPortItem(item, nodeWidth, toolContext.lang, toolContext.token),
      ),
    },
    tools: buildEditorNodeTools({
      ...toolContext,
      isReference: node.data?.quantitativeReference === '1',
      nodeData: node.data,
      nodeWidth,
    }),
  };
};

const buildProcessNodeTools = ({
  isReference,
  nodeData,
  nodeWidth,
  refTool,
  nonRefTool,
  inputFlowTool,
  outputFlowTool,
  token,
  lang,
}: ToolbarToolContext & {
  isReference: boolean;
  nodeData: LifeCycleModelGraphNode['data'];
  nodeWidth: number;
}) => [
  nodeTitleTool(nodeWidth, genLifeCycleModelNodeName(nodeData, lang) ?? '', token, lang),
  isReference ? refTool : nonRefTool,
  inputFlowTool,
  outputFlowTool,
];

export const normalizePastedReferenceCells = (
  cells: Array<X6Node | X6Edge>,
  buildNodeTools: (
    nodeData: LifeCycleModelGraphNode['data'],
    nodeWidth: number,
    isReference: boolean,
  ) => any[],
  fallbackWidth: number,
) => {
  cells.forEach((cell) => {
    if (!cell.isNode()) {
      return;
    }

    const node = cell as X6Node;
    const nodeData = node.getData() as LifeCycleModelGraphNode['data'] | undefined;
    if (nodeData?.quantitativeReference !== '1') {
      return;
    }

    const nodeWidth = node.getSize().width || fallbackWidth || 350;
    node.setData({
      ...nodeData,
      quantitativeReference: '0',
    });
    node.addTools(buildNodeTools(nodeData, nodeWidth, false), { reset: true });
  });
};

export const selectCopyableCells = (cells: Array<X6Node | X6Edge>) => {
  const selectedNodeIds = new Set(cells.filter((cell) => cell.isNode()).map((cell) => cell.id));
  return cells.filter((cell) => {
    if (cell.isNode()) return true;
    const edge = cell as X6Edge;
    const sourceId = edge.getSourceCellId();
    const targetId = edge.getTargetCellId();
    return sourceId !== targetId && selectedNodeIds.has(sourceId) && selectedNodeIds.has(targetId);
  });
};

type EdgeValidationGraph = Pick<Graph, 'getCellById' | 'removeEdge' | 'getEdges'>;

const isValidGraphEdge = (graph: EdgeValidationGraph, edge: X6Edge) => {
  const sourceId = edge.getSourceCellId();
  const targetId = edge.getTargetCellId();
  if (!sourceId?.trim() || !targetId?.trim() || sourceId === targetId) return false;
  const source = graph.getCellById(sourceId);
  const target = graph.getCellById(targetId);
  if (!source?.isNode() || !target?.isNode()) return false;
  const sourcePortId = edge.getSourcePortId();
  const targetPortId = edge.getTargetPortId();
  return (
    (!sourcePortId || typeof source.hasPort !== 'function' || source.hasPort(sourcePortId)) &&
    (!targetPortId || typeof target.hasPort !== 'function' || target.hasPort(targetPortId))
  );
};

const removeGraphEdge = (graph: EdgeValidationGraph, edge: X6Edge) =>
  graph.removeEdge(edge, { ignoreHistory: true });

export const sanitizePastedCells = ({
  graph,
  cells,
  buildNodeTools,
  fallbackWidth,
}: {
  graph: EdgeValidationGraph;
  cells: Array<X6Node | X6Edge>;
  buildNodeTools: Parameters<typeof normalizePastedReferenceCells>[1];
  fallbackWidth: number;
}) => {
  normalizePastedReferenceCells(cells, buildNodeTools, fallbackWidth);
  let removedInvalidEdges = false;
  const validCells = cells.filter((cell) => {
    if (cell.isNode()) return true;
    const edge = cell as X6Edge;
    if (!isValidGraphEdge(graph, edge)) {
      removeGraphEdge(graph, edge);
      removedInvalidEdges = true;
      return false;
    }
    edge.setLabels([], { ignoreHistory: true });
    const edgeData = edge.getData() as LifeCycleModelGraphEdge['data'];
    edge.setData(
      {
        ...edgeData,
        node: {
          ...edgeData?.node,
          sourceNodeID: edge.getSourceCellId(),
          targetNodeID: edge.getTargetCellId(),
        },
      },
      { ignoreHistory: true },
    );
    return true;
  });
  return { validCells, removedInvalidEdges };
};

export const pruneDanglingEdgesFromGraph = (graph: EdgeValidationGraph) => {
  const removedIds: string[] = [];
  graph.getEdges().forEach((edge) => {
    if (!isValidGraphEdge(graph, edge)) {
      removeGraphEdge(graph, edge);
      removedIds.push(edge.id);
    }
  });
  return removedIds;
};

export const resolveDeleteSelection = (
  nodes: GraphNodeLike[],
  edges: GraphEdgeLike[],
): { selectedNodeIds: string[]; selectedEdgeIds: string[] } => {
  const selectedNodeIds = nodes
    .filter((node) => node.selected)
    .map((node) => node.id ?? '')
    .filter(Boolean);
  const selectedEdgeIds = new Set(
    edges
      .filter((edge) => edge.selected)
      .map((edge) => edge.id ?? '')
      .filter(Boolean),
  );

  if (selectedNodeIds.length > 0) {
    const selectedNodeIdSet = new Set(selectedNodeIds);
    edges.forEach((edge) => {
      const sourceCell = (edge.source as { cell?: string } | undefined)?.cell;
      const targetCell = (edge.target as { cell?: string } | undefined)?.cell;
      if (
        (sourceCell && selectedNodeIdSet.has(sourceCell)) ||
        (targetCell && selectedNodeIdSet.has(targetCell))
      ) {
        selectedEdgeIds.add(edge.id ?? '');
      }
    });
  }

  return {
    selectedNodeIds,
    selectedEdgeIds: Array.from(selectedEdgeIds),
  };
};

export const buildPortSelectionUpdate = ({
  selectedNode,
  direction,
  payload,
  lang,
  token,
  portsTemplate,
}: {
  selectedNode?: LifeCycleModelGraphNode;
  direction: string;
  payload: LifeCycleModelSelectedPortPayload;
  lang: string;
  token: LifeCycleModelThemeToken;
  portsTemplate: LifeCycleModelGraphNode['ports'];
}) => {
  if (!selectedNode?.size?.width) {
    return null;
  }

  const group = direction === 'Output' ? 'groupOutput' : 'groupInput';
  const originalItems: LifeCycleModelPortItem[] =
    selectedNode?.ports?.items?.filter((item: LifeCycleModelPortItem) => item?.group !== group) ??
    [];
  const nodeWidth = selectedNode.size.width;
  const selectedRows = payload?.selectedRowData ?? [];
  const baseY = group === 'groupOutput' ? 65 + originalItems.length * 20 : 65;
  const newItems: LifeCycleModelPortItem[] = selectedRows.map(
    (item: ProcessExchangeData, index) => {
      const refFlow = Array.isArray(item?.referenceToFlowDataSet)
        ? item?.referenceToFlowDataSet[0]
        : item?.referenceToFlowDataSet;
      const textLang = refFlow?.['common:shortDescription'];
      const flowDirection = direction.toUpperCase();
      const flowUUID = refFlow?.['@refObjectId'] ?? '-';
      const label = getLangText(textLang, lang);
      const labelWithAllocation = getPortLabelWithAllocation(
        label,
        item?.allocations,
        flowDirection,
      );

      return {
        id: `${flowDirection}:${flowUUID}`,
        args: { x: group === 'groupOutput' ? '100%' : 0, y: baseY + index * 20 },
        attrs: {
          text: {
            text: getDisplayPortText(labelWithAllocation, lang, nodeWidth),
            title: labelWithAllocation,
            cursor: 'pointer',
            fill: getPortTextColor(item?.quantitativeReference, item?.allocations, token),
            'font-weight': getPortTextStyle(item?.quantitativeReference),
          },
        },
        group,
        data: {
          textLang,
          flowId: refFlow?.['@refObjectId'],
          flowVersion: refFlow?.['@version'],
          quantitativeReference: item?.quantitativeReference,
          allocations: item?.allocations,
        },
      };
    },
  );

  const items =
    group === 'groupInput'
      ? [
          ...newItems,
          ...originalItems.map((item: LifeCycleModelPortItem, index) => ({
            ...item,
            args: { ...item.args, y: 65 + (newItems.length + index) * 20 },
          })),
        ]
      : [...originalItems, ...newItems];

  return {
    ports: {
      ...portsTemplate,
      items,
    },
    width: nodeWidth,
    height: 60 + items.length * 20,
  };
};

const PROCESS_NODE_ROWS_PER_COLUMN = 5;
const PROCESS_NODE_ROW_GAP = 40;
const PROCESS_NODE_COL_GAP = 60;
const PROCESS_NODE_COLLISION_PADDING = 12;

type ProcessNodeBounds = { x: number; y: number; width: number; height: number };

export const resolveNextProcessNodePosition = (
  occupiedBounds: ProcessNodeBounds[],
  nodeWidth: number,
  nodeHeight: number,
  baseX: number,
  baseY: number,
) => {
  for (let index = 0; ; index += 1) {
    const x =
      baseX + Math.floor(index / PROCESS_NODE_ROWS_PER_COLUMN) * (nodeWidth + PROCESS_NODE_COL_GAP);
    const y = baseY + (index % PROCESS_NODE_ROWS_PER_COLUMN) * (nodeHeight + PROCESS_NODE_ROW_GAP);
    const collides = occupiedBounds.some(
      (bounds) =>
        x < bounds.x + bounds.width + PROCESS_NODE_COLLISION_PADDING &&
        x + nodeWidth + PROCESS_NODE_COLLISION_PADDING > bounds.x &&
        y < bounds.y + bounds.height + PROCESS_NODE_COLLISION_PADDING &&
        y + nodeHeight + PROCESS_NODE_COLLISION_PADDING > bounds.y,
    );
    if (!collides) return { x, y };
  }
};

export const buildProcessNodesFromDetails = ({
  details,
  nodeCount,
  nodeTemplate,
  portsTemplate,
  createId,
  refTool,
  nonRefTool,
  inputFlowTool,
  outputFlowTool,
  token,
  lang,
  existingNodes = [],
}: ToolbarToolContext & {
  details: ProcessDetailByVersionItem[];
  nodeCount: number;
  nodeTemplate: LifeCycleModelGraphNode;
  portsTemplate: LifeCycleModelGraphNode['ports'];
  createId: () => string;
  existingNodes?: LifeCycleModelGraphNode[];
}) => {
  const nodeWidth = getNodeWidth(nodeTemplate, 350);
  const nodeHeight = nodeTemplate.size?.height ?? nodeTemplate.height ?? 80;
  const templatePosition = nodeTemplate.position as { x?: number; y?: number } | undefined;
  const occupiedBounds = existingNodes.map((node) => {
    const position = node.position as { x?: number; y?: number } | undefined;
    return {
      x: position?.x ?? node.x ?? 0,
      y: position?.y ?? node.y ?? 0,
      width: getNodeWidth(node, nodeWidth),
      height: node.size?.height ?? node.height ?? nodeHeight,
    };
  });
  return details.map((data, index) => {
    const exchange = (genProcessFromData(data?.json?.processDataSet ?? {})?.exchanges?.exchange ??
      []) as ProcessExchangeData[];
    const refExchange = exchange.find((item) => item?.quantitativeReference === true);
    const refFlow = Array.isArray(refExchange?.referenceToFlowDataSet)
      ? refExchange?.referenceToFlowDataSet[0]
      : refExchange?.referenceToFlowDataSet;
    const direction = refExchange?.exchangeDirection ?? '';
    const isInput = direction.toUpperCase() === 'INPUT';
    const text = getLangText(refFlow?.['common:shortDescription'], lang);
    const textWithAllocation = getPortLabelWithAllocation(
      text ?? '',
      refExchange?.allocations,
      direction,
    );
    const referencePortItem = {
      id: `${isInput ? 'INPUT' : 'OUTPUT'}:${refFlow?.['@refObjectId'] ?? '-'}`,
      args: { x: isInput ? 0 : '100%', y: 65 },
      attrs: {
        text: {
          text: `${genPortLabel(textWithAllocation, lang, nodeTemplate.width ?? 350)}`,
          title: textWithAllocation,
          cursor: 'pointer',
          fill: getPortTextColor(
            refExchange?.quantitativeReference,
            refExchange?.allocations,
            token,
          ),
          'font-weight': getPortTextStyle(refExchange?.quantitativeReference),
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
    } satisfies LifeCycleModelPortItem;

    const processDataSet = data?.json?.processDataSet;
    const name = processDataSet?.processInformation?.dataSetInformation?.name ?? {};
    const isReference = nodeCount === 0 && index === 0;
    const nodeData: LifeCycleModelGraphNode['data'] = {
      id: data.id,
      version: data?.version,
      label: name,
      shortDescription: genProcessNameJson(name),
      quantitativeReference: isReference ? '1' : '0',
    };

    const position = resolveNextProcessNodePosition(
      occupiedBounds,
      nodeWidth,
      nodeHeight,
      templatePosition?.x ?? nodeTemplate.x ?? 200,
      templatePosition?.y ?? nodeTemplate.y ?? 100,
    );
    occupiedBounds.push({ ...position, width: nodeWidth, height: nodeHeight });
    return {
      ...nodeTemplate,
      ...position,
      ...(templatePosition ? { position } : {}),
      id: createId(),
      data: nodeData,
      tools: buildProcessNodeTools({
        isReference,
        nodeData,
        nodeWidth: nodeTemplate.width ?? 350,
        refTool,
        nonRefTool,
        inputFlowTool,
        outputFlowTool,
        token,
        lang,
        nodeTemplateWidth: nodeTemplate.width ?? 350,
      }),
      ports: {
        ...portsTemplate,
        items: [referencePortItem],
      },
    } satisfies LifeCycleModelGraphNode;
  });
};

export const buildUpdatedNodeReferencePayload = ({
  node,
  result,
  refTool,
  nonRefTool,
  inputFlowTool,
  outputFlowTool,
  token,
  lang,
  nodeTemplateWidth,
}: ToolbarToolContext & {
  node: LifeCycleModelGraphNode;
  result: ProcessDetailResponse;
}) => {
  const nodeWidth = getNodeWidth(node, nodeTemplateWidth);
  const processDataSet = result.data?.json?.processDataSet;
  const newLabel = processDataSet?.processInformation?.dataSetInformation?.name ?? {};
  const newShortDescription = genProcessNameJson(newLabel);
  const newVersion = result.data?.version ?? '';
  const newNodeData: LifeCycleModelGraphNode['data'] = {
    ...node.data,
    label: newLabel,
    shortDescription: newShortDescription,
    version: newVersion,
  };
  const exchanges = (genProcessFromData(processDataSet ?? {})?.exchanges?.exchange ??
    []) as ProcessExchangeData[];
  const newItems = (node?.ports?.items ?? []).map((item: LifeCycleModelPortItem) => {
    const newItem = exchanges.find((exchangeItem: ProcessExchangeData) => {
      const ids = item?.id?.split(':') ?? [];
      if (ids.length < 2) {
        return false;
      }
      const flowRef = Array.isArray(exchangeItem?.referenceToFlowDataSet)
        ? exchangeItem?.referenceToFlowDataSet[0]
        : exchangeItem?.referenceToFlowDataSet;
      return (
        `${(exchangeItem?.exchangeDirection ?? '-').toUpperCase()}:${flowRef?.['@refObjectId'] ?? '-'}` ===
        `${ids[0].toUpperCase()}:${ids[ids.length - 1]}`
      );
    });

    if (newItem) {
      const newRefFlow = Array.isArray(newItem?.referenceToFlowDataSet)
        ? newItem?.referenceToFlowDataSet[0]
        : newItem?.referenceToFlowDataSet;
      const newTitle = getLangText(newRefFlow?.['common:shortDescription'], lang) ?? '';
      const newTitleWithAllocation = getPortLabelWithAllocation(
        newTitle,
        newItem?.allocations,
        newItem?.exchangeDirection ?? '',
      );

      return {
        ...item,
        attrs: {
          ...item?.attrs,
          text: {
            text: `${genPortLabel(newTitleWithAllocation, lang, nodeWidth)}`,
            title: newTitleWithAllocation,
            cursor: 'pointer',
            fill: getPortTextColor(newItem?.quantitativeReference, newItem?.allocations, token),
            'font-weight': getPortTextStyle(newItem?.quantitativeReference),
          },
        },
        data: {
          ...item?.data,
          textLang: newRefFlow?.['common:shortDescription'],
          flowId: newRefFlow?.['@refObjectId'],
          flowVersion: newRefFlow?.['@version'],
          quantitativeReference: newItem?.quantitativeReference,
          allocations: newItem?.allocations,
        },
      };
    }

    return {
      ...item,
      attrs: {
        ...item?.attrs,
        text: {
          text: '-',
          title: '-',
          fill: token.colorTextDescription,
        },
      },
      data: {
        ...item?.data,
        textLang: {},
      },
    };
  });

  return {
    data: newNodeData,
    tools: buildEditorNodeTools({
      isReference: node?.data?.quantitativeReference === '1',
      nodeData: newNodeData,
      nodeWidth,
      refTool,
      nonRefTool,
      inputFlowTool,
      outputFlowTool,
      token,
      lang,
      nodeTemplateWidth,
    }),
    ports: {
      ...node?.ports,
      items: newItems,
    },
  };
};

export const buildSavePayload = (
  infoData: LifeCycleModelEditorFormState,
  currentNodes: LifeCycleModelGraphNode[],
  currentEdges: LifeCycleModelGraphEdge[],
  storedNodes = currentNodes,
) => {
  const edges = currentEdges.map((edge) => {
    const { selected, ...persistedEdge } = edge;
    void selected;
    if (edge.target) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { x, y, ...targetRest } = edge.target as { [key: string]: unknown };
      return { ...persistedEdge, target: targetRest };
    }
    return persistedEdge;
  });

  const indexByNode = new Map<string, string>();
  const reserved = new Set<string>();
  for (const node of storedNodes) {
    const storedIndex = toReferenceProcessNumber(node.data?.index);
    const index = String(storedIndex);
    if (node.id && Number.isSafeInteger(storedIndex) && !reserved.has(index)) {
      indexByNode.set(node.id, index);
      reserved.add(index);
    }
  }
  let nextIndex = 0;
  const nodes = currentNodes.map((node) => {
    const { selected, ...persistedNode } = node;
    void selected;
    let index = node.id ? indexByNode.get(node.id) : undefined;
    if (index === undefined) {
      while (reserved.has(String(nextIndex))) nextIndex += 1;
      index = String(nextIndex);
      reserved.add(index);
    }
    return {
      ...persistedNode,
      data: { ...persistedNode.data, index },
    };
  });

  return {
    ...(infoData ?? {}),
    model: {
      nodes,
      edges,
    },
  };
};

export const mergeSavedLifeCycleModelProcessInstances = (
  payload: LifeCycleModelEditorFormState,
  savedModel?: Pick<LifeCycleModelMutationRecord, 'json'> | null,
): LifeCycleModelEditorFormState => {
  const savedProcessInstances =
    savedModel?.json?.lifeCycleModelDataSet?.lifeCycleModelInformation?.technology?.processes
      ?.processInstance;
  if (savedProcessInstances === undefined) {
    return payload;
  }

  return {
    ...payload,
    lifeCycleModelInformation: {
      ...payload.lifeCycleModelInformation,
      technology: {
        ...payload.lifeCycleModelInformation?.technology,
        processes: {
          ...payload.lifeCycleModelInformation?.technology?.processes,
          processInstance: savedProcessInstances,
        },
      },
    },
  };
};

export const withoutEditorLayout = (payload: LifeCycleModelEditorFormState) => {
  const nodes = payload.model?.nodes.map((value) => {
    const node = { ...value };
    for (const field of ['x', 'y', 'width', 'height', 'angle', 'position', 'size']) {
      delete node[field];
    }
    return node;
  });
  const edges = payload.model?.edges.map((value) => {
    const edge = { ...value };
    delete edge.vertices;
    return edge;
  });
  return JSON.stringify({ ...payload, model: { nodes, edges } });
};

const ABSENT_GRAPH_VALUE = Symbol('absent-graph-value');
type GraphValue = unknown | typeof ABSENT_GRAPH_VALUE;

const isSameGraphValue = (left: GraphValue, right: GraphValue) => {
  if (left === ABSENT_GRAPH_VALUE || right === ABSENT_GRAPH_VALUE) {
    return left === right;
  }
  return JSON.stringify(left) === JSON.stringify(right);
};

const isGraphRecord = (value: GraphValue): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasOwnGraphValue = (value: Record<string, unknown>, key: string) =>
  Object.prototype.hasOwnProperty.call(value, key);

/**
 * Three-way reconciliation for editor hydration:
 * - stored: the persisted graph before editor/display hydration
 * - hydrated: the graph initially shown to the editor
 * - current: the graph at save time
 *
 * Values that still match the hydrated baseline are restored to their stored
 * representation. Values changed by the user remain current.
 */
const reconcileHydratedGraphValue = (
  current: GraphValue,
  stored: GraphValue,
  hydrated: GraphValue,
): GraphValue => {
  if (isSameGraphValue(stored, hydrated)) {
    return current;
  }
  if (isSameGraphValue(current, hydrated)) {
    return stored;
  }
  if (!isGraphRecord(current) || !isGraphRecord(hydrated)) {
    return current;
  }

  const storedRecord = isGraphRecord(stored) ? stored : {};
  const next = { ...current };
  const keys = new Set([
    ...Object.keys(current),
    ...Object.keys(storedRecord),
    ...Object.keys(hydrated),
  ]);

  keys.forEach((key) => {
    const nextValue = reconcileHydratedGraphValue(
      hasOwnGraphValue(current, key) ? current[key] : ABSENT_GRAPH_VALUE,
      hasOwnGraphValue(storedRecord, key) ? storedRecord[key] : ABSENT_GRAPH_VALUE,
      hasOwnGraphValue(hydrated, key) ? hydrated[key] : ABSENT_GRAPH_VALUE,
    );
    if (nextValue === ABSENT_GRAPH_VALUE) {
      delete next[key];
    } else {
      next[key] = nextValue;
    }
  });

  return next;
};

const sanitizeStoredNode = (node: LifeCycleModelGraphNode) => {
  const { selected, ...persistedNode } = node;
  void selected;
  return persistedNode;
};

const sanitizeStoredEdge = (edge: LifeCycleModelGraphEdge) => {
  const { selected, ...persistedEdge } = edge;
  void selected;
  if (!edge.target) {
    return persistedEdge;
  }

  const { x, y, ...target } = edge.target;
  void x;
  void y;
  return { ...persistedEdge, target };
};

export const reconcileHydratedEditorGraphForPersistence = (
  currentGraph: LifeCycleModelGraphData,
  baseline: EditorGraphHydrationBaseline,
): LifeCycleModelGraphData => {
  const storedNodesById = new Map(
    baseline.storedGraph.nodes
      .filter((node) => typeof node.id === 'string')
      .map((node) => [node.id as string, sanitizeStoredNode(node)]),
  );
  const hydratedNodesById = new Map(
    baseline.hydratedGraph.nodes
      .filter((node) => typeof node.id === 'string')
      .map((node) => [node.id as string, node]),
  );
  const storedEdgesById = new Map(
    baseline.storedGraph.edges
      .filter((edge) => typeof edge.id === 'string')
      .map((edge) => [edge.id as string, sanitizeStoredEdge(edge)]),
  );
  const hydratedEdgesById = new Map(
    baseline.hydratedGraph.edges
      .filter((edge) => typeof edge.id === 'string')
      .map((edge) => [edge.id as string, edge]),
  );

  return {
    nodes: currentGraph.nodes.map((node, index) => {
      const storedNode =
        typeof node.id === 'string'
          ? storedNodesById.get(node.id)
          : baseline.storedGraph.nodes[index]
            ? sanitizeStoredNode(baseline.storedGraph.nodes[index])
            : undefined;
      const hydratedNode =
        typeof node.id === 'string'
          ? hydratedNodesById.get(node.id)
          : baseline.hydratedGraph.nodes[index];
      if (!storedNode || !hydratedNode) {
        return node;
      }
      return reconcileHydratedGraphValue(node, storedNode, hydratedNode) as LifeCycleModelGraphNode;
    }),
    edges: currentGraph.edges.map((edge, index) => {
      const storedEdge =
        typeof edge.id === 'string'
          ? storedEdgesById.get(edge.id)
          : baseline.storedGraph.edges[index]
            ? sanitizeStoredEdge(baseline.storedGraph.edges[index])
            : undefined;
      const hydratedEdge =
        typeof edge.id === 'string'
          ? hydratedEdgesById.get(edge.id)
          : baseline.hydratedGraph.edges[index];
      if (!storedEdge || !hydratedEdge) {
        return edge;
      }

      return reconcileHydratedGraphValue(edge, storedEdge, hydratedEdge) as LifeCycleModelGraphEdge;
    }),
  };
};

export const hydrateEditorNodes = ({
  nodes,
  refTool,
  nonRefTool,
  inputFlowTool,
  outputFlowTool,
  token,
  lang,
  nodeTemplateWidth,
  nodeAttrs,
  portsGroups,
}: ToolbarNodeHydrationContext & {
  nodes: LifeCycleModelGraphNode[];
}) =>
  nodes.map((node) => {
    const nodeWidth = getNodeWidth(node, nodeTemplateWidth);

    return {
      ...node,
      selected: false,
      attrs: nodeAttrs,
      ports: {
        ...node.ports,
        groups: portsGroups,
        items: (node.ports?.items ?? []).map((item) =>
          buildDisplayPortItem(item, nodeWidth, lang, token),
        ),
      },
      tools: buildEditorNodeTools({
        isReference: node?.data?.quantitativeReference === '1',
        nodeData: node?.data,
        nodeWidth,
        refTool,
        nonRefTool,
        inputFlowTool,
        outputFlowTool,
        token,
        lang,
        nodeTemplateWidth,
      }),
    };
  });

export const hydrateEditorEdges = (
  edges: LifeCycleModelGraphEdge[],
  token: LifeCycleModelThemeToken,
  edgeLabelText?: EdgeLabelText,
  validNodeIds?: Set<string>,
) =>
  edges
    .filter((edge) => {
      if (!validNodeIds) return true;
      const sourceId = edge.source?.cell;
      const targetId = edge.target?.cell;
      return Boolean(
        sourceId &&
        targetId &&
        sourceId !== targetId &&
        validNodeIds.has(sourceId) &&
        validNodeIds.has(targetId),
      );
    })
    .map((edge) => {
      if (edge.target) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { x, y, ...targetRest } = edge.target as { [key: string]: unknown };
        const label = getEdgeLabel(
          token,
          edge?.data?.connection?.unbalancedAmount as number,
          edge?.data?.connection?.exchangeAmount as number,
          edgeLabelText,
        );

        return {
          ...edge,
          selected: false,
          labels: [label],
          attrs: {
            line: {
              stroke: token.colorPrimary,
              strokeWidth: 1,
            },
          },
          target: targetRest,
        };
      }

      return {
        ...edge,
        selected: false,
      };
    });

export const buildEmptyCreateInfoData = ({
  currentDateTime,
  initVersion,
  defaultPermanentDataSetURI,
  id,
  version,
}: {
  currentDateTime: string;
  initVersion: string;
  defaultPermanentDataSetURI: string;
  id: string;
  version: string;
}) => ({
  modellingAndValidation: {
    complianceDeclarations: {},
  },
  administrativeInformation: {
    dataEntryBy: {
      'common:timeStamp': currentDateTime,
    },
    publicationAndOwnership: {
      'common:dataSetVersion': initVersion,
      'common:permanentDataSetURI': defaultPermanentDataSetURI,
    },
  },
  id,
  version,
});
