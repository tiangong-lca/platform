import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react';

import type { FlowExchangeEdge } from '@/components/flow-canvas/xflowCodec';
import { cn } from '@/lib/cn';

export function ExchangeFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
  markerEnd,
}: EdgeProps<FlowExchangeEdge>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 6,
  });

  const connection = data?.modelData?.connection;
  const isUnbalanced = connection?.isBalanced === false;
  const amount = connection?.exchangeAmount;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: isUnbalanced
            ? 'var(--warning)'
            : selected
              ? 'var(--primary)'
              : 'var(--muted-foreground)',
          strokeWidth: selected ? 2.5 : 1.75,
        }}
      />
      {(amount !== undefined || isUnbalanced) && (
        <EdgeLabelRenderer>
          <div
            data-slot='exchange-flow-edge-label'
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className={cn(
              'bg-background border-border rounded-md border px-1.5 py-0.5 font-mono text-[10px] shadow-xs',
              isUnbalanced && 'border-warning text-warning',
              selected && 'border-primary text-primary',
            )}
          >
            {amount !== undefined ? String(amount) : '!'}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
