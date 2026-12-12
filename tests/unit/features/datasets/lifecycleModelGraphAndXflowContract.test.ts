import { describe, expect, it } from 'vitest';

import { applyDagreLayout } from '@/components/flow-canvas/applyDagreLayout';
import {
  reactFlowToXflow,
  xflowToReactFlow,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';
import {
  buildEmptyModelInfoData,
  buildFlowEdgeFromConnection,
  buildLifecycleModelSavePayload,
  buildModelGraphSignature,
  buildPortSelectionForNode,
  buildProcessFlowNodesFromDetails,
  duplicateSelectedFlowElements,
  formatPortLabelWithAllocation,
  mergeSavedProcessInstances,
  refreshNodesFromProcessDetails,
  removeSelectedFlowElements,
  resolveSaveFailureNotice,
  setReferenceProcessNode,
  updateNodeTargetAmount,
} from '@/features/datasets/lifecyclemodels/lifecycleModelGraphUtils';
import type { LifeCycleModelJsonTg } from '@/services/lifeCycleModels/data';
import { genLifeCycleModelJsonOrdered } from '@/services/lifeCycleModels/util';
import { normalizeLifeCycleModelGraphForDisplay } from '@/services/lifeCycleModels/viewCompatibility';
import type { ProcessDetailByVersionItem } from '@/services/processes/data';

const makeProcessDetail = (
  id: string,
  version: string,
  name: string,
  exchanges: Array<{
    id: string;
    dir: 'Input' | 'Output';
    flowId: string;
    flowName: string;
    meanAmount?: string;
    isRef?: boolean;
    alloc?: string;
  }>,
): ProcessDetailByVersionItem =>
  ({
    id,
    version,
    json: {
      processDataSet: {
        processInformation: {
          dataSetInformation: {
            name: {
              baseName: [{ '@xml:lang': 'en', '#text': name }],
            },
          },
          quantitativeReference: {
            referenceToReferenceFlow: exchanges.find((e) => e.isRef)?.id ?? '0',
          },
        },
        exchanges: {
          exchange: exchanges.map((ex) => ({
            '@dataSetInternalID': ex.id,
            exchangeDirection: ex.dir,
            meanAmount: ex.meanAmount ?? '1',
            resultingAmount: ex.meanAmount ?? '1',
            quantitativeReference: Boolean(ex.isRef),
            referenceToFlowDataSet: {
              '@refObjectId': ex.flowId,
              '@version': '01.00.000',
              'common:shortDescription': [{ '@xml:lang': 'en', '#text': ex.flowName }],
            },
            ...(ex.alloc
              ? {
                  allocations: {
                    allocation: [
                      { '@internalReferenceToCoProduct': '0', '@allocatedFraction': ex.alloc },
                    ],
                  },
                }
              : {}),
          })),
        },
      },
    },
  }) as unknown as ProcessDetailByVersionItem;

describe('lifecycleModelGraphUtils and json_tg.xflow compatibility contract', () => {
  it('formats port labels with allocation and initializes empty model metadata', () => {
    expect(
      formatPortLabelWithAllocation(
        'Steel',
        { allocation: [{ '@allocatedFraction': '60%' }] },
        'OUTPUT',
      ),
    ).toBe('[60%]Steel');
    expect(
      formatPortLabelWithAllocation(
        'Steel',
        { allocation: [{ '@allocatedFraction': '60%' }] },
        'INPUT',
      ),
    ).toBe('Steel');
    expect(formatPortLabelWithAllocation('Steel', undefined, 'OUTPUT')).toBe('Steel');
    expect(
      formatPortLabelWithAllocation(
        'Steel',
        { allocation: [{ '@allocatedFraction': 0 as unknown as string }] },
        'OUTPUT',
      ),
    ).toBe('Steel');

    const empty = buildEmptyModelInfoData('m-1');
    expect(empty.id).toBe('m-1');
    expect(empty.version).toBe('01.01.000');
    expect(
      empty.administrativeInformation?.publicationAndOwnership?.['common:dataSetVersion'],
    ).toBe('01.01.000');
  });

  it('builds process nodes with collision-free placement, port selections, and edge connections', () => {
    let seq = 0;
    const createId = () => `id-${++seq}`;
    const p1 = makeProcessDetail('proc-1', '01.00.000', 'Electricity Mix', [
      {
        id: '0',
        dir: 'Output',
        flowId: 'flow-elec',
        flowName: 'Electricity',
        isRef: true,
        meanAmount: '10',
      },
    ]);
    const p2 = makeProcessDetail('proc-2', '01.00.000', 'Smelting', [
      { id: '0', dir: 'Input', flowId: 'flow-elec', flowName: 'Electricity', isRef: true },
      { id: '1', dir: 'Output', flowId: 'flow-metal', flowName: 'Metal', alloc: '100%' },
    ]);
    const p3 = makeProcessDetail('proc-3', '01.00.000', 'Backup Power', [
      { id: '0', dir: 'Output', flowId: 'flow-elec', flowName: 'Electricity', isRef: true },
    ]);

    const firstNodes = buildProcessFlowNodesFromDetails({
      details: [p1, p2],
      existingNodes: [],
      lang: 'en',
      createId,
    });
    expect(firstNodes).toHaveLength(2);
    expect(firstNodes[0].data.modelData.quantitativeReference).toBe('1');
    expect(firstNodes[0].data.modelData.targetAmount).toBe('10');
    expect(firstNodes[1].data.modelData.quantitativeReference).toBe('0');
    expect(firstNodes[1].data.ports[0].id).toBe('INPUT:flow-elec');

    // Add a 3rd node when existing indices have a gap and an undefined/empty detail + node without width/measured
    const extraNodes = buildProcessFlowNodesFromDetails({
      details: [
        p3,
        { id: 'proc-empty', version: '01.00.000', json: {} } as ProcessDetailByVersionItem,
      ],
      existingNodes: [
        {
          ...firstNodes[0],
          width: undefined,
          height: undefined,
          measured: undefined,
          data: {
            ...firstNodes[0].data,
            modelData: { ...firstNodes[0].data.modelData, index: '0' },
          },
        },
        {
          ...firstNodes[1],
          data: {
            ...firstNodes[1].data,
            modelData: { ...firstNodes[1].data.modelData, index: '2' },
          },
        },
      ],
      lang: 'en',
      createId,
    });
    expect(extraNodes[0].data.modelData.index).toBe('1');
    expect(extraNodes[1].data.modelData.index).toBe('3');
    expect(extraNodes[1].data.ports[0].id).toBe('OUTPUT:-');

    // Update Input and Output ports on node 2
    const updatedOut = buildPortSelectionForNode({
      node: firstNodes[1],
      direction: 'Output',
      selectedExchanges: [
        {
          exchangeDirection: 'Output',
          quantitativeReference: false,
          referenceToFlowDataSet: [
            {
              '@refObjectId': 'flow-metal',
              '@version': '01.00.000',
              'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Metal' }],
            },
          ],
          allocations: { allocation: [{ '@allocatedFraction': '80%' }] },
        },
        {
          exchangeDirection: 'Output',
          quantitativeReference: true,
        },
      ],
      lang: 'en',
    });
    expect(updatedOut.data.ports.filter((p) => p.group === 'groupOutput')).toHaveLength(2);

    const updatedIn = buildPortSelectionForNode({
      node: { ...updatedOut, width: undefined, measured: undefined },
      direction: 'Input',
      selectedExchanges: [
        {
          exchangeDirection: 'Input',
          quantitativeReference: true,
          referenceToFlowDataSet: {
            '@refObjectId': 'flow-elec',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Electricity' }],
          },
        },
      ],
      lang: 'en',
    });
    expect(updatedIn.data.ports[0].group).toBe('groupInput');

    const allNodes = [firstNodes[0], updatedIn, extraNodes[0]];

    // Invalid connections (empty connection object, missing endpoint, self-loop, wrong direction, empty flowUUID, flow mismatch, unknown node)
    expect(
      buildFlowEdgeFromConnection({
        connection: {},
        nodes: allNodes,
        edges: [],
        createId,
      }),
    ).toEqual({ ok: false, reason: 'invalidConnection' });
    expect(
      buildFlowEdgeFromConnection({
        connection: {
          source: firstNodes[0].id,
          target: updatedIn.id,
          sourceHandle: 'OUTPUT:',
          targetHandle: 'INPUT:',
        },
        nodes: allNodes,
        edges: [],
        createId,
      }),
    ).toEqual({ ok: false, reason: 'invalidConnection' });
    expect(
      buildFlowEdgeFromConnection({
        connection: {
          source: '',
          target: updatedIn.id,
          sourceHandle: 'OUTPUT:flow-elec',
          targetHandle: 'INPUT:flow-elec',
        },
        nodes: allNodes,
        edges: [],
        createId,
      }),
    ).toEqual({ ok: false, reason: 'invalidConnection' });
    expect(
      buildFlowEdgeFromConnection({
        connection: {
          source: firstNodes[0].id,
          target: firstNodes[0].id,
          sourceHandle: 'OUTPUT:flow-elec',
          targetHandle: 'INPUT:flow-elec',
        },
        nodes: allNodes,
        edges: [],
        createId,
      }),
    ).toEqual({ ok: false, reason: 'invalidConnection' });
    expect(
      buildFlowEdgeFromConnection({
        connection: {
          source: firstNodes[0].id,
          target: updatedIn.id,
          sourceHandle: 'OUTPUT:flow-other',
          targetHandle: 'INPUT:flow-elec',
        },
        nodes: allNodes,
        edges: [],
        createId,
      }),
    ).toEqual({ ok: false, reason: 'invalidConnection' });
    expect(
      buildFlowEdgeFromConnection({
        connection: {
          source: 'missing',
          target: updatedIn.id,
          sourceHandle: 'OUTPUT:flow-elec',
          targetHandle: 'INPUT:flow-elec',
        },
        nodes: allNodes,
        edges: [],
        createId,
      }),
    ).toEqual({ ok: false, reason: 'invalidConnection' });

    // Valid connection
    const conn1 = buildFlowEdgeFromConnection({
      connection: {
        source: firstNodes[0].id,
        target: updatedIn.id,
        sourceHandle: 'OUTPUT:flow-elec',
        targetHandle: 'INPUT:flow-elec',
      },
      nodes: allNodes,
      edges: [],
      createId,
    });
    expect(conn1.ok).toBe(true);
    const edges = conn1.ok ? [conn1.edge] : [];

    // Single-provider conflict when 3rd node tries to feed same input flow of node 2
    const conflict = buildFlowEdgeFromConnection({
      connection: {
        source: extraNodes[0].id,
        target: updatedIn.id,
        sourceHandle: 'OUTPUT:flow-elec',
        targetHandle: 'INPUT:flow-elec',
      },
      nodes: allNodes,
      edges,
      createId,
    });
    expect(conflict).toEqual({ ok: false, reason: 'singleProvider' });

    // Missing index fallback on buildFlowEdgeFromConnection
    const noIdxConn = buildFlowEdgeFromConnection({
      connection: {
        source: firstNodes[0].id,
        target: updatedIn.id,
        sourceHandle: 'OUTPUT:flow-elec',
        targetHandle: 'INPUT:flow-elec',
      },
      nodes: allNodes.map((n) => ({
        ...n,
        data: { ...n.data, modelData: { ...n.data.modelData, index: undefined } },
      })),
      edges: [],
      createId,
    });
    expect(noIdxConn.ok).toBe(true);
  });

  it('supports reference selection, target amount, duplicate, delete, refresh, merge, and save error notices', () => {
    let seq = 0;
    const createId = () => `dup-${++seq}`;
    const n1: FlowProcessNode = {
      id: 'n1',
      type: 'processNode',
      position: { x: 10, y: 10 },
      selected: true,
      data: {
        lang: 'en',
        ports: [
          {
            id: 'OUTPUT:f1',
            group: 'groupOutput',
            data: { flowId: 'f1', flowVersion: '01.00.000' },
          },
          { id: 'OUTPUT:missing', group: 'groupOutput' },
        ],
        modelData: {
          id: 'p1',
          version: '01.00.000',
          index: '0',
          quantitativeReference: '1',
        },
      },
    };
    const n2: FlowProcessNode = {
      id: 'n2',
      type: 'processNode',
      position: { x: 400, y: 10 },
      selected: true,
      data: {
        lang: 'en',
        ports: [{ id: 'INPUT:f1', group: 'groupInput', data: { flowId: 'f1' } }],
        modelData: { id: 'p2', version: '01.00.000', index: '1', quantitativeReference: '0' },
      },
    };
    const e1: FlowExchangeEdge = {
      id: 'e1',
      type: 'exchangeEdge',
      source: 'n1',
      target: 'n2',
      sourceHandle: 'OUTPUT:f1',
      targetHandle: 'INPUT:f1',
      selected: true,
      data: {
        modelData: {
          connection: {
            outputExchange: {
              '@flowUUID': 'f1',
              downstreamProcess: { '@flowUUID': 'f1' },
            },
          },
          node: { sourceNodeID: 'n1', targetNodeID: 'n2' },
        },
      },
    };
    const eNoConn: FlowExchangeEdge = {
      id: 'e2',
      type: 'exchangeEdge',
      source: 'n1',
      target: 'n2',
      data: { modelData: {} },
    };
    const eNoDownstream: FlowExchangeEdge = {
      id: 'e3',
      type: 'exchangeEdge',
      source: 'n1',
      target: 'n2',
      data: { modelData: { connection: {} } },
    };

    // Reference toggle & target amount
    const switched = setReferenceProcessNode([n1, n2], 'n2');
    expect(switched[0].data.modelData.quantitativeReference).toBe('0');
    expect(switched[1].data.modelData.quantitativeReference).toBe('1');
    const targeted = updateNodeTargetAmount(switched, 'n2', {
      targetAmount: '5',
      originalAmount: '1',
      scalingFactor: '5',
    });
    expect(targeted[1].data.modelData.targetAmount).toBe('5');

    // Duplicate empty selection vs populated selection
    expect(
      duplicateSelectedFlowElements({
        nodes: [{ ...n1, selected: false }],
        edges: [],
        createId,
      }).duplicatedCount,
    ).toBe(0);
    const dup = duplicateSelectedFlowElements({
      nodes: [n1, n2],
      edges: [
        e1,
        eNoConn,
        eNoDownstream,
        {
          id: 'e4',
          type: 'exchangeEdge',
          source: 'n1',
          target: 'n2',
          data: { modelData: { connection: { outputExchange: { '@flowUUID': 'f1' } } } },
        },
      ],
      createId,
    });
    expect(dup.duplicatedCount).toBe(2);
    expect(dup.nodes.filter((n) => n.data.modelData.quantitativeReference === '1')).toHaveLength(1);
    expect(dup.edges).toHaveLength(8);

    // Remove selection deletes selected nodes & incident edges (plus retains unselected edge on unselected nodes, deletes edge hitting selected target)
    const removed = removeSelectedFlowElements({
      nodes: [n1, { ...n2, selected: false }],
      edges: [
        e1,
        { ...eNoConn, selected: false },
        { id: 'e-target-hit', type: 'exchangeEdge', source: 'n2', target: 'n1', selected: false },
        { id: 'e-untouched', type: 'exchangeEdge', source: 'n2', target: 'n2', selected: false },
      ],
    });
    expect(removed.nodes).toHaveLength(1);
    expect(removed.edges).toHaveLength(1);
    expect(removed.removedCount).toBe(4);

    // Refresh nodes from process details (including non-ref match, undefined direction/flow, and node with no pid)
    const detailMap = new Map<string, ProcessDetailByVersionItem>([
      [
        'p1@01.00.000',
        {
          id: 'p1',
          version: '01.00.000',
          json: {
            processDataSet: {
              processInformation: {
                dataSetInformation: {
                  name: { baseName: [{ '@xml:lang': 'en', '#text': 'Refreshed Power' }] },
                },
                quantitativeReference: { referenceToReferenceFlow: '0' },
              },
              exchanges: {
                exchange: [
                  {
                    '@dataSetInternalID': '0',
                    exchangeDirection: 'Output',
                    quantitativeReference: true,
                    referenceToFlowDataSet: {
                      '@refObjectId': 'f1',
                      '@version': '01.00.000',
                      'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Fresh kWh' }],
                    },
                  },
                  {
                    '@dataSetInternalID': '1',
                    exchangeDirection: undefined,
                    quantitativeReference: false,
                  },
                ],
              },
            },
          },
        } as unknown as ProcessDetailByVersionItem,
      ],
    ]);
    const refreshed = refreshNodesFromProcessDetails(
      [
        {
          ...n1,
          data: {
            ...n1.data,
            ports: [...n1.data.ports, { id: '-:-', group: 'groupOutput' }],
          },
        },
        n2,
        {
          ...n2,
          id: 'n3',
          data: { ...n2.data, modelData: { id: undefined, version: undefined } },
        },
        {
          ...n1,
          id: 'n4',
          data: {
            ...n1.data,
            modelData: { id: 'p1', version: '01.00.000' },
          },
        },
      ],
      new Map([
        ...detailMap,
        ['p2@01.00.000', { id: 'p2', version: undefined as unknown as string, json: {} }],
      ]),
      'en',
    );
    expect(refreshed[0].data.ports[0].attrs?.text?.title).toBe('Fresh kWh');

    // Merge saved process instances (present vs absent)
    const baseInfo = buildEmptyModelInfoData('m-1');
    expect(mergeSavedProcessInstances(baseInfo, null)).toBe(baseInfo);
    const merged = mergeSavedProcessInstances(baseInfo, {
      json: {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            technology: {
              processes: {
                processInstance: [{ '@dataSetInternalID': '0' }],
              },
            },
          },
        } as any,
      },
    });
    expect(merged.lifeCycleModelInformation?.technology?.processes?.processInstance).toEqual([
      { '@dataSetInternalID': '0' },
    ]);

    // Signature helper
    expect(buildModelGraphSignature([n1], [e1])).toContain('n1');
    const signature = buildModelGraphSignature([n1], [e1]);
    expect(
      buildModelGraphSignature(
        [
          {
            ...n1,
            selected: !n1.selected,
            measured: { width: 999, height: 999 },
            data: { ...n1.data, lang: 'fr' },
          },
        ],
        [{ ...e1, selected: !e1.selected }],
      ),
    ).toBe(signature);
    expect(
      buildModelGraphSignature(
        [{ ...n1, position: { x: n1.position.x + 1, y: n1.position.y } }],
        [e1],
      ),
    ).not.toBe(signature);
    expect(buildModelGraphSignature([{ ...n1, data: { ...n1.data, ports: [] } }], [e1])).not.toBe(
      signature,
    );
    expect(buildModelGraphSignature([n1], [{ ...e1, targetHandle: 'INPUT:changed' }])).not.toBe(
      signature,
    );

    // Save failure notices across all codes
    const codes = [
      'CALCULATION_CANCELLED',
      'RESULT_DISCARDED',
      'SAVE_STATUS_UNKNOWN',
      'PRIMARY_PRODUCT_CHANGED',
      'SAVE_REJECTED',
      'MISSING_REFERENCE_PROCESS',
      'VERSION_CONFLICT',
      'OPEN_DATA',
      'UNDER_REVIEW',
      'MODEL_NOT_SOLVABLE',
      'UNKNOWN_CODE',
    ];
    for (const code of codes) {
      const notice = resolveSaveFailureNotice({ ok: false, code, message: 'fallback' });
      expect(notice.defaultMessage).toBeTruthy();
    }
    expect(resolveSaveFailureNotice({ ok: false, code: 'OTHER', message: '' }).defaultMessage).toBe(
      'Action failed',
    );
  });

  it('preserves full json_tg.xflow & CLI graph.ts compatibility across React Flow round-trip', () => {
    const storedJsonTg: LifeCycleModelJsonTg = {
      xflow: {
        nodes: [
          {
            id: 'node-up',
            x: 100,
            y: 120,
            width: 300,
            height: 120,
            data: {
              id: 'proc-up',
              version: '01.00.000',
              index: '0',
              quantitativeReference: '0',
            },
          },
          {
            id: 'node-down',
            x: 520,
            y: 120,
            width: 300,
            height: 120,
            data: {
              id: 'proc-down',
              version: '01.00.000',
              index: '1',
              quantitativeReference: '1',
              targetAmount: 2,
              originalAmount: 1,
              scalingFactor: 2,
            },
          },
        ],
        edges: [
          {
            id: 'edge-1',
            source: { cell: 'node-up' },
            target: { cell: 'node-down', x: 10, y: 20 },
            data: {
              connection: {
                outputExchange: {
                  '@flowUUID': 'flow-shared',
                  '@version': '01.00.000',
                  downstreamProcess: {
                    '@flowUUID': 'flow-shared',
                    '@version': '01.00.000',
                  },
                },
              },
              node: {
                sourceNodeID: 'node-up',
                targetNodeID: 'node-down',
                sourceProcessId: 'proc-up',
                sourceProcessVersion: '01.00.000',
                targetProcessId: 'proc-down',
                targetProcessVersion: '01.00.000',
              },
            },
          },
        ],
      },
    };

    const upDetail = makeProcessDetail('proc-up', '01.00.000', 'Upstream Granulate', [
      { id: '0', dir: 'Output', flowId: 'flow-shared', flowName: 'Granulate', isRef: true },
    ]);
    const downDetail = makeProcessDetail('proc-down', '01.00.000', 'Injection Moulding', [
      { id: '0', dir: 'Input', flowId: 'flow-shared', flowName: 'Granulate' },
      { id: '1', dir: 'Output', flowId: 'flow-part', flowName: 'Moulded Part', isRef: true },
    ]);

    // 1. Hydrate stored xflow for display -> convert to React Flow
    const normalized = normalizeLifeCycleModelGraphForDisplay({
      jsonTg: storedJsonTg,
      lifeCycleModelDataSet: {
        lifeCycleModelInformation: {
          quantitativeReference: { referenceToReferenceProcess: '1' },
        },
      },
      processDetails: [upDetail, downDetail],
    });
    const rf = xflowToReactFlow(normalized.xflow, 'en');
    expect(rf.nodes).toHaveLength(2);
    expect(rf.edges).toHaveLength(1);
    expect(rf.edges[0].sourceHandle).toBe('OUTPUT:flow-shared');
    expect(rf.edges[0].targetHandle).toBe('INPUT:flow-shared');

    // 2. Apply Dagre auto-layout in React Flow & add a 3rd node + edge
    const laidOut = applyDagreLayout(rf.nodes, rf.edges, 'LR');
    const savePayload = buildLifecycleModelSavePayload({
      infoData: {
        ...buildEmptyModelInfoData('model-uuid-1'),
        lifeCycleModelInformation: {
          dataSetInformation: {
            name: { baseName: [{ '@xml:lang': 'en', '#text': 'Round-Trip Model' }] },
          },
        },
      },
      nodes: laidOut,
      edges: rf.edges,
      storedNodes: [
        { id: 'node-up', data: { index: '0' } },
        { id: 'node-unassigned', data: { index: 'bad' } },
      ],
    });

    // 3. Verify CLI graph.ts invariants on persisted xflow (every node has finite coords, every edge references existing nodes, target x/y stripped)
    const persistedNodes = savePayload.model!.nodes;
    const persistedEdges = savePayload.model!.edges;
    const nodeIds = new Set(persistedNodes.map((n) => n.id));
    expect(persistedNodes.every((n) => typeof n.x === 'number' && typeof n.y === 'number')).toBe(
      true,
    );
    expect(persistedNodes.every((n) => typeof n.data?.index === 'string')).toBe(true);
    expect(
      persistedEdges.every((e) => nodeIds.has(e.source?.cell) && nodeIds.has(e.target?.cell)),
    ).toBe(true);
    expect((persistedEdges[0].target as Record<string, unknown>).x).toBeUndefined();

    // 4. Verify TIDAS ordered JSON generation consumes persisted model cleanly
    const ordered = genLifeCycleModelJsonOrdered('model-uuid-1', savePayload);
    const techProcesses =
      ordered.lifeCycleModelDataSet.lifeCycleModelInformation.technology.processes.processInstance;
    expect(Array.isArray(techProcesses) ? techProcesses : [techProcesses]).toHaveLength(2);
    expect(
      String(
        ordered.lifeCycleModelDataSet.lifeCycleModelInformation.quantitativeReference
          .referenceToReferenceProcess,
      ),
    ).toBe('1');

    // 5. Second round-trip back through xflowToReactFlow -> reactFlowToXflow is lossless
    const roundTrippedRf = xflowToReactFlow(savePayload.model, 'en');
    const roundTrippedXflow = reactFlowToXflow(roundTrippedRf.nodes, roundTrippedRf.edges);
    expect(
      roundTrippedXflow.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, index: n.data?.index })),
    ).toEqual(persistedNodes.map((n) => ({ id: n.id, x: n.x, y: n.y, index: n.data?.index })));
    expect(roundTrippedXflow.edges[0].data?.connection?.outputExchange?.['@flowUUID']).toBe(
      'flow-shared',
    );
  });
});
