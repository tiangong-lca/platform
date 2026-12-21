import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  sdk: vi.fn(),
  check: vi.fn(),
  build: vi.fn(),
  owner: vi.fn(),
  refs: vi.fn(),
  tab: vi.fn(),
  team: vi.fn(),
  submit: vi.fn(),
  show: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('sonner', () => ({
  toast: { success: mocks.success, error: mocks.error, info: mocks.info },
}));
vi.mock('@/pages/Utils/review', () => ({
  validateDatasetWithSdk: mocks.sdk,
  checkData: mocks.check,
  buildValidationIssues: mocks.build,
  enrichValidationIssuesWithOwner: mocks.owner,
  getAllRefObj: mocks.refs,
  getErrRefTab: mocks.tab,
  submitDatasetReview: mocks.submit,
  ReffPath: class {
    findProblemNodes() {
      return [];
    }
  },
  collectValidationIssueRefTabNames: ({ refs, resolveTabName }: any) => {
    refs.forEach(resolveTabName);
    return { getRefTabNames: () => [] };
  },
}));
vi.mock('@/services/general/api', () => ({ getTeamIdByUserId: mocks.team }));
vi.mock('@/services/general/validationIssueBus', () => ({ showValidationIssueModal: mocks.show }));
import {
  runDatasetCheck,
  runDatasetSubmitForReview,
} from '@/features/datasets/shared/datasetValidationRunner';
import type { ValidationIssue, ValidationIssueSdkDetail } from '@/pages/Utils/review';

const ref = { '@type': 'contact data set', '@refObjectId': 'id', '@version': '01.00.000' } as const;
const issue: ValidationIssue = {
  code: 'sdkInvalid',
  ref,
  link: '',
  tabNames: ['contactInformation'],
};
const detail: ValidationIssueSdkDetail = {
  key: 'name',
  fieldLabel: 'Name',
  fieldPath: 'contactInformation.name',
  reasonMessage: 'Required',
  tabName: 'contactInformation',
};
const params = {
  datasetType: ref['@type'],
  id: ref['@refObjectId'],
  version: ref['@version'],
  orderedJson: { contactDataSet: {} },
  formData: {},
  intl: {
    locale: 'en-US',
    formatMessage: ({ defaultMessage }: { defaultMessage?: string }) => defaultMessage ?? '',
  },
  normalizeSdkDetails: () => [detail],
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.sdk.mockReturnValue({ success: true, issues: [] });
  mocks.check.mockResolvedValue({ success: true });
  mocks.build.mockReturnValue([]);
  mocks.owner.mockImplementation(async (issues) => issues);
  mocks.refs.mockReturnValue([ref]);
  mocks.tab.mockReturnValue('contactInformation');
  mocks.team.mockResolvedValue('team');
  mocks.submit.mockResolvedValue({ error: null });
});

describe('dataset validation completion and recovery', () => {
  it.each([{ success: false }, undefined])(
    'reports incomplete checks without announcing success (%j)',
    async (result) => {
      mocks.check.mockResolvedValueOnce(result);
      const actual = await runDatasetCheck(params);
      expect(actual).toMatchObject({ valid: false, issues: [{ code: 'checkIncomplete', ref }] });
      expect(mocks.success).not.toHaveBeenCalled();
      expect(mocks.show.mock.calls[0][0].title.id).toBe(
        'pages.validationIssues.modal.checkDataTitle',
      );
      expect(mocks.show.mock.calls[0][0].onNavigate).toBeUndefined();
    },
  );

  it('retains field failures alongside an incomplete reference check without duplicate diagnostics', async () => {
    mocks.sdk.mockReturnValueOnce({ success: false, issues: [{}] });
    mocks.check.mockResolvedValueOnce({ success: false });
    mocks.build.mockReturnValueOnce([issue]);
    const result = await runDatasetCheck({
      ...params,
      extraSdkDetails: [{ ...detail, key: 'blank', tabName: undefined }],
    });
    expect(result.issues.map((item) => item.code)).toEqual(['sdkInvalid', 'checkIncomplete']);
    expect(mocks.build).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetSdkValid: false,
        sdkInvalidTabNames: ['contactInformation'],
      }),
    );
    mocks.check.mockResolvedValueOnce({ success: false });
    mocks.build.mockReturnValueOnce([{ ...issue, code: 'checkIncomplete' }]);
    expect((await runDatasetCheck(params)).issues).toHaveLength(1);
  });

  it.each(['sdk', 'team', 'check'] as const)(
    'converts a %s exception into an incomplete validation issue',
    async (stage) => {
      if (stage === 'sdk')
        mocks.sdk.mockImplementationOnce(() => {
          throw new Error('unavailable');
        });
      else mocks[stage].mockRejectedValueOnce(new Error('unavailable'));
      expect((await runDatasetCheck(params)).issues).toEqual([
        { code: 'checkIncomplete', ref, link: '' },
      ]);
      expect(mocks.success).not.toHaveBeenCalled();
    },
  );

  it('preserves diagnostics when optional owner enrichment fails', async () => {
    mocks.build.mockReturnValueOnce([issue]);
    mocks.owner.mockRejectedValueOnce(new Error('owner unavailable'));
    expect((await runDatasetCheck(params)).issues).toEqual([issue]);
    expect(mocks.show.mock.calls[0][0].issues).toEqual([issue]);
  });

  it('collects unique section names including SDK details and explains the scope of navigation', async () => {
    const onNavigateTab = vi.fn();
    mocks.build.mockReturnValueOnce([
      {
        ...issue,
        tabName: 'contactInformation',
        sdkDetails: [detail, { ...detail, tabName: undefined }],
      },
    ]);
    const result = await runDatasetCheck({ ...params, onNavigateTab });
    expect(result.errorTabs).toEqual(['contactInformation']);
    const navigate = mocks.show.mock.calls[0][0].onNavigate;
    navigate({});
    expect(onNavigateTab).not.toHaveBeenCalled();
    navigate({ tabName: 'contactInformation' });
    expect(onNavigateTab).toHaveBeenCalledWith('contactInformation');
    expect(mocks.info).not.toHaveBeenCalled();
    navigate({ tabName: 'contactInformation', fieldPath: detail.fieldPath });
    expect(mocks.info).toHaveBeenCalledWith(
      'The section is open. Locate the field using the path shown in the validation report.',
    );
  });

  it('announces success only after all checks complete successfully', async () => {
    mocks.team.mockResolvedValueOnce(null);
    expect(await runDatasetCheck(params)).toEqual({ valid: true, errorTabs: [], issues: [] });
    expect(mocks.success).toHaveBeenCalledWith('Data validation passed.');
  });
});

describe('review submission validation boundary', () => {
  it('does not submit when validation is unavailable', async () => {
    mocks.check.mockResolvedValueOnce({ success: false });
    expect(await runDatasetSubmitForReview({ ...params, table: 'contacts' })).toBe(false);
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(mocks.show.mock.calls[0][0].title.id).toBe('pages.validationIssues.modal.reviewTitle');
  });

  it.each([undefined, { error: {} }, { error: { message: 'Denied' } }])(
    'does not treat unsuccessful review acknowledgements as submission success (%j)',
    async (response) => {
      mocks.submit.mockResolvedValueOnce(response);
      expect(await runDatasetSubmitForReview({ ...params, table: 'contacts' })).toBe(false);
      expect(mocks.error).toHaveBeenCalledWith(response?.error?.message || 'Action failed');
      expect(mocks.success).toHaveBeenCalledTimes(1);
    },
  );

  it('handles transport failures and submits only a validated exact identity', async () => {
    mocks.submit.mockRejectedValueOnce(new Error('offline'));
    expect(await runDatasetSubmitForReview({ ...params, table: 'contacts' })).toBe(false);
    expect(mocks.error).toHaveBeenCalledWith('Action failed');
    expect(await runDatasetSubmitForReview({ ...params, table: 'contacts' })).toBe(true);
    expect(mocks.submit).toHaveBeenLastCalledWith('contacts', 'id', '01.00.000');
    expect(mocks.success).toHaveBeenLastCalledWith('Saved successfully!');
  });
});

describe('validation ownership across editor replacement', () => {
  it('does no work for an already obsolete editor', async () => {
    expect((await runDatasetCheck({ ...params, isCurrent: () => false })).valid).toBe(false);
    expect(mocks.sdk).not.toHaveBeenCalled();
    expect(mocks.show).not.toHaveBeenCalled();
  });
  it.each(['team', 'check', 'owner'] as const)(
    'rejects a late %s response before presenting an old result',
    async (stage) => {
      let current = true;
      let resolve!: (value: unknown) => void;
      mocks[stage].mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        }),
      );
      if (stage === 'owner') mocks.build.mockReturnValueOnce([issue]);
      const pending = runDatasetCheck({ ...params, isCurrent: () => current });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      current = false;
      resolve(stage === 'team' ? 'team' : stage === 'check' ? { success: true } : [issue]);
      expect((await pending).valid).toBe(false);
      expect(mocks.show).not.toHaveBeenCalled();
      expect(mocks.success).not.toHaveBeenCalled();
    },
  );
  it('does not show incomplete-check diagnostics or allow old modal navigation after ownership changes', async () => {
    let current = true;
    mocks.sdk.mockImplementationOnce(() => {
      current = false;
      throw new Error('obsolete');
    });
    expect((await runDatasetCheck({ ...params, isCurrent: () => current })).valid).toBe(false);
    expect(mocks.show).not.toHaveBeenCalled();
    current = true;
    mocks.sdk.mockReturnValue({ success: true, issues: [] });
    mocks.build.mockReturnValueOnce([issue]);
    const navigate = vi.fn();
    await runDatasetCheck({ ...params, onNavigateTab: navigate, isCurrent: () => current });
    current = false;
    mocks.show.mock.calls[0][0].onNavigate({ tabName: 'old-section', fieldPath: 'old-field' });
    expect(navigate).not.toHaveBeenCalled();
  });
  it('does not dispatch a review if ownership changes at the validation completion boundary', async () => {
    let current = true;
    mocks.success.mockImplementationOnce(() => {
      current = false;
    });
    expect(
      await runDatasetSubmitForReview({ ...params, table: 'contacts', isCurrent: () => current }),
    ).toBe(false);
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it.each([false, true])(
    'does not announce a late review outcome after its editor closes (failure=%s)',
    async (failure) => {
      let current = true;
      let settle!: (value: any) => void;
      mocks.submit.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          settle = failure ? reject : resolve;
        }),
      );
      const pending = runDatasetSubmitForReview({
        ...params,
        table: 'contacts',
        isCurrent: () => current,
      });
      for (let index = 0; index < 8; index += 1) await Promise.resolve();
      current = false;
      settle(failure ? new Error('old failure') : { error: null });
      expect(await pending).toBe(false);
      expect(mocks.error).not.toHaveBeenCalled();
      expect(mocks.success).toHaveBeenCalledTimes(1);
    },
  );
});

it('retains review results for field navigation and clears them on the next successful check', async () => {
  const onReport = vi.fn(),
    onNavigateTab = vi.fn();
  mocks.build.mockReturnValueOnce([{ ...issue, sdkDetails: [detail] }]);
  expect(
    await runDatasetSubmitForReview({ ...params, table: 'contacts', onReport, onNavigateTab }),
  ).toBe(false);
  const report = onReport.mock.calls[0][0];
  expect(report.title.id).toBe('pages.validationIssues.modal.reviewTitle');
  report.onNavigate({ tabName: 'contactInformation', fieldPath: detail.fieldPath });
  expect(onNavigateTab).toHaveBeenCalledWith('contactInformation');
  expect(mocks.info).not.toHaveBeenCalled();
  expect(mocks.submit).not.toHaveBeenCalled();
  await runDatasetCheck({ ...params, onReport });
  expect(onReport).toHaveBeenLastCalledWith(null);
});
