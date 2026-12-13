import type {
  LifeCycleModelEditorFormState,
  LifeCycleModelGraphData,
  LifeCycleModelGraphNode,
  LifeCycleModelGraphEdge,
} from '@/services/lifeCycleModels/data';

export interface ModelGraphHydrationBaseline {
  storedGraph: LifeCycleModelGraphData;
  hydratedGraph: LifeCycleModelGraphData;
}
export interface ModelPersistenceBaseline extends ModelGraphHydrationBaseline {
  metadata: LifeCycleModelEditorFormState;
}

// PostgreSQL JSONB may reorder object properties. Arrays retain their semantic order.
export const stableModelJson = (value: unknown) =>
  JSON.stringify(value, (_key, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    const record = item as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, record[key]]),
    );
  });

// This comparison excludes presentation geometry and keeps every scientific field.
export function withoutModelLayout(payload: LifeCycleModelEditorFormState) {
  const nodes = payload.model?.nodes.map((value) => {
    const node = { ...value };
    for (const key of ['x', 'y', 'width', 'height', 'angle', 'position', 'size']) delete node[key];
    return node;
  });
  const edges = payload.model?.edges.map((value) => {
    const edge = { ...value };
    delete edge.vertices;
    return edge;
  });
  return stableModelJson({ ...payload, model: { nodes, edges } });
}

const ABSENT_GRAPH_VALUE = Symbol('absent-graph-value');
type GraphValue = unknown | typeof ABSENT_GRAPH_VALUE;

const isSameGraphValue = (left: GraphValue, right: GraphValue) => {
  if (left === ABSENT_GRAPH_VALUE || right === ABSENT_GRAPH_VALUE) {
    return left === right;
  }
  return stableModelJson(left) === stableModelJson(right);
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

export const reconcileHydratedModelGraphForPersistence = (
  currentGraph: LifeCycleModelGraphData,
  baseline: ModelGraphHydrationBaseline,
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

export function captureModelPersistenceBaseline(
  baseline: ModelPersistenceBaseline,
): ModelPersistenceBaseline {
  // Both inputs are JSON graph records. Keep their distinct pre/post hydration identities.
  return JSON.parse(
    JSON.stringify({
      metadata: baseline.metadata,
      storedGraph: {
        nodes: baseline.storedGraph.nodes.map(sanitizeStoredNode),
        edges: baseline.storedGraph.edges.map(sanitizeStoredEdge),
      },
      hydratedGraph: baseline.hydratedGraph,
    }),
  ) as ModelPersistenceBaseline;
}

export function prepareModelGraphPersistence(
  payload: LifeCycleModelEditorFormState,
  baseline: ModelPersistenceBaseline | null,
) {
  const graph = payload.model ?? { nodes: [], edges: [] };
  if (!baseline) return { persistenceGraph: graph, layoutOnly: false };
  const persistenceGraph = reconcileHydratedModelGraphForPersistence(graph, baseline);
  const layoutOnly =
    stableModelJson(persistenceGraph) !== stableModelJson(baseline.storedGraph) &&
    withoutModelLayout({ ...payload, model: persistenceGraph }) ===
      withoutModelLayout({ ...baseline.metadata, model: baseline.storedGraph });
  return { persistenceGraph, layoutOnly };
}
