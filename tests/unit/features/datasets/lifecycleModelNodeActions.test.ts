import { beforeEach, describe, it, expect, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  rows: vi.fn(),
  process: vi.fn(),
  model: vi.fn(),
}));
vi.mock('@/services/users/api', () => ({ getUserId: () => mocks.actor() }));
vi.mock('@/services/processes/api', () => ({
  getProcessDetail: (...args: unknown[]) => mocks.process(...args),
  getProcessesByIdAndVersion: (...args: unknown[]) => mocks.rows(...args),
}));
vi.mock('@/services/general/api', () => ({
  getRefData: (...args: unknown[]) => mocks.model(...args),
}));
import {
  readExactModelProcess,
  resolveModelNodeAction,
} from '@/features/datasets/lifecyclemodels/modelNodeActions';
const reference = { nodeId: 'node', id: 'process', version: '01.00.001' };
const processJson = { processDataSet: { authored: 'exact process' } };
const detail = () => ({
  success: true,
  data: { id: 'process', version: '01.00.001', stateCode: 0, json: processJson },
});
const summary = (extra = {}) => ({
  id: 'process',
  version: '01.00.001',
  userId: 'actor',
  modelId: '',
  ...extra,
});
const model = (extra = {}) => ({
  success: true,
  data: {
    id: 'source-model',
    version: '03.01.023',
    stateCode: 0,
    userId: 'actor',
    json: { lifeCycleModelDataSet: {} },
    ...extra,
  },
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.actor.mockResolvedValue('actor');
  mocks.rows.mockResolvedValue({ success: true, data: [summary()] });
  mocks.process.mockResolvedValue(detail());
  mocks.model.mockResolvedValue(model());
});
describe('exact owner-bound model node actions', () => {
  it('opens a self-owned draft process at its exact version', async () => {
    expect(await resolveModelNodeAction(reference)).toEqual({
      kind: 'process-edit',
      id: 'process',
      version: '01.00.001',
      processJson,
    });
    expect(mocks.rows).toHaveBeenCalledWith([{ id: 'process', version: '01.00.001' }]);
    expect(mocks.process).toHaveBeenCalledWith('process', '01.00.001', { fallbackToLatest: false });
    expect(mocks.model).not.toHaveBeenCalled();
  });
  it.each([{ stateCode: 20 }, { stateCode: 100 }, { stateCode: undefined }])(
    'opens non-draft processes read-only %#',
    async (patch) => {
      mocks.process.mockResolvedValue({ success: true, data: { ...detail().data, ...patch } });
      expect((await resolveModelNodeAction(reference)).kind).toBe('process-view');
    },
  );
  it('does not grant an editor for foreign or unavailable actor identities', async () => {
    mocks.rows.mockResolvedValue({ success: true, data: [summary({ userId: 'other' })] });
    expect((await resolveModelNodeAction(reference)).kind).toBe('process-view');
    mocks.actor.mockRejectedValueOnce(new Error('identity unavailable'));
    expect((await resolveModelNodeAction(reference)).kind).toBe('process-view');
  });
  it('opens the linked source model version only after verifying that exact model owner', async () => {
    mocks.rows.mockResolvedValue({
      success: true,
      data: [summary({ modelId: 'source-model', modelVersion: '03.01.023' })],
    });
    expect(await resolveModelNodeAction(reference)).toEqual({
      kind: 'model-edit',
      id: 'source-model',
      version: '03.01.023',
      processJson,
    });
    expect(mocks.model).toHaveBeenCalledWith(
      'source-model',
      '03.01.023',
      'lifecyclemodels',
      undefined,
      { fallbackToLatest: false, throwOnError: true },
    );
  });
  it('does not promote a self-owned Result into edit authority over a foreign source model', async () => {
    mocks.rows.mockResolvedValue({
      success: true,
      data: [summary({ modelId: 'source-model', modelVersion: '03.01.023' })],
    });
    mocks.model.mockResolvedValue(model({ userId: 'other' }));
    expect((await resolveModelNodeAction(reference)).kind).toBe('model-view');
    mocks.model.mockResolvedValue(model({ userId: undefined }));
    expect((await resolveModelNodeAction(reference)).kind).toBe('model-view');
    mocks.model.mockResolvedValue(model({ stateCode: 20 }));
    expect((await resolveModelNodeAction(reference)).kind).toBe('model-view');
  });
  it('keeps foreign linked Results read-only without attempting owner inspection', async () => {
    mocks.rows.mockResolvedValue({
      success: true,
      data: [summary({ userId: 'foreign', modelId: 'source-model', modelVersion: '03.01.023' })],
    });
    expect((await resolveModelNodeAction(reference)).kind).toBe('model-view');
    expect(mocks.model).not.toHaveBeenCalled();
  });
  it('preserves the legacy model-version fallback without querying any latest version', async () => {
    mocks.rows.mockResolvedValue({ success: true, data: [summary({ modelId: 'source-model' })] });
    mocks.model.mockResolvedValue(model({ version: '01.00.001' }));
    expect((await resolveModelNodeAction(reference)).version).toBe('01.00.001');
    expect(mocks.model.mock.calls[0]![4]).toEqual({ fallbackToLatest: false, throwOnError: true });
  });
  it.each([
    { success: false, data: null },
    { success: true, data: null },
    { success: true, data: { ...detail().data, id: 'other' } },
    { success: true, data: { ...detail().data, version: '99.00.000' } },
    { success: true, data: { ...detail().data, json: {} } },
  ])('rejects unreadable or mismatched process revisions %#', async (response) => {
    mocks.process.mockResolvedValue(response);
    await expect(readExactModelProcess(reference)).rejects.toThrow('Model process unavailable');
  });
  it.each([
    { success: false, data: [] },
    { success: true, data: [] },
    { success: true, data: [summary(), summary()] },
    { success: true, data: [summary({ version: '99.00.000' })] },
  ])('fails closed on missing or ambiguous exact ownership records %#', async (rows) => {
    mocks.rows.mockResolvedValue(rows);
    await expect(resolveModelNodeAction(reference)).rejects.toThrow('ownership unavailable');
  });
  it.each([
    { success: false, data: null },
    { success: true, data: null },
    model({ id: 'other' }),
    model({ version: '99.00.000' }),
    model({ json: {} }),
  ])('rejects absent or mismatched linked models %#', async (response) => {
    mocks.rows.mockResolvedValue({
      success: true,
      data: [summary({ modelId: 'source-model', modelVersion: '03.01.023' })],
    });
    mocks.model.mockResolvedValue(response);
    await expect(resolveModelNodeAction(reference)).rejects.toThrow('Linked model unavailable');
  });
  it('propagates read errors instead of falling back to another entity or revision', async () => {
    mocks.rows.mockRejectedValueOnce(new Error('rows unavailable'));
    await expect(resolveModelNodeAction(reference)).rejects.toThrow('rows unavailable');
    mocks.rows.mockResolvedValue({
      success: true,
      data: [summary({ modelId: 'source-model', modelVersion: '03.01.023' })],
    });
    mocks.model.mockRejectedValueOnce(new Error('protected owner query failed'));
    await expect(resolveModelNodeAction(reference)).rejects.toThrow('protected owner query failed');
  });
});
