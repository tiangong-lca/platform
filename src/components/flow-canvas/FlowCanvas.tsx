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
import { useEffect, useRef, type ReactNode } from 'react';
import { useIntl } from 'react-intl';

import { useOptionalThemeMode } from '@/app/providers/ThemeProvider';
import { ExchangeFlowEdge } from '@/components/flow-canvas/ExchangeFlowEdge';
import { ProcessFlowNode } from '@/components/flow-canvas/ProcessFlowNode';
import {
  isValidFlowConnection,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';
import { Button } from '@/components/ui/button';
import { ActionTooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';

const FIT = { padding: { top: 64, right: 16, bottom: 56, left: 16 }, maxZoom: 1 };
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
  const intl = useIntl();
  const themeMode = useOptionalThemeMode();
  const { fitView } = useReactFlow();
  const container = useRef<HTMLDivElement>(null);
  const autoFit = useRef(true);
  const manualView = () => {
    autoFit.current = false;
  };

  useEffect(() => {
    const canvas = container.current!;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (autoFit.current && canvas.clientWidth && canvas.clientHeight) void fitView(FIT);
      });
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [fitView]);
  const undoLabel = intl.formatMessage({ id: 'pages.button.model.undo', defaultMessage: 'Undo' });
  const redoLabel = intl.formatMessage({ id: 'pages.button.model.redo', defaultMessage: 'Redo' });
  const autoLayoutLabel = intl.formatMessage({
    id: 'pages.button.model.autoLayoutLR',
    defaultMessage: 'Auto Layout',
  });
  const fitViewLabel = intl.formatMessage({
    id: 'pages.button.model.zoomToFit',
    defaultMessage: 'Zoom To Fit',
  });

  return (
    <div
      ref={container}
      data-slot='flow-canvas'
      className={cn(
        'border-border bg-background relative h-full min-h-[320px] w-full overflow-hidden rounded-lg border',
        className,
      )}
    >
      <ReactFlow<FlowProcessNode, FlowExchangeEdge>
        style={{ colorScheme: themeMode }}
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
        minZoom={0.02}
        fitViewOptions={FIT}
        onMoveStart={(event) => {
          if (event) manualView();
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Background bgColor='var(--background)' gap={20} size={1} />
        <Controls
          onZoomIn={manualView}
          onZoomOut={manualView}
          showInteractive={!readOnly}
          showFitView={false}
        />
        {nodes.length > 0 && (
          <MiniMap className='max-sm:hidden' pannable zoomable style={{ width: 148, height: 96 }} />
        )}

        <Panel position='top-left'>
          <div className='bg-card/95 border-border flex flex-wrap items-center gap-1 rounded-lg border p-1 shadow-xs backdrop-blur-xs'>
            {!readOnly && onUndo && (
              <ActionTooltip label={undoLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  disabled={!canUndo}
                  onClick={onUndo}
                  aria-label={undoLabel}
                >
                  <Undo2 className='size-4' />
                </Button>
              </ActionTooltip>
            )}
            {!readOnly && onRedo && (
              <ActionTooltip label={redoLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  disabled={!canRedo}
                  onClick={onRedo}
                  aria-label={redoLabel}
                >
                  <Redo2 className='size-4' />
                </Button>
              </ActionTooltip>
            )}
            {!readOnly && onAutoLayout && (
              <ActionTooltip label={autoLayoutLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  onClick={onAutoLayout}
                  aria-label={autoLayoutLabel}
                >
                  <LayoutGrid className='size-4' />
                </Button>
              </ActionTooltip>
            )}
            <ActionTooltip label={fitViewLabel}>
              <Button
                variant='ghost'
                size='icon-sm'
                onClick={() => {
                  autoFit.current = true;
                  void fitView(FIT);
                }}
                aria-label={fitViewLabel}
              >
                <Maximize2 className='size-4' />
              </Button>
            </ActionTooltip>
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
