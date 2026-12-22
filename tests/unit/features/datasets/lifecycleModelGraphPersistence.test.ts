import { describe, it, expect } from 'vitest';
import {
  captureModelPersistenceBaseline,
  prepareModelGraphPersistence,
  reconcileHydratedModelGraphForPersistence,
  withoutModelLayout,
} from '@/features/datasets/lifecyclemodels/modelGraphPersistence';
import type {
  LifeCycleModelEditorFormState,
  LifeCycleModelGraphData,
} from '@/services/lifeCycleModels/data';

const metadata = {
  id: 'model',
  version: '01.00.000',
  lifeCycleModelInformation: {
    dataSetInformation: { name: { baseName: [{ '@xml:lang': 'en', '#text': 'Authored model' }] } },
  },
} as LifeCycleModelEditorFormState;
const stored: LifeCycleModelGraphData = {
  nodes: [
    {
      id: 'node',
      x: 12.25,
      y: 8.75,
      data: { id: 'process', version: '01.00.000', index: '0', legacy: { marker: 'keep' } },
    },
  ],
  edges: [],
};
const hydrated: LifeCycleModelGraphData = {
  nodes: [
    {
      id: 'node',
      x: 12,
      y: 9,
      width: 320,
      height: 100,
      data: {
        ...stored.nodes[0]!.data,
        label: { baseName: [{ '@xml:lang': 'en', '#text': 'Display name' }] },
        quantitativeReference: '1',
        originalAmount: 2,
        targetAmount: 6,
        scalingFactor: 3,
      },
      ports: {
        items: [{ id: 'OUTPUT:flow', group: 'groupOutput', data: { flowVersion: '01.00.000' } }],
      },
    },
  ],
  edges: [],
};
function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}
function baseline() {
  return captureModelPersistenceBaseline({
    metadata,
    storedGraph: stored,
    hydratedGraph: hydrated,
  });
}

describe('model graph persistence after hydration', () => {
  it('restores every unchanged display patch while saving only authored geometry', () => {
    const current = copy(hydrated);
    current.nodes[0]!.x = 70;
    current.nodes[0]!.y = 90;
    const result = prepareModelGraphPersistence({ ...metadata, model: current }, baseline());
    expect(result).toEqual({
      layoutOnly: true,
      persistenceGraph: { nodes: [{ ...stored.nodes[0], x: 70, y: 90 }], edges: [] },
    });
    expect(stored.nodes[0]!.data).not.toHaveProperty('targetAmount');
    expect(current.nodes[0]!.data).toHaveProperty('targetAmount', 6);
  });
  it('does not promote hydration or round stored coordinates on a no-op save', () => {
    const result = prepareModelGraphPersistence({ ...metadata, model: copy(hydrated) }, baseline());
    expect(result).toEqual({ layoutOnly: false, persistenceGraph: stored });
  });
  it.each(['targetAmount', 'originalAmount', 'scalingFactor', 'version', 'quantitativeReference'])(
    'treats an authored %s change as scientific data and preserves it',
    (field) => {
      const current = copy(hydrated);
      current.nodes[0]!.data![field] = field === 'version' ? '02.00.000' : '9';
      const result = prepareModelGraphPersistence({ ...metadata, model: current }, baseline());
      expect(result.layoutOnly).toBe(false);
      expect(result.persistenceGraph.nodes[0]!.data![field]).toBe(current.nodes[0]!.data![field]);
      expect(result.persistenceGraph.nodes[0]!.data).not.toHaveProperty('label');
    },
  );
  it('does not classify metadata, ports, connections or node removal as pure layout', () => {
    expect(
      prepareModelGraphPersistence(
        { ...metadata, version: '02.00.000', model: hydrated },
        baseline(),
      ).layoutOnly,
    ).toBe(false);
    const ports = copy(hydrated);
    ports.nodes[0]!.ports!.items = [];
    expect(prepareModelGraphPersistence({ ...metadata, model: ports }, baseline()).layoutOnly).toBe(
      false,
    );
    const edge = {
      id: 'edge',
      source: { cell: 'node', port: 'OUTPUT:flow' },
      target: { cell: 'other', port: 'INPUT:flow' },
      data: { connection: { outputExchange: { '@flowUUID': 'flow', '@version': '01.00.000' } } },
    };
    const connections = { ...copy(hydrated), edges: [edge] };
    expect(
      prepareModelGraphPersistence({ ...metadata, model: connections }, baseline()).layoutOnly,
    ).toBe(false);
    expect(
      prepareModelGraphPersistence({ ...metadata, model: { nodes: [], edges: [] } }, baseline())
        .layoutOnly,
    ).toBe(false);
  });
  it('isolates its saved baseline and leaves unknown new graphs untouched', () => {
    const initial = copy(stored),
      view = copy(hydrated),
      info = copy(metadata);
    const captured = captureModelPersistenceBaseline({
      metadata: info,
      storedGraph: initial,
      hydratedGraph: view,
    });
    initial.nodes[0]!.data!.legacy = { marker: 'changed' };
    view.nodes[0]!.x = 999;
    info.id = 'other';
    expect(captured).toMatchObject({
      metadata: { id: 'model' },
      storedGraph: stored,
      hydratedGraph: hydrated,
    });
    expect(prepareModelGraphPersistence({ ...metadata, model: hydrated }, null)).toEqual({
      layoutOnly: false,
      persistenceGraph: hydrated,
    });
    expect(prepareModelGraphPersistence(metadata, null)).toEqual({
      layoutOnly: false,
      persistenceGraph: { nodes: [], edges: [] },
    });
  });
  it('excludes only node geometry and edge routing from scientific comparison', () => {
    const a = {
      ...metadata,
      model: {
        nodes: [
          {
            id: 'n',
            x: 1,
            y: 2,
            width: 3,
            height: 4,
            angle: 5,
            position: { x: 1, y: 2 },
            size: { width: 3, height: 4 },
            data: { targetAmount: 7 },
          },
        ],
        edges: [
          { id: 'e', vertices: [{ x: 1, y: 1 }], source: { cell: 'n' }, target: { cell: 'n' } },
        ],
      },
    };
    const b = copy(a);
    Object.assign(b.model.nodes[0]!, {
      x: 20,
      y: 30,
      width: 10,
      height: 40,
      angle: 90,
      position: { x: 20, y: 30 },
      size: { width: 10, height: 40 },
    });
    b.model.edges[0]!.vertices = [];
    expect(withoutModelLayout(a)).toBe(withoutModelLayout(b));
    b.model.nodes[0]!.data.targetAmount = 99;
    expect(withoutModelLayout(a)).not.toBe(withoutModelLayout(b));
    expect(withoutModelLayout({})).toBe('{"model":{}}');
  });
  it('sanitizes transient selected flags and edge target coordinates without changing identifiers', () => {
    const graph: LifeCycleModelGraphData = {
      nodes: [{ id: 'n', selected: true }],
      edges: [
        { id: 'e', selected: true, source: { cell: 'n' }, target: { cell: 'n', x: 9, y: 7 } },
        { id: 'loose', selected: true },
      ],
    };
    const result = captureModelPersistenceBaseline({
      metadata: {},
      storedGraph: graph,
      hydratedGraph: graph,
    });
    expect(result.storedGraph).toEqual({
      nodes: [{ id: 'n' }],
      edges: [{ id: 'e', source: { cell: 'n' }, target: { cell: 'n' } }, { id: 'loose' }],
    });
  });
  it('reconciles object patches while retaining genuine deletions and treating edited arrays atomically', () => {
    const original: any = {
      nodes: [{ id: 'n', data: { value: 'legacy', removed: 'keep', array: [1] } }],
      edges: [],
    };
    const view: any = {
      nodes: [
        {
          id: 'n',
          data: { value: { display: 1 }, removed: 'display', array: [1, 2], temporary: true },
        },
      ],
      edges: [],
    };
    const current: any = {
      nodes: [{ id: 'n', data: { value: { display: 1, author: 2 }, array: [3], temporary: true } }],
      edges: [],
    };
    const result = reconcileHydratedModelGraphForPersistence(current, {
      storedGraph: original,
      hydratedGraph: view,
    });
    expect(result.nodes[0]!.data).toEqual({ value: { author: 2 }, array: [3] });
  });
  it('restores matched edges and preserves added identities, including index fallback for idless records', () => {
    const original: LifeCycleModelGraphData = {
      nodes: [{ data: { legacy: 'stored' } }],
      edges: [{ data: { value: 1 } }],
    };
    const view: LifeCycleModelGraphData = {
      nodes: [{ data: { legacy: 'display', extra: 1 } }],
      edges: [{ data: { value: 2, temporary: 1 } }],
    };
    const current: LifeCycleModelGraphData = {
      nodes: [{ data: { legacy: 'display', extra: 1 } }, { data: { added: true } }, { id: 'new' }],
      edges: [{ data: { value: 2, temporary: 1 } }, { id: 'new-edge' }, {}],
    };
    const result = reconcileHydratedModelGraphForPersistence(current, {
      storedGraph: original,
      hydratedGraph: view,
    });
    expect(result).toEqual({
      nodes: [{ data: { legacy: 'stored' } }, { data: { added: true } }, { id: 'new' }],
      edges: [{ data: { value: 1 } }, { id: 'new-edge' }, {}],
    });
    const named: LifeCycleModelGraphData = {
      nodes: [{ id: 'n' }],
      edges: [{ id: 'edge', data: { value: 1 } }],
    };
    const namedView: LifeCycleModelGraphData = {
      nodes: [{ id: 'n' }],
      edges: [{ id: 'edge', data: { value: 2 } }],
    };
    expect(
      reconcileHydratedModelGraphForPersistence(namedView, {
        storedGraph: named,
        hydratedGraph: namedView,
      }),
    ).toEqual(named);
  });
  it('treats JSONB key reordering as equal while keeping array ordering scientific', () => {
    const graph: LifeCycleModelGraphData = {
      nodes: [
        {
          id: 'n',
          x: 1,
          y: 2,
          data: {
            id: 'process',
            version: '01.00.000',
            index: '0',
            nested: { a: 1, b: 2 },
            list: [1, 2],
          },
        },
      ],
      edges: [],
    };
    const reordered: LifeCycleModelGraphData = {
      nodes: [
        {
          data: {
            list: [1, 2],
            nested: { b: 2, a: 1 },
            index: '0',
            version: '01.00.000',
            id: 'process',
          },
          y: 2,
          x: 1,
          id: 'n',
        },
      ],
      edges: [],
    };
    const info = { id: 'model', version: '01.00.000' };
    const saved = captureModelPersistenceBaseline({
      metadata: { version: '01.00.000', id: 'model' },
      storedGraph: graph,
      hydratedGraph: graph,
    });
    expect(prepareModelGraphPersistence({ ...info, model: reordered }, saved).layoutOnly).toBe(
      false,
    );
    reordered.nodes[0]!.x = 99;
    expect(prepareModelGraphPersistence({ ...info, model: reordered }, saved).layoutOnly).toBe(
      true,
    );
    reordered.nodes[0]!.data!.list = [2, 1];
    expect(prepareModelGraphPersistence({ ...info, model: reordered }, saved).layoutOnly).toBe(
      false,
    );
  });
});
