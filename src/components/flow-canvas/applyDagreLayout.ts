import dagre from '@dagrejs/dagre';

import {
  DEFAULT_FLOW_NODE_HEIGHT,
  DEFAULT_FLOW_NODE_WIDTH,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';

export type DagreDirection = 'LR' | 'TB';

function nodeDimensions(node: FlowProcessNode): { width: number; height: number } {
  return {
    width: node.measured?.width ?? node.width ?? DEFAULT_FLOW_NODE_WIDTH,
    height: node.measured?.height ?? node.height ?? DEFAULT_FLOW_NODE_HEIGHT,
  };
}

export function applyDagreLayout(
  nodes: FlowProcessNode[],
  edges: FlowExchangeEdge[],
  direction: DagreDirection = 'LR',
): FlowProcessNode[] {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: direction,
    nodesep: 56,
    ranksep: 110,
    marginx: 32,
    marginy: 32,
  });

  const nodeIds = new Set<string>();
  for (const node of nodes) {
    nodeIds.add(node.id);
    graph.setNode(node.id, nodeDimensions(node));
  }

  for (const edge of edges) {
    if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
      graph.setEdge(edge.source, edge.target);
    }
  }

  dagre.layout(graph);

  return nodes.map((node) => {
    const { width, height } = nodeDimensions(node);
    const layoutNode = graph.node(node.id);
    return {
      ...node,
      position: {
        x: Math.round(layoutNode.x - width / 2),
        y: Math.round(layoutNode.y - height / 2),
      },
    };
  });
}
