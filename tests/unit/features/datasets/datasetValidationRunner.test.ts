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
