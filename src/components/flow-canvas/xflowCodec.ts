import type { Edge, Node } from '@xyflow/react';

import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import type {
  LifeCycleModelEdgeData,
  LifeCycleModelGraphData,
  LifeCycleModelGraphEdge,
  LifeCycleModelGraphNode,
  LifeCycleModelNodeData,
  LifeCycleModelPortItem,
} from '@/services/lifeCycleModels/data';

export const DEFAULT_FLOW_NODE_WIDTH = 300;
export const DEFAULT_FLOW_NODE_HEIGHT = 120;

export interface FlowNodeRawMeta {
  shape?: string;
  attrs?: Record<string, unknown>;
  tools?: LifeCycleModelGraphNode['tools'];
  portsGroups?: Record<string, unknown>;
  hadSize?: boolean;
  extra?: Record<string, unknown>;
}

export interface FlowEdgeRawMeta {
  attrs?: Record<string, unknown>;
  labels?: unknown[];
  sourceExtra?: Record<string, unknown>;
  targetExtra?: Record<string, unknown>;
  extra?: Record<string, unknown>;
}

export interface ProcessFlowNodeData extends Record<string, unknown> {
  modelData: LifeCycleModelNodeData;
  ports: LifeCycleModelPortItem[];
  lang?: string;
  hasProblem?: boolean;
  rawMeta?: FlowNodeRawMeta;
}

export interface ExchangeFlowEdgeData extends Record<string, unknown> {
  modelData: LifeCycleModelEdgeData;
  rawMeta?: FlowEdgeRawMeta;
}

export type FlowProcessNode = Node<ProcessFlowNodeData, 'processNode'>;
export type FlowExchangeEdge = Edge<ExchangeFlowEdgeData, 'exchangeEdge'>;

const KNOWN_NODE_KEYS = new Set([
  'id',
  'shape',
  'x',
  'y',
  'width',
  'height',
  'size',
  'attrs',
  'data',
  'ports',
  'tools',
  'selected',
]);

const KNOWN_EDGE_KEYS = new Set(['id', 'source', 'target', 'attrs', 'labels', 'data', 'selected']);

function extractExtraKeys(
  record: Record<string, unknown>,
  known: Set<string>,
): Record<string, unknown> | undefined {
  const entries = Object.entries(record).filter(([key]) => !known.has(key));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function extractEndpointExtra(
  endpoint: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!endpoint) return undefined;
  const entries = Object.entries(endpoint).filter(([key]) => key !== 'cell' && key !== 'port');
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function xflowToReactFlow(
  graph: Partial<LifeCycleModelGraphData> | null | undefined,
  lang: string = CANONICAL_CONTENT_LANGUAGE,
): { nodes: FlowProcessNode[]; edges: FlowExchangeEdge[] } {
  const rawNodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const rawEdges = Array.isArray(graph?.edges) ? graph.edges : [];

  const nodes: FlowProcessNode[] = rawNodes.map((node, index) => {
    const id = node.id ?? `node-${index + 1}`;
    const x = typeof node.x === 'number' ? node.x : index * 360;
    const y = typeof node.y === 'number' ? node.y : 0;
    const width =
      typeof node.width === 'number' ? node.width : (node.size?.width ?? DEFAULT_FLOW_NODE_WIDTH);
    const height =
      typeof node.height === 'number'
        ? node.height
        : (node.size?.height ?? DEFAULT_FLOW_NODE_HEIGHT);

    return {
      id,
      type: 'processNode',
      position: { x, y },
      width,
      height,
      selected: Boolean(node.selected),
      data: {
        modelData: { ...(node.data ?? {}) },
        ports: (node.ports?.items ?? []).map((item) => ({
          ...item,
          ...(item.data ? { data: { ...item.data } } : {}),
        })),
        lang,
        rawMeta: {
          shape: node.shape,
          attrs: node.attrs,
          tools: node.tools,
          portsGroups: node.ports?.groups,
          hadSize: Boolean(node.size),
          extra: extractExtraKeys(node, KNOWN_NODE_KEYS),
        },
      },
    };
  });

  const edges: FlowExchangeEdge[] = rawEdges.map((edge, index) => {
    const id = edge.id ?? `edge-${index + 1}`;
    const source = edge.source?.cell ?? '';
    const target = edge.target?.cell ?? '';
    return {
      id,
      type: 'exchangeEdge',
      source,
      target,
      sourceHandle: edge.source?.port ?? null,
      targetHandle: edge.target?.port ?? null,
      selected: Boolean(edge.selected),
      data: {
        modelData: { ...(edge.data ?? {}) },
        rawMeta: {
          attrs: edge.attrs,
          labels: edge.labels,
          sourceExtra: extractEndpointExtra(edge.source),
          targetExtra: extractEndpointExtra(edge.target),
          extra: extractExtraKeys(edge, KNOWN_EDGE_KEYS),
        },
      },
    };
  });

  return { nodes, edges };
}

export function reactFlowToXflow(
  nodes: FlowProcessNode[],
  edges: FlowExchangeEdge[],
): LifeCycleModelGraphData {
  const xflowNodes: LifeCycleModelGraphNode[] = nodes.map((node) => {
    const meta = node.data.rawMeta;
    const width = node.measured?.width ?? node.width ?? DEFAULT_FLOW_NODE_WIDTH;
    const height = node.measured?.height ?? node.height ?? DEFAULT_FLOW_NODE_HEIGHT;
    const result: LifeCycleModelGraphNode = {
      ...(meta?.extra ?? {}),
      id: node.id,
      ...(meta?.shape ? { shape: meta.shape } : {}),
      x: Math.round(node.position.x),
      y: Math.round(node.position.y),
      width,
      height,
      ...(meta?.hadSize ? { size: { width, height } } : {}),
      ...(meta?.attrs ? { attrs: meta.attrs } : {}),
      ...(meta?.tools ? { tools: meta.tools } : {}),
      data: { ...node.data.modelData },
    };

    if (node.data.ports.length > 0 || meta?.portsGroups) {
      result.ports = {
        ...(meta?.portsGroups ? { groups: meta.portsGroups } : {}),
        items: node.data.ports.map((item) => ({
          ...item,
          ...(item.data ? { data: { ...item.data } } : {}),
        })),
      };
    }

    if (node.selected) {
      result.selected = true;
    }

    return result;
  });

  const xflowEdges: LifeCycleModelGraphEdge[] = edges.map((edge) => {
    const meta = edge.data?.rawMeta;
    const result: LifeCycleModelGraphEdge = {
      ...(meta?.extra ?? {}),
      id: edge.id,
      source: {
        ...(meta?.sourceExtra ?? {}),
        cell: edge.source,
        ...(edge.sourceHandle ? { port: edge.sourceHandle } : {}),
      },
      target: {
        ...(meta?.targetExtra ?? {}),
        cell: edge.target,
        ...(edge.targetHandle ? { port: edge.targetHandle } : {}),
      },
      ...(meta?.attrs ? { attrs: meta.attrs } : {}),
      ...(meta?.labels ? { labels: meta.labels } : {}),
      data: { ...(edge.data?.modelData ?? {}) },
    };

    if (edge.selected) {
      result.selected = true;
    }

    return result;
  });

  return { nodes: xflowNodes, edges: xflowEdges };
}

export function isValidFlowConnection(
  connection: {
    source?: string | null;
    target?: string | null;
    sourceHandle?: string | null;
    targetHandle?: string | null;
  },
  nodes: FlowProcessNode[],
  edges: FlowExchangeEdge[],
): boolean {
  if (!connection.source || !connection.target) return false;
  if (connection.source === connection.target) return false;

  const sourceNode = nodes.find((node) => node.id === connection.source);
  const targetNode = nodes.find((node) => node.id === connection.target);
  if (!sourceNode || !targetNode) return false;

  if (connection.sourceHandle) {
    const port = sourceNode.data.ports.find((item) => item.id === connection.sourceHandle);
    if (port && port.group !== 'groupOutput') return false;
  }

  if (connection.targetHandle) {
    const port = targetNode.data.ports.find((item) => item.id === connection.targetHandle);
    if (port && port.group !== 'groupInput') return false;
  }

  const duplicate = edges.some(
    (edge) =>
      edge.source === connection.source &&
      edge.target === connection.target &&
      (edge.sourceHandle ?? null) === (connection.sourceHandle ?? null) &&
      (edge.targetHandle ?? null) === (connection.targetHandle ?? null),
  );

  return !duplicate;
}
