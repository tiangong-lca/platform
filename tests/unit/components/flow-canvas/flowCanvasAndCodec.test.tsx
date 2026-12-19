import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Position, ReactFlowProvider } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';

const rfMocks = vi.hoisted(() => ({
  fitView: vi.fn().mockResolvedValue(true),
  lastReactFlowProps: null as Record<string, any> | null,
}));

vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    useReactFlow: () => ({ fitView: rfMocks.fitView }),
    Handle: ({ id, type, position }: { id?: string; type: string; position: string }) => (
      <div data-testid={`handle-${type}-${id ?? 'default'}`} data-position={position} />
    ),
    BaseEdge: ({ id, path }: { id?: string; path: string }) => (
      <path data-testid={`base-edge-${id}`} d={path} />
    ),
    EdgeLabelRenderer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Background: () => <div data-testid='rf-background' />,
    Controls: () => <div data-testid='rf-controls' />,
    MiniMap: () => <div data-testid='rf-minimap' />,
    Panel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    ReactFlow: (props: Record<string, any>) => {
      rfMocks.lastReactFlowProps = props;
      return (
        <div data-testid='rf-canvas'>
          {props.children}
          <button type='button' onClick={() => props.onNodeClick?.({}, props.nodes[0])}>
            Trigger node click
          </button>
          <button type='button' onClick={() => props.onEdgeClick?.({}, props.edges[0])}>
            Trigger edge click
          </button>
        </div>
      );
    },
  };
});

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { applyDagreLayout } from '@/components/flow-canvas/applyDagreLayout';
import { buildExchangeEdgePath, ExchangeFlowEdge } from '@/components/flow-canvas/ExchangeFlowEdge';
import { FlowCanvas } from '@/components/flow-canvas/FlowCanvas';
import { ProcessFlowNode } from '@/components/flow-canvas/ProcessFlowNode';
import { useFlowHistory } from '@/components/flow-canvas/useFlowHistory';
import {
  isValidFlowConnection,
  reactFlowToXflow,
  xflowToReactFlow,
} from '@/components/flow-canvas/xflowCodec';
import type { LifeCycleModelGraphData } from '@/services/lifeCycleModels/data';

const SAMPLE_XFLOW: LifeCycleModelGraphData = {
  nodes: [
    {
      id: 'node-1',
      shape: 'rect',
      x: 100,
      y: 200,
      width: 320,
      height: 140,
      size: { width: 320, height: 140 },
      attrs: { body: { stroke: '#5C246A' } },
      tools: ['button-remove'],
      zIndex: 2,
      selected: true,
      data: {
        id: 'proc-1',
        version: '01.00.000',
        index: '0',
        label: { baseName: [{ '@xml:lang': 'en', '#text': 'Electricity generation' }] },
        quantitativeReference: '1',
        targetAmount: 10,
      },
      ports: {
        groups: { groupInput: { position: 'left' }, groupOutput: { position: 'right' } },
        items: [
          {
            id: 'OUTPUT:flow-elec',
            group: 'groupOutput',
            data: {
              flowId: 'flow-elec',
              flowVersion: '01.00.000',
              quantitativeReference: true,
              textLang: [{ '@xml:lang': 'en', '#text': 'Electricity' }],
            },
          },
        ],
      },
    },
    {
      id: 'node-2',
      x: 520,
      y: 200,
      width: 300,
      height: 120,
      data: {
        id: 'proc-2',
        version: '01.00.000',
        index: '1',
        label: { baseName: [{ '@xml:lang': 'en', '#text': 'Steel smelting' }] },
      },
      ports: {
        items: [
          {
            id: 'INPUT:flow-elec',
            group: 'groupInput',
            attrs: { text: { title: 'Electricity input' } },
            data: { flowId: 'flow-elec', flowVersion: '01.00.000' },
          },
        ],
      },
    },
  ],
  edges: [
    {
      id: 'edge-1',
      source: { cell: 'node-1', port: 'OUTPUT:flow-elec', anchor: 'right' },
      target: { cell: 'node-2', port: 'INPUT:flow-elec' },
      attrs: { line: { strokeWidth: 2 } },
      labels: [{ attrs: { text: { text: '10 kWh' } } }],
      selected: true,
      customFlag: 'preserved',
      data: {
        connection: {
          outputExchange: {
            '@flowUUID': 'flow-elec',
            '@version': '01.00.000',
            downstreamProcess: {
              '@flowUUID': 'flow-elec',
              '@id': 'proc-2',
              '@version': '01.00.000',
            },
          },
          isBalanced: true,
          exchangeAmount: 10,
        },
        node: {
          sourceNodeID: 'node-1',
          targetNodeID: 'node-2',
        },
      },
    },
  ],
};

describe('FlowCanvas, lossless xflowCodec, Dagre layout, and history stack', () => {
  it('round-trips json_tg.xflow losslessly between Supabase/CLI format and React Flow', () => {
    const rf = xflowToReactFlow(SAMPLE_XFLOW, 'en');
    expect(rf.nodes).toHaveLength(2);
    expect(rf.edges).toHaveLength(1);
    expect(rf.edges[0].sourceHandle).toBe('OUTPUT:flow-elec');
    expect(rf.edges[0].targetHandle).toBe('INPUT:flow-elec');

    const restored = reactFlowToXflow(rf.nodes, rf.edges);
    expect(restored).toEqual(SAMPLE_XFLOW);

    // Also handles empty/sparse/size-only graphs and edges without data cleanly
    const sparse = xflowToReactFlow({
      nodes: [
        {
          size: { width: 220, height: 95 },
          ports: { items: [{ id: 'p-nodata', group: 'groupInput' }] },
        },
        { id: 'bare', ports: { groups: { groupInput: { position: 'left' } } } },
        { id: 'no-ports' },
      ],
      edges: [{}],
    });
    expect(sparse.nodes[0].width).toBe(220);
    expect(sparse.nodes[0].height).toBe(95);
    expect(sparse.nodes[1].id).toBe('bare');
    expect(sparse.edges[0].id).toBe('edge-1');

    const measuredNode = {
      ...sparse.nodes[1],
      width: undefined,
      height: undefined,
      measured: { width: 240, height: 110 },
    };
    const bareEdge = { id: 'e-bare', source: 'node-1', target: 'bare' } as any;
    const roundBare = reactFlowToXflow(
      [{ ...sparse.nodes[0], width: undefined, height: undefined }, measuredNode, sparse.nodes[2]],
      [bareEdge],
    );
    expect(roundBare.nodes[0].width).toBe(300);
    expect(roundBare.nodes[1].width).toBe(240);
    expect(roundBare.nodes[1].ports?.groups).toEqual({ groupInput: { position: 'left' } });
    expect(roundBare.nodes[2].ports).toBeUndefined();
    expect(roundBare.edges[0].data).toEqual({});
    expect(xflowToReactFlow(null)).toEqual({ nodes: [], edges: [] });
  });

  it('enforces valid flow connections (no blank, no self-loop, valid port groups, no duplicates)', () => {
    const { nodes, edges } = xflowToReactFlow(SAMPLE_XFLOW);

    expect(
      isValidFlowConnection(
        { source: '', target: 'node-2', sourceHandle: null, targetHandle: null },
        nodes,
        edges,
      ),
    ).toBe(false);
    expect(
      isValidFlowConnection(
        { source: 'node-1', target: 'node-1', sourceHandle: null, targetHandle: null },
        nodes,
        edges,
      ),
    ).toBe(false);
    expect(
      isValidFlowConnection(
        { source: 'missing', target: 'node-2', sourceHandle: null, targetHandle: null },
        nodes,
        edges,
      ),
    ).toBe(false);
    // Duplicate of existing edge-1
    expect(
      isValidFlowConnection(
        {
          source: 'node-1',
          target: 'node-2',
          sourceHandle: 'OUTPUT:flow-elec',
          targetHandle: 'INPUT:flow-elec',
        },
        nodes,
        edges,
      ),
    ).toBe(false);
    // Wrong port groups (groupInput as source, groupOutput as target)
    expect(
      isValidFlowConnection(
        {
          source: 'node-2',
          target: 'node-1',
          sourceHandle: 'INPUT:flow-elec',
          targetHandle: 'OUTPUT:flow-elec',
        },
        nodes,
        [],
      ),
    ).toBe(false);
    expect(
      isValidFlowConnection(
        {
          source: 'node-1',
          target: 'node-1'.replace('1', '2'),
          sourceHandle: 'OUTPUT:flow-elec',
          targetHandle: 'INPUT:flow-elec',
        },
        nodes,
        [],
      ),
    ).toBe(true);
    // Duplicate with null handles
    expect(
      isValidFlowConnection(
        { source: 'node-1', target: 'node-2', sourceHandle: null, targetHandle: null },
        nodes,
        [
          {
            id: 'e-null',
            type: 'exchangeEdge',
            source: 'node-1',
            target: 'node-2',
            data: { modelData: {} },
          },
        ],
      ),
    ).toBe(false);
    // Target port has wrong group
    expect(
      isValidFlowConnection(
        {
          source: 'node-2',
          target: 'node-1',
          sourceHandle: null,
          targetHandle: 'OUTPUT:flow-elec',
        },
        nodes,
        [],
      ),
    ).toBe(false);
  });

  it('tracks bounded undo/redo history in useFlowHistory', () => {
    const { result } = renderHook(() => useFlowHistory<number[], number[]>(2));
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.undo({ nodes: [0], edges: [] })).toBeNull();
    expect(result.current.redo({ nodes: [0], edges: [] })).toBeNull();

    act(() => {
      result.current.push({ nodes: [1], edges: [] });
      result.current.push({ nodes: [2], edges: [] });
      result.current.push({ nodes: [3], edges: [] });
    });
    expect(result.current.pastLength).toBe(2);

    let restored: { nodes: number[]; edges: number[] } | null = null;
    act(() => {
      restored = result.current.undo({ nodes: [4], edges: [] });
    });
    expect(restored).toEqual({ nodes: [3], edges: [] });
    expect(result.current.canRedo).toBe(true);

    act(() => {
      restored = result.current.redo({ nodes: [3], edges: [] });
    });
    expect(restored).toEqual({ nodes: [4], edges: [] });

    act(() => {
      result.current.clear();
    });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.futureLength).toBe(0);
  });

  it('computes LR and TB layouts with applyDagreLayout and skips orphan edges', () => {
    const { nodes, edges } = xflowToReactFlow(SAMPLE_XFLOW);
    const orphanEdge = { ...edges[0], id: 'orphan', target: 'non-existent' };
    const laidOutLR = applyDagreLayout(nodes, [...edges, orphanEdge], 'LR');
    expect(laidOutLR[0].position.x).toBeLessThan(laidOutLR[1].position.x);

    const laidOutTB = applyDagreLayout(
      [
        { ...nodes[0], measured: { width: 250, height: 100 } },
        { ...nodes[1], width: undefined, height: undefined },
      ],
      edges,
      'TB',
    );
    expect(laidOutTB[0].position.y).toBeLessThan(laidOutTB[1].position.y);
  });

  it('renders ProcessFlowNode, ExchangeFlowEdge, and FlowCanvas in edit and readOnly modes', async () => {
    const user = userEvent.setup();
    const { nodes, edges } = xflowToReactFlow(SAMPLE_XFLOW);

    // Direct render of ProcessFlowNode (reference + problem + input/output ports)
    const nodeView = render(
      <ReactFlowProvider>
        <ProcessFlowNode
          id={nodes[0].id}
          type='processNode'
          data={{
            ...nodes[0].data,
            hasProblem: true,
            ports: [
              ...nodes[0].data.ports,
              { id: 'INPUT:raw', group: 'groupInput', attrs: { text: { text: 'Coal' } } },
              { id: 'OUTPUT:bare', group: 'groupOutput' },
            ],
          }}
          selected
          dragging={false}
          zIndex={1}
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
          draggable
          selectable
          deletable
        />
        <ProcessFlowNode
          id={nodes[1].id}
          type='processNode'
          data={{
            modelData: { id: 'p-plain', quantitativeReference: '1' },
            ports: [],
          }}
          selected={false}
          dragging={false}
          zIndex={1}
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
          draggable
          selectable
          deletable
        />
        <ProcessFlowNode
          id='p-nonref'
          type='processNode'
          data={{
            modelData: { id: 'p-nonref' },
            ports: [{ id: 'INPUT:qr', group: 'groupInput', data: { quantitativeReference: true } }],
          }}
          selected={false}
          dragging={false}
          zIndex={1}
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
          draggable
          selectable
          deletable
        />
      </ReactFlowProvider>,
    );
    expect(screen.getByText('Electricity generation')).toBeInTheDocument();
    expect(screen.getByText('Electricity')).toBeInTheDocument();
    expect(screen.getByText('Coal')).toBeInTheDocument();
    expect(screen.getByText('OUTPUT:bare')).toBeInTheDocument();
    nodeView.unmount();

    // Direct render of ExchangeFlowEdge (balanced + unbalanced + no-label + reverse detour)
    const [reversePath] = buildExchangeEdgePath({
      sourceX: 500,
      sourceY: 120,
      targetX: 200,
      targetY: 120,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    });
    expect(reversePath).toContain('Q 526 120');

    const edgeView = render(
      <svg>
        <ExchangeFlowEdge
          id='e-bal'
          source='node-1'
          target='node-2'
          sourceX={0}
          sourceY={0}
          targetX={100}
          targetY={50}
          sourcePosition={Position.Right}
          targetPosition={Position.Left}
          selected
          data={edges[0].data}
        />
        <ExchangeFlowEdge
          id='e-unbal'
          source='node-1'
          target='node-2'
          sourceX={0}
          sourceY={0}
          targetX={100}
          targetY={50}
          sourcePosition={Position.Right}
          targetPosition={Position.Left}
          data={{ modelData: { connection: { isBalanced: false } } }}
        />
        <ExchangeFlowEdge
          id='e-plain'
          source='node-1'
          target='node-2'
          sourceX={0}
          sourceY={0}
          targetX={100}
          targetY={50}
          sourcePosition={Position.Right}
          targetPosition={Position.Left}
        />
      </svg>,
    );
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('!')).toBeInTheDocument();
    edgeView.unmount();

    // FlowCanvas interactive & readOnly modes
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const onAutoLayout = vi.fn();
    const onNodeClick = vi.fn();
    const onEdgeClick = vi.fn();

    const canvas = render(
      <AppIntlProvider initialLocale='en-US'>
        <FlowCanvas
          nodes={nodes}
          edges={edges}
          onUndo={onUndo}
          onRedo={onRedo}
          canUndo
          canRedo
          onAutoLayout={onAutoLayout}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          toolbarExtra={<span>Extra tool</span>}
        />
      </AppIntlProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    await user.click(screen.getByRole('button', { name: 'Auto Layout' }));
    await user.click(screen.getByRole('button', { name: 'Zoom To Fit' }));
    await user.click(screen.getByRole('button', { name: 'Trigger node click' }));
    await user.click(screen.getByRole('button', { name: 'Trigger edge click' }));

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onRedo).toHaveBeenCalledTimes(1);
    expect(onAutoLayout).toHaveBeenCalledTimes(1);
    expect(rfMocks.fitView).toHaveBeenCalledTimes(1);
    expect(onNodeClick).toHaveBeenCalledWith(nodes[0]);
    expect(onEdgeClick).toHaveBeenCalledWith(edges[0]);
    expect(
      rfMocks.lastReactFlowProps?.isValidConnection({
        source: 'node-1',
        target: 'node-1',
        sourceHandle: null,
        targetHandle: null,
      }),
    ).toBe(false);

    // Read-only mode hides edit controls
    canvas.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <FlowCanvas nodes={nodes} edges={edges} readOnly />
      </AppIntlProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom To Fit' })).toBeInTheDocument();
  });

  it('fits after a visible resize and keeps manual framing until Zoom To Fit', async () => {
    const resized = new Map<Element, () => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe(el: Element) {
          resized.set(el, this.callback);
        }
        disconnect() {}
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
      cb();
      return 1;
    });
    try {
      const ui = render(
        <AppIntlProvider initialLocale='en-US'>
          <FlowCanvas nodes={[]} edges={[]} readOnly />
        </AppIntlProvider>,
      );
      const host = ui.container.querySelector('[data-slot=flow-canvas]')!;
      const resize = resized.get(host)!;
      rfMocks.fitView.mockClear();
      resize();
      Object.defineProperty(host, 'clientWidth', { value: 390 });
      resize();
      expect(rfMocks.fitView).not.toHaveBeenCalled();
      Object.defineProperty(host, 'clientHeight', { value: 620 });
      const props = rfMocks.lastReactFlowProps!;
      props.onMoveStart(null);
      resize();
      expect(rfMocks.fitView).toHaveBeenCalledWith(props.fitViewOptions);
      expect(props.fitViewOptions.padding).toMatchObject({ left: 16, right: 16 });
      props.onMoveStart(new Event('pointerdown'));
      resize();
      expect(rfMocks.fitView).toHaveBeenCalledTimes(1);
      act(() => screen.getByRole('button', { name: 'Zoom To Fit' }).click());
      resize();
      expect(rfMocks.fitView).toHaveBeenCalledTimes(3);
      ui.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
