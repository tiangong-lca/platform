import { validateLifeCycleModelPlan } from '@/services/lifeCycleModels/ruleVerification';
import {
  validateDatasetWithSdk,
  validateDatasetRuleVerification,
  validationReferenceKey,
} from '@/pages/Utils/review';
import { getRefData } from '@/services/general/api';
import { getLifeCycleModelDetail } from '@/services/lifeCycleModels/api';
import {
  modelValidationFixture,
  modelId,
  resultId,
  inputId,
  reference,
  version,
} from '../../../helpers/modelValidationFixture';

jest.mock('@/services/general/api', () => ({ getRefData: jest.fn(), getRefDataByIds: jest.fn() }));
jest.mock('@/services/lifeCycleModels/api', () => ({ getLifeCycleModelDetail: jest.fn() }));
// No SDK or validation helper mocks: these regressions execute the installed SDK and traversal.
const mockRead = jest.mocked(getRefData);
const mockModel = jest.mocked(getLifeCycleModelDetail);
beforeEach(() => {
  mockRead.mockReset().mockImplementation(async (id, v) => ({
    success: true,
    data: {
      id,
      version: v,
      stateCode: 100,
      ruleVerification: true,
      json: {},
      userId: '',
      teamId: '',
    },
  }));
  mockModel.mockReset().mockResolvedValue({ success: false, data: {} } as any);
});

it.each(['create', 'copy', 'version', 'update'])(
  'validates a %s bundle before its results exist in the database',
  async (mode) => {
    const plan = modelValidationFixture();
    if (mode === 'version') plan.allocateVersion = true;
    if (mode === 'create') delete plan.version;
    if (mode === 'update') {
      plan.mode = 'update';
      plan.processMutations = plan.processMutations.map(
        (m) => ({ ...m, op: 'update', version }) as any,
      );
    }
    expect(
      validateDatasetWithSdk('lifeCycleModel data set', plan.parent.jsonOrdered),
    ).toMatchObject({ success: true });
    expect(
      validateDatasetWithSdk('process data set', (plan.processMutations[0] as any).jsonOrdered),
    ).toMatchObject({ success: true });
    const before = JSON.stringify(plan);
    const checked = await validateLifeCycleModelPlan(plan, '');
    expect(checked.parent.ruleVerification).toBe(true);
    expect(checked.processMutations[0]).toMatchObject({ ruleVerification: true });
    expect(mockRead.mock.calls.some(([id]) => id === resultId)).toBe(false);
    expect(JSON.stringify(plan)).toBe(before);
  },
);

it('propagates real result SDK errors and external reference failures to the parent', async () => {
  const plan = modelValidationFixture();
  const json = (plan.processMutations[0] as any).jsonOrdered;
  delete json.processDataSet.processInformation.dataSetInformation['common:generalComment'];
  let checked = await validateLifeCycleModelPlan(plan, '');
  expect(checked.parent.ruleVerification).toBe(false);
  expect(checked.processMutations[0]).toMatchObject({ ruleVerification: false });
  mockRead.mockResolvedValue({ success: false, data: null });
  checked = await validateLifeCycleModelPlan(modelValidationFixture(), '');
  expect(checked.parent.ruleVerification).toBe(false);
  expect(checked.processMutations[0]).toMatchObject({ ruleVerification: false });
});

it('keeps deleted and wrong-version results unavailable instead of using old database rows', async () => {
  const plan = modelValidationFixture();
  plan.processMutations = [{ op: 'delete', id: resultId, version }];
  expect((await validateLifeCycleModelPlan(plan, '')).parent.ruleVerification).toBe(false);
  expect(mockRead.mock.calls.some(([id]) => id === resultId)).toBe(false);
  const mismatch = modelValidationFixture();
  (
    mismatch.parent.jsonOrdered as any
  ).lifeCycleModelDataSet.lifeCycleModelInformation.dataSetInformation.referenceToResultingProcess[
    '@version'
  ] = '01.01.001';
  mockRead.mockImplementation(async (id, v) =>
    id === resultId
      ? { success: false, data: null }
      : {
          success: true,
          data: {
            id,
            version: v,
            stateCode: 100,
            ruleVerification: true,
            json: {},
            userId: '',
            teamId: '',
          },
        },
  );
  expect((await validateLifeCycleModelPlan(mismatch, '')).parent.ruleVerification).toBe(false);
  expect(mockRead).toHaveBeenCalledWith(resultId, '01.01.001', 'processes', '', {
    fallbackToLatest: false,
    throwOnError: true,
  });
});

it('traverses shared cyclic pending references and uses the pending parent instead of its stale database flag', async () => {
  const plan = modelValidationFixture();
  const process = (plan.processMutations[0] as any).jsonOrdered;
  process.processDataSet.processInformation.technology.referenceToIncludedProcesses = [
    reference(inputId),
    reference(inputId),
  ];
  mockRead.mockImplementation(async (id, v) => ({
    success: true,
    data: {
      id,
      version: v,
      stateCode: id === inputId ? 0 : 100,
      ruleVerification: true,
      json:
        id === inputId
          ? { refs: [reference(resultId), reference(modelId, 'lifeCycleModel data set')] }
          : {},
      userId: '',
      teamId: '',
    },
  }));
  expect((await validateLifeCycleModelPlan(plan, '')).parent.ruleVerification).toBe(true);
  expect(mockRead.mock.calls.some(([id]) => id === modelId || id === resultId)).toBe(false);
});

it('does not downgrade lookup errors into passing validation', async () => {
  mockRead.mockRejectedValue(new Error('offline'));
  await expect(validateLifeCycleModelPlan(modelValidationFixture(), '')).rejects.toThrow('offline');
});

it('preserves optional same-ID model lookup errors instead of treating them as absent', async () => {
  mockModel.mockResolvedValue({ success: false, data: {}, error: new Error('model offline') });
  await expect(validateLifeCycleModelPlan(modelValidationFixture(), '')).rejects.toThrow(
    'model offline',
  );
});

it('treats a deleted same-ID model as absent and reports a missing lifecycle-model reference', async () => {
  const process = (modelValidationFixture().processMutations[0] as any).jsonOrdered;
  process.processDataSet.processInformation.technology.referenceToIncludedProcesses =
    reference(inputId);
  const deletedModelKey = validationReferenceKey(reference(inputId, 'lifeCycleModel data set'));
  const overrides = new Map([[deletedModelKey, null]]);
  expect(
    (await validateDatasetRuleVerification('process data set', process, '', overrides))
      .ruleVerification,
  ).toBe(true);
  expect(mockModel).not.toHaveBeenCalledWith(inputId, version);
  process.processDataSet.processInformation.technology.referenceToIncludedProcesses = reference(
    inputId,
    'lifeCycleModel data set',
  );
  const checked = await validateDatasetRuleVerification('process data set', process, '', overrides);
  expect(checked.nonExistentRef).toContainEqual(reference(inputId, 'lifeCycleModel data set'));
});

it('uses the pending model for legacy same-ID result processes', async () => {
  const plan = modelValidationFixture();
  const mutation = plan.processMutations[0] as any;
  mutation.id = modelId;
  mutation.jsonOrdered.processDataSet.processInformation.dataSetInformation['common:UUID'] =
    modelId;
  (
    plan.parent.jsonOrdered as any
  ).lifeCycleModelDataSet.lifeCycleModelInformation.dataSetInformation.referenceToResultingProcess =
    reference(modelId);
  mockModel.mockResolvedValue({
    success: true,
    data: { id: modelId, version, stateCode: 0, ruleVerification: false },
  } as any);
  expect((await validateLifeCycleModelPlan(plan, '')).parent.ruleVerification).toBe(true);
  expect(mockModel).not.toHaveBeenCalledWith(modelId, version);
});
