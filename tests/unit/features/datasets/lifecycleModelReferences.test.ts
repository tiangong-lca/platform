import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  model: vi.fn(),
  refresh: vi.fn(),
  process: vi.fn(),
  references: vi.fn(),
  versions: vi.fn(),
  sdk: vi.fn(),
  normalize: vi.fn(),
}));
vi.mock('@/services/lifeCycleModels/api', () => ({
  getLifeCycleModelDetail: (...args: unknown[]) => mocks.model(...args),
  refreshLifeCycleModelRuleVerification: (...args: unknown[]) => mocks.refresh(...args),
}));
vi.mock('@/services/processes/api', () => ({
  getProcessDetail: (...args: unknown[]) => mocks.process(...args),
}));
vi.mock('@/pages/Processes/sdkValidation', () => ({
  normalizeProcessSdkValidationDetails: (...args: unknown[]) => mocks.normalize(...args),
}));
vi.mock('@/pages/Utils/review', async (original) => ({
  ...(await original<typeof import('@/pages/Utils/review')>()),
  checkReferences: (...args: unknown[]) => mocks.references(...args),
  checkVersions: (...args: unknown[]) => mocks.versions(...args),
  validateDatasetWithSdk: (...args: unknown[]) => mocks.sdk(...args),
}));
import {
  validateModelReferences,
  prepareModelReview,
  resolveModelReviewRefreshMessageId,
} from '@/features/datasets/lifecyclemodels/validateModelReferences';
import { validationReferenceKey } from '@/pages/Utils/review';
const rootRef = {
  '@type': 'lifeCycleModel data set',
  '@refObjectId': 'model',
  '@version': '01.00.000',
};
const ref = (id: string, version = '01.00.000') => ({
  '@type': 'process data set',
  '@refObjectId': id,
  '@version': version,
});
const base = {
  rootRef,
  orderedJson: { lifeCycleModelDataSet: {} },
  datasetSdkValid: true,
  persisted: true,
  actionFrom: 'checkData' as const,
  userTeamId: 'team',
};
function model(stateCode = 0, results: unknown = undefined, submodels: unknown = undefined) {
  return {
    success: true,
    data: {
      id: 'model',
      version: '01.00.000',
      stateCode,
      ruleVerification: false,
      json: {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            dataSetInformation: { referenceToResultingProcess: results },
          },
        },
      },
      json_tg: { submodels },
    },
  };
}
describe('model validation reference snapshots', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.model.mockResolvedValue(model());
    mocks.process.mockImplementation(async (id: string, version: string) => ({
      success: true,
      data: { id, version, stateCode: 0, ruleVerification: false, json: { processDataSet: {} } },
    }));
    mocks.references.mockResolvedValue(undefined);
    mocks.versions.mockResolvedValue({ success: true });
    mocks.sdk.mockReturnValue({ success: true, issues: [] });
    mocks.normalize.mockReturnValue([]);
  });
  it('revalidates each exact owned result once and overrides outdated stored flags on parent and result', async () => {
    mocks.model.mockResolvedValue(
      model(
        0,
        [ref('primary'), ref('primary'), ref('second', '02.00.000')],
        [
          { id: 'primary', type: 'primary' },
          { id: 'extra', version: '03.00.000', type: 'secondary' },
        ],
      ),
    );
    const result = await validateModelReferences(base);
    expect(mocks.process.mock.calls).toEqual([
      ['primary', '01.00.000', { fallbackToLatest: false }],
      ['second', '02.00.000', { fallbackToLatest: false }],
      ['extra', '03.00.000', { fallbackToLatest: false }],
    ]);
    const options = mocks.references.mock.calls[0][9];
    expect(options.exactVersion).toBe(true);
    expect(options.referenceOverrides.get(validationReferenceKey(rootRef))).toMatchObject({
      ruleVerification: true,
      json: base.orderedJson,
    });
    expect(options.referenceOverrides.get(validationReferenceKey(ref('primary')))).toMatchObject({
      ruleVerification: true,
    });
    expect(result.unRuleVerification).toEqual([]);
    expect([...mocks.versions.mock.calls[0][0]]).toContain(
      'model:01.00.000:lifeCycleModel data set',
    );
  });
  it('validates unsaved drafts without loading a persisted model or inventing result membership', async () => {
    const result = await validateModelReferences({ ...base, persisted: false });
    expect(result.versionCheckPassed).toBe(true);
    expect(mocks.model).not.toHaveBeenCalled();
    expect(mocks.process).not.toHaveBeenCalled();
    expect([...mocks.versions.mock.calls[0][0]]).toEqual([]);
  });
  it('supports persisted models without json_tg or optional state metadata', async () => {
    mocks.model.mockResolvedValue({
      success: true,
      data: { id: 'model', version: '01.00.000', json: {} },
    });
    await validateModelReferences(base);
    expect(
      mocks.references.mock.calls[0][9].referenceOverrides.get(validationReferenceKey(rootRef)),
    ).toMatchObject({ stateCode: 0 });
  });
  it.each([
    { success: false, data: {} },
    { success: true, data: { id: 'other', version: '01.00.000' } },
    { success: true, data: { id: 'model', version: '02.00.000' } },
  ])('fails closed when model identity cannot be read exactly %#', async (response) => {
    mocks.model.mockResolvedValue(response);
    await expect(validateModelReferences(base)).rejects.toThrow('Model unavailable');
  });
  it.each([20, 99])('rejects Data Check for an under-review model with state %s', async (state) => {
    mocks.model.mockResolvedValue(model(state));
    await expect(validateModelReferences(base)).rejects.toThrow('MODEL_UNDER_REVIEW');
  });
  it.each([0, 100])('allows Data Check outside review states %s', async (state) => {
    mocks.model.mockResolvedValue(model(state));
    await expect(validateModelReferences(base)).resolves.toBeDefined();
  });
  it('permits the review pipeline to inspect an exact model snapshot', async () => {
    mocks.model.mockResolvedValue(model(20));
    await validateModelReferences({ ...base, actionFrom: 'review' });
  });
  it.each([
    { '@type': 'flow data set', '@refObjectId': 'x', '@version': '1' },
    ref(''),
    ref('missing-version', ''),
  ])('fails closed on malformed result identity %#', async (resultRef) => {
    mocks.model.mockResolvedValue(model(0, [resultRef]));
    await expect(validateModelReferences(base)).rejects.toThrow('Invalid Model result identity');
    expect(mocks.process).not.toHaveBeenCalled();
  });
  it.each([
    { success: true, data: null },
    { success: true, data: { id: 'wrong', version: '01.00.000' } },
    { success: true, data: { id: 'exact', version: '02.00.000' } },
  ])(
    'keeps absent and mismatched results unavailable instead of substituting latest %#',
    async (response) => {
      mocks.model.mockResolvedValue(model(0, [ref('exact')]));
      mocks.process.mockResolvedValue(response);
      await validateModelReferences(base);
      expect(
        mocks.references.mock.calls[0][9].referenceOverrides.get(
          validationReferenceKey(ref('exact')),
        ),
      ).toBeNull();
    },
  );
  it('rejects process lookup failures and preserves SDK details for invalid current result contents', async () => {
    mocks.model.mockResolvedValue(model(0, [ref('exact')]));
    mocks.process.mockResolvedValueOnce({ success: false, data: {} });
    await expect(validateModelReferences(base)).rejects.toThrow('Model result lookup failed');
    const details = [{ path: 'processDataSet.processInformation', message: 'Missing field' }];
    mocks.sdk.mockReturnValue({ success: false, issues: [{ path: ['processDataSet'] }] });
    mocks.normalize.mockReturnValue(details);
    const result = await validateModelReferences(base);
    expect(result.unRuleVerification).toEqual([ref('exact')]);
    expect(result.resultSdkDetails.get(validationReferenceKey(ref('exact')))).toEqual(details);
  });
  it('propagates incomplete version checks and reference lookup errors', async () => {
    mocks.versions.mockResolvedValue({ success: false });
    expect((await validateModelReferences(base)).versionCheckPassed).toBe(false);
    mocks.references.mockRejectedValueOnce(new Error('backend failure'));
    await expect(validateModelReferences(base)).rejects.toThrow('backend failure');
  });
  it.each([
    ['RESULT_DISCARDED', 'changedDuringCheck'],
    ['MODEL_BUNDLE_CONFLICT', 'bundleConflict'],
    ['MODEL_MEMBERSHIP_INVALID', 'membershipInvalid'],
    ['MODEL_VALIDATION_FAILED', 'validationFailed'],
    ['OTHER', 'refreshFailed'],
    [undefined, 'refreshFailed'],
  ])('provides a localized refresh failure for %s', (code, ending) => {
    expect(resolveModelReviewRefreshMessageId(code)).toBe('pages.lifecyclemodel.review.' + ending);
  });
  it('refreshes only a valid unchanged review snapshot and checks again after the guarded refresh', async () => {
    const check = vi.fn().mockResolvedValue(false);
    const changed = vi.fn().mockReturnValue(false);
    const options = {
      modelId: 'model',
      version: '01.00.000',
      revision: 'revision',
      check,
      hasModelChanged: changed,
    };
    expect(await prepareModelReview(options)).toEqual({ ok: false, code: 'CHECK_FAILED' });
    expect(mocks.refresh).not.toHaveBeenCalled();
    check.mockResolvedValue(true);
    changed.mockReturnValueOnce(true);
    expect(await prepareModelReview(options)).toEqual({ ok: false, code: 'RESULT_DISCARDED' });
    expect(mocks.refresh).not.toHaveBeenCalled();
    mocks.refresh.mockResolvedValue({ ok: true, bundleRevision: 'fresh' });
    changed.mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(await prepareModelReview(options)).toEqual({ ok: false, code: 'RESULT_DISCARDED' });
    changed.mockReturnValue(false);
    expect(await prepareModelReview(options)).toEqual({ ok: true, bundleRevision: 'fresh' });
    expect(mocks.refresh).toHaveBeenCalledWith('model', '01.00.000', 'revision', changed);
    mocks.refresh.mockResolvedValue({ ok: false, code: 'MODEL_BUNDLE_CONFLICT' });
    expect(await prepareModelReview(options)).toEqual({ ok: false, code: 'MODEL_BUNDLE_CONFLICT' });
  });
});
