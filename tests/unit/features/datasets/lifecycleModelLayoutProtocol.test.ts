import { describe, it, expect, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  calculate: vi.fn(),
  normalize: vi.fn(),
  validate: vi.fn(),
}));
vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'synthetic-only', user: { id: 'synthetic-user' } } },
      }),
    },
    functions: { invoke: (...args: unknown[]) => mocks.invoke(...args) },
  },
}));
vi.mock('@/services/lifeCycleModels/util_calculate', () => ({
  genLifeCycleModelProcesses: (...args: unknown[]) => mocks.calculate(...args),
}));
vi.mock('@/services/lifeCycleModels/ruleVerification', () => ({
  validateLifeCycleModelPlan: (...args: unknown[]) => mocks.validate(...args),
}));
vi.mock('@/services/general/api', () => ({
  getTeamIdByUserId: vi.fn(),
  normalizeLangPayloadForSave: (...args: unknown[]) => mocks.normalize(...args),
  attachLangNormalizationMetadata: vi.fn(),
  buildLangNormalizationMetadata: vi.fn(),
}));
import { updateLifeCycleModel } from '@/services/lifeCycleModels/api';
import {
  captureModelPersistenceBaseline,
  prepareModelGraphPersistence,
} from '@/features/datasets/lifecyclemodels/modelGraphPersistence';

describe('layout-only model save through the real guarded service', () => {
  it('persists a moved hydrated graph without solving or replacing the standard model and results', async () => {
    const metadata = { id: 'model', version: '01.00.000' };
    const stored = {
      nodes: [
        { id: 'node', x: 1, y: 2, data: { id: 'process', version: '01.00.000', index: '0' } },
      ],
      edges: [],
    };
    const hydrated = {
      nodes: [
        {
          ...stored.nodes[0]!,
          width: 320,
          height: 100,
          data: {
            ...stored.nodes[0]!.data,
            label: { baseName: [] },
            targetAmount: 10,
            originalAmount: 2,
            scalingFactor: 5,
          },
        },
      ],
      edges: [],
    };
    const current = { nodes: [{ ...hydrated.nodes[0]!, x: 70, y: 90 }], edges: [] };
    const baseline = captureModelPersistenceBaseline({
      metadata,
      storedGraph: stored,
      hydratedGraph: hydrated,
    });
    const options = prepareModelGraphPersistence({ ...metadata, model: current }, baseline);
    expect(options.layoutOnly).toBe(true);
    const standard = {
      lifeCycleModelDataSet: {
        scientific: 'exact authored quantities',
        processInstance: [{ id: 'process', version: '01.00.000', factor: 5 }],
      },
    };
    const results = [
      { id: 'result', version: '01.00.000', type: 'primary', evidence: 'immutable-result' },
    ];
    const before = JSON.stringify({ standard, results });
    const model = {
      id: 'model',
      version: '01.00.000',
      state_code: 0,
      json_ordered: standard,
      json_tg: { xflow: stored, submodels: results, opaque: 'retain' },
      rule_verification: true,
    };
    let revision = 'a'.repeat(64);
    mocks.calculate.mockImplementation(() => {
      throw new Error('The layout path must not calculate');
    });
    mocks.normalize.mockImplementation(() => {
      throw new Error('The layout path must not rewrite standard JSON');
    });
    mocks.invoke.mockImplementation(async (_name, { body }) => {
      if (body.action === 'inspect')
        return {
          data: {
            ok: true,
            protocol: 'model-bundle.v1',
            status: 'observed',
            modelId: 'model',
            version: '01.00.000',
            snapshot: { model, revision },
          },
        };
      expect(body.action).toBe('save');
      expect(body.expectedRevision).toBe('a'.repeat(64));
      expect(body.plan.processMutations).toEqual([]);
      expect(body.plan.parent.jsonOrdered).toEqual(standard);
      expect(body.plan.parent.jsonTg).toEqual({
        ...model.json_tg,
        xflow: { nodes: [{ ...stored.nodes[0]!, x: 70, y: 90 }], edges: [] },
      });
      model.json_tg = body.plan.parent.jsonTg;
      revision = 'b'.repeat(64);
      return {
        data: {
          ok: true,
          protocol: 'model-bundle.v1',
          status: 'committed',
          operationId: body.operationId,
          modelId: 'model',
          version: '01.00.000',
          revision,
        },
      };
    });
    const result = await updateLifeCycleModel(
      { ...metadata, model: current },
      {
        guardedSave: { revision, layoutOnly: options.layoutOnly },
        persistenceGraph: options.persistenceGraph,
      },
    );
    expect(result).toMatchObject({ ok: true, bundleRevision: 'b'.repeat(64) });
    expect(JSON.stringify({ standard: model.json_ordered, results: model.json_tg.submodels })).toBe(
      before,
    );
    expect(mocks.calculate).not.toHaveBeenCalled();
    expect(mocks.normalize).not.toHaveBeenCalled();
    expect(mocks.validate).not.toHaveBeenCalled();
    expect(mocks.invoke.mock.calls.map(([, options]) => options.body.action)).toEqual([
      'inspect',
      'save',
      'inspect',
    ]);
  });
});
