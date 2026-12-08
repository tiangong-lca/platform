import '@xyflow/react/dist/style.css';

import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { LayoutGrid, Maximize2, Redo2, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { ExchangeFlowEdge } from '@/components/flow-canvas/ExchangeFlowEdge';
import { ProcessFlowNode } from '@/components/flow-canvas/ProcessFlowNode';
import {
  isValidFlowConnection,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

const NODE_TYPES = {
  processNode: ProcessFlowNode,
};

const EDGE_TYPES = {
  exchangeEdge: ExchangeFlowEdge,
};

export interface FlowCanvasProps {
  nodes: FlowProcessNode[];
  edges: FlowExchangeEdge[];
  onNodesChange?: OnNodesChange<FlowProcessNode>;
  onEdgesChange?: OnEdgesChange<FlowExchangeEdge>;
  onConnect?: (connection: Connection) => void;
  onNodeClick?: (node: FlowProcessNode) => void;
  onEdgeClick?: (edge: FlowExchangeEdge) => void;
  onAutoLayout?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  readOnly?: boolean;
  toolbarExtra?: ReactNode;
  className?: string;
}

function FlowCanvasInner({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onNodeClick,
  onEdgeClick,
  onAutoLayout,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  readOnly = false,
  toolbarExtra,
  className,
}: FlowCanvasProps) {
  const { fitView } = useReactFlow();

  return (
    <div
      data-slot='flow-canvas'
      className={cn(
        'border-border bg-background relative h-full min-h-[420px] w-full overflow-hidden rounded-lg border',
        className,
      )}
    >
      <ReactFlow<FlowProcessNode, FlowExchangeEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={readOnly ? undefined : onNodesChange}
        onEdgesChange={readOnly ? undefined : onEdgesChange}
        onConnect={readOnly ? undefined : onConnect}
        isValidConnection={(connection) => isValidFlowConnection(connection, nodes, edges)}
        onNodeClick={onNodeClick ? (_event, node) => onNodeClick(node) : undefined}
        onEdgeClick={onEdgeClick ? (_event, edge) => onEdgeClick(edge) : undefined}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} size={1} />
        <Controls showInteractive={!readOnly} />
        <MiniMap pannable zoomable />

        <Panel position='top-left'>
          <div className='bg-card/95 border-border flex flex-wrap items-center gap-1 rounded-lg border p-1 shadow-xs backdrop-blur-xs'>
            {!readOnly && onUndo && (
              <Button
                variant='ghost'
                size='icon-sm'
                disabled={!canUndo}
                onClick={onUndo}
                aria-label='Undo'
              >
                <Undo2 className='size-4' />
              </Button>
            )}
            {!readOnly && onRedo && (
              <Button
                variant='ghost'
                size='icon-sm'
                disabled={!canRedo}
                onClick={onRedo}
                aria-label='Redo'
              >
                <Redo2 className='size-4' />
              </Button>
            )}
            {!readOnly && onAutoLayout && (
              <Button
                variant='ghost'
                size='icon-sm'
                onClick={onAutoLayout}
                aria-label='Auto layout'
              >
                <LayoutGrid className='size-4' />
              </Button>
            )}
            <Button
              variant='ghost'
              size='icon-sm'
              onClick={() => void fitView({ padding: 0.15 })}
              aria-label='Fit view'
            >
              <Maximize2 className='size-4' />
            </Button>
            {toolbarExtra}
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
}

export function FlowCanvas(props: FlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
