import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Position,
  type EdgeProps,
} from '@xyflow/react';

import type { FlowExchangeEdge } from '@/components/flow-canvas/xflowCodec';
import { cn } from '@/lib/cn';

/**
 * Builds an orthogonal path that routes cleanly around nodes when an upstream output handle
 * sits to the right of its downstream input handle (reverse horizontal connection).
 */
export function buildExchangeEdgePath(params: {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
}): [string, number, number] {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition } = params;
  const isReverseHorizontal =
    sourcePosition === Position.Right && targetPosition === Position.Left && sourceX > targetX - 24;

  if (!isReverseHorizontal) {
    const [path, labelX, labelY] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 6,
    });
    return [path, labelX, labelY];
  }

  const stub = 26;
  const clearance = 64;
  const detourY = Math.max(sourceY, targetY) + clearance;
  const r = 6;
  const xOut = sourceX + stub;
  const xIn = targetX - stub;
  const path = [
    `M ${sourceX} ${sourceY}`,
    `L ${xOut - r} ${sourceY}`,
    `Q ${xOut} ${sourceY} ${xOut} ${sourceY + r}`,
    `L ${xOut} ${detourY - r}`,
    `Q ${xOut} ${detourY} ${xOut - r} ${detourY}`,
    `L ${xIn + r} ${detourY}`,
    `Q ${xIn} ${detourY} ${xIn} ${detourY - r}`,
    `L ${xIn} ${targetY + r}`,
    `Q ${xIn} ${targetY} ${xIn + r} ${targetY}`,
    `L ${targetX} ${targetY}`,
  ].join(' ');
  return [path, (xOut + xIn) / 2, detourY];
}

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
  const [edgePath, labelX, labelY] = buildExchangeEdgePath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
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
              'bg-background border-border rounded-md border px-1.5 py-0.5 font-mono text-[0.6875rem] shadow-xs',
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
