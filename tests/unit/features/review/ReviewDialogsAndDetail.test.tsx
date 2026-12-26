import { deferred } from '../../components/shared/deferred';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCommentApi: vi.fn(),
  getReviewerIdsByReviewId: vi.fn(),
  saveReviewCommentDraftApi: vi.fn(),
  submitReviewCommentApi: vi.fn(),
  assignReviewersApi: vi.fn(),
  getReviewBatchEligibility: vi.fn(),
  getRootReviewReferenceProgress: vi.fn(),
  getReviewerIdsApi: vi.fn(),
  getReviewRejectionDetails: vi.fn(),
  getReviewsDetail: vi.fn(),
  requestReviewQualityDiagnosticApi: vi.fn(),
  revokeReviewerApi: vi.fn(),
  submitAdminReviewBatchDecision: vi.fn(),
  submitReviewerBatchDecision: vi.fn(),
  getReviewMembersApi: vi.fn(),
  getUserTeamId: vi.fn(),
  getUsersByIds: vi.fn(),
  getProcessDetail: vi.fn(),
  getLifeCycleModelDetail: vi.fn(),
  activateReviewerContact: vi.fn(),
  validateCommentApproval: vi.fn(),
  checkReferences: vi.fn(),
  getAllRefObj: vi.fn(),
  getRejectedComments: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
  capturedApprove: null as (() => void) | null,
  capturedReject: null as ((reason: string) => Promise<boolean | void>) | null,
}));

vi.mock('@/features/review/LinkedReferenceDecision', async (original) => {
  const actual = await original<typeof import('@/features/review/LinkedReferenceDecision')>();
  return {
    ...actual,
    LinkedReferenceApproveDialog: (
      props: React.ComponentProps<typeof actual.LinkedReferenceApproveDialog>,
    ) => {
      mocks.capturedApprove = props.onConfirm;
      return <actual.LinkedReferenceApproveDialog {...props} />;
    },
  };
});
vi.mock('@/features/review/ReviewDialogs', async (original) => {
  const actual = await original<typeof import('@/features/review/ReviewDialogs')>();
  return {
    ...actual,
    RejectReasonDialog: (props: React.ComponentProps<typeof actual.RejectReasonDialog>) => {
      mocks.capturedReject = props.onConfirm;
      return <actual.RejectReasonDialog {...props} />;
    },
  };
});

vi.mock('@/services/comments/api', () => ({
  getCommentApi: (...args: unknown[]) => mocks.getCommentApi(...args),
  getReviewerIdsByReviewId: (...args: unknown[]) => mocks.getReviewerIdsByReviewId(...args),
  saveReviewCommentDraftApi: (...args: unknown[]) => mocks.saveReviewCommentDraftApi(...args),
  submitReviewCommentApi: (...args: unknown[]) => mocks.submitReviewCommentApi(...args),
}));

vi.mock('@/services/reviews/api', () => ({
  assignReviewersApi: (...args: unknown[]) => mocks.assignReviewersApi(...args),
  getReviewBatchEligibility: (...args: unknown[]) => mocks.getReviewBatchEligibility(...args),
  getRootReviewReferenceProgress: (...args: unknown[]) =>
    mocks.getRootReviewReferenceProgress(...args),
  getReviewerIdsApi: (...args: unknown[]) => mocks.getReviewerIdsApi(...args),
  getReviewRejectionDetails: (...args: unknown[]) => mocks.getReviewRejectionDetails(...args),
  getReviewsDetail: (...args: unknown[]) => mocks.getReviewsDetail(...args),
  requestReviewQualityDiagnosticApi: (...args: unknown[]) =>
    mocks.requestReviewQualityDiagnosticApi(...args),
  revokeReviewerApi: (...args: unknown[]) => mocks.revokeReviewerApi(...args),
  submitAdminReviewBatchDecision: (...args: unknown[]) =>
    mocks.submitAdminReviewBatchDecision(...args),
  submitReviewerBatchDecision: (...args: unknown[]) => mocks.submitReviewerBatchDecision(...args),
}));

vi.mock('@/services/roles/api', () => ({
  getReviewMembersApi: (...args: unknown[]) => mocks.getReviewMembersApi(...args),
  getUserTeamId: (...args: unknown[]) => mocks.getUserTeamId(...args),
}));

vi.mock('@/services/users/api', () => ({
  getUsersByIds: (...args: unknown[]) => mocks.getUsersByIds(...args),
}));

vi.mock('@/services/processes/api', () => ({
  getProcessDetail: (...args: unknown[]) => mocks.getProcessDetail(...args),
}));

vi.mock('@/services/lifeCycleModels/api', () => ({
  getLifeCycleModelDetail: (...args: unknown[]) => mocks.getLifeCycleModelDetail(...args),
}));

vi.mock('@/services/reviewerContacts/api', () => ({
  activateReviewerContact: (...args: unknown[]) => mocks.activateReviewerContact(...args),
}));

vi.mock('@/pages/Review/Components/validateComment', () => ({
  validateCommentApproval: (...args: unknown[]) => mocks.validateCommentApproval(...args),
}));

vi.mock('@/pages/Utils/review', () => ({
  checkReferences: (...args: unknown[]) => mocks.checkReferences(...args),
  getAllRefObj: (...args: unknown[]) => mocks.getAllRefObj(...args),
  getRejectedComments: (...args: unknown[]) => mocks.getRejectedComments(...args),
  ReffPath: class {
    findProblemNodes() {
      return [];
    }
  },
}));

vi.mock('@/features/datasets/contacts/ContactViewSheet', () => ({
  ContactViewSheet: ({ target, onClose }: any) => (
    <div data-testid='preview-contacts'>
      {target.id}
      <button type='button' onClick={onClose}>
        ClosePreview
      </button>
    </div>
  ),
}));
vi.mock('@/features/datasets/sources/SourceViewSheet', () => ({
  SourceViewSheet: ({ target }: any) => <div data-testid='preview-sources'>{target.id}</div>,
}));
vi.mock('@/features/datasets/unitgroups/UnitgroupViewSheet', () => ({
  UnitgroupViewSheet: ({ target }: any) => <div data-testid='preview-unitgroups'>{target.id}</div>,
}));
vi.mock('@/features/datasets/flowproperties/FlowpropertyViewSheet', () => ({
  FlowpropertyViewSheet: ({ target }: any) => (
    <div data-testid='preview-flowproperties'>{target.id}</div>
  ),
}));
vi.mock('@/features/datasets/flows/FlowViewSheet', () => ({
  FlowViewSheet: ({ target }: any) => <div data-testid='preview-flows'>{target.id}</div>,
}));
vi.mock('@/features/datasets/processes/ProcessViewSheet', () => ({
  ProcessViewSheet: ({ id, onClose, presentation }: any) => (
    <div data-testid='preview-processes' data-presentation={presentation}>
      {id}
      <button type='button' onClick={onClose}>
        CloseProcessPreview
      </button>
    </div>
  ),
}));
vi.mock('@/features/datasets/lifecyclemodels/ModelViewWorkspace', () => ({
  ModelViewWorkspace: ({ id, presentation }: any) => (
    <div data-testid='preview-lifecyclemodels' data-presentation={presentation}>
      {id}
    </div>
  ),
}));

vi.mock('@/features/datasets/processes/ProcessReviewComplianceTabs', () => ({
  ValidationReviewFormSection: ({ reviews }: any) => (
    <div data-testid='validation-form'>{reviews.length}</div>
  ),
  ValidationReviewViewSection: ({ reviews }: any) => (
    <div data-testid='validation-view'>{reviews.length}</div>
  ),
  ProcessComplianceFormSection: ({ compliances }: any) => (
    <div data-testid='compliance-form'>{compliances.length}</div>
  ),
  ProcessComplianceViewSection: ({ compliances }: any) => (
    <div data-testid='compliance-view'>{compliances.length}</div>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
    warning: (...args: unknown[]) => mocks.toastWarning(...args),
  },
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  DatasetPreviewHost,
  ReviewDetailSheet,
  ReviewerProfileCard,
} from '@/features/review/ReviewDetailSheet';
import {
  BatchReviewActions,
  RejectReasonDialog,
  RejectionDetailsSheet,
  ReviewProgressSheet,
  ReviewQualityDiagnosticDialog,
  SelectReviewerSheet,
} from '@/features/review/ReviewDialogs';

function expectReviewSheet(title: string, footerActions: string[] = []) {
  const sheet = screen.getByRole('dialog', { name: title });
  expect(sheet).toHaveClass('max-w-full', 'gap-0', 'p-0');
  expect(sheet).toHaveAccessibleDescription(title);
  const header = sheet.querySelector<HTMLElement>('[data-slot="sheet-header"]')!;
  expect(header).toHaveClass('shrink-0', 'border-b', 'flex-row');
  expect(header.querySelector('[data-slot="sheet-description"]')).toHaveClass('sr-only');
  const close = within(sheet).getByRole('button', { name: 'Close' });
  expect(header).toContainElement(close);
  expect(close).toHaveAttribute('data-variant', 'ghost');
  const body = header.nextElementSibling!;
  expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
  for (const name of footerActions) {
    expect(body.nextElementSibling).toHaveClass('shrink-0', 'border-t');
    expect(body.nextElementSibling).toContainElement(within(sheet).getByRole('button', { name }));
  }
  return header;
}

// Capture the committed DOM before an effect can schedule a second render.
function captureLoadingFrame() {
  const sheet = screen.getByRole('dialog');
  return {
    loading: Boolean(sheet.querySelector('[data-slot="skeleton"], [aria-busy="true"]')),
    hasSubmit: Boolean(within(sheet).queryByRole('button', { name: 'Submit Review' })),
  };
}

describe('Phase 6D ReviewDialogs & ReviewDetailSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getRootReviewReferenceProgress.mockResolvedValue({ data: [], error: null });
    mocks.getReviewMembersApi.mockResolvedValue({
      data: [
        { user_id: 'u-1', email: 'rev1@test.com', display_name: 'Rev One', role: 'review-member' },
        {
          user_id: 'u-2',
          email: 'admin@test.com',
          display_name: 'Rev Admin',
          role: 'review-admin',
        },
      ],
      success: true,
      total: 2,
    });
    mocks.getReviewerIdsApi.mockResolvedValue([]);
    mocks.getReviewerIdsByReviewId.mockResolvedValue([
      { reviewer_id: 'u-1', state_code: 0 },
      { reviewer_id: 'u-2', state_code: 1 },
    ]);
    mocks.getUsersByIds.mockResolvedValue([
      { id: 'u-1', display_name: 'Rev One' },
      { id: 'u-2', display_name: 'Rev Admin' },
    ]);
    mocks.getReviewsDetail.mockResolvedValue({ deadline: '2026-06-01T12:00:00Z' });
    mocks.assignReviewersApi.mockResolvedValue({ data: [{}], error: null });
    mocks.revokeReviewerApi.mockResolvedValue({ data: [{}], error: null });
    mocks.getCommentApi.mockResolvedValue({
      data: [
        { reviewer_id: 'u-1', state_code: 1, modified_at: '2026-05-01T10:00:00Z', json: {} },
        {
          reviewer_id: 'u-2',
          state_code: -3,
          modified_at: '2026-05-01T11:00:00Z',
          json: { reason: 'Fix data' },
        },
        { reviewer_id: 'u-3', state_code: 0, json: {} },
      ],
      error: null,
    });
    mocks.getReviewRejectionDetails.mockResolvedValue({
      data: [
        {
          source: 'review-admin',
          actor_id: 'u-2',
          reason: 'Admin rejected',
          submitted_at: '2026-05-01T12:00:00Z',
        },
        {
          source: 'reviewer',
          actor_id: 'u-unknown',
          reviewer_status: 'revoked',
          reason: 'Revoked reviewer reject',
        },
      ],
      error: null,
    });
    mocks.getReviewBatchEligibility.mockResolvedValue({
      data: [
        { review_id: 'r-1', eligible: true, reviewer_count: 1, approve_opinion_count: 1 },
        { review_id: 'r-2', eligible: true, reviewer_count: 1, approve_opinion_count: 0 },
        { review_id: 'r-3', eligible: false, reason_code: 'REVIEW_NOT_FOUND', reviewer_count: 0 },
      ],
      error: null,
    });
    mocks.submitAdminReviewBatchDecision.mockResolvedValue({
      data: [{ summary: { succeeded: 1, failed: 0 }, results: [{ reviewId: 'r-1', ok: true }] }],
      error: null,
    });
    mocks.submitReviewerBatchDecision.mockResolvedValue({
      data: [
        {
          summary: { succeeded: 1, failed: 1 },
          results: [
            { reviewId: 'r-1', ok: true },
            { reviewId: 'r-x', ok: false },
          ],
        },
      ],
      error: null,
    });
    mocks.requestReviewQualityDiagnosticApi.mockResolvedValue({
      data: [
        {
          runId: 'diag-1',
          status: 'completed',
          outcome: 'findings',
          report: {
            outcome: 'findings',
            scope: {
              reviewCount: 3,
              datasetCount: 5,
              pendingProcessCount: 2,
              datasetCounts: { processes: 2 },
            },
            summary: { findingCount: 2 },
            sections: [
              {
                key: 'completeness',
                status: 'findings',
                findings: [
                  { code: 'E1', level: 'error', message: 'Missing flow', details: { id: 'f1' } },
                  { code: 'W1', level: 'warning', message: 'Warn msg', details: 'raw detail' },
                  { code: 'I1', level: 'info', message: 'Info msg' },
                ],
              },
              { key: 'numerical_stability', status: 'clear', findings: [] },
            ],
          },
        },
      ],
      error: null,
    });
    mocks.getProcessDetail.mockResolvedValue({
      data: {
        stateCode: 20,
        json: {
          processDataSet: {
            processInformation: {
              dataSetInformation: {
                name: { baseName: [{ '@xml:lang': 'en', '#text': 'Solar Process' }] },
              },
            },
          },
        },
      },
    });
    mocks.getLifeCycleModelDetail.mockResolvedValue({
      data: {
        stateCode: 100,
        json: {
          lifeCycleModelDataSet: {
            lifeCycleModelInformation: {
              dataSetInformation: {
                name: { baseName: [{ '@xml:lang': 'en', '#text': 'Solar Model' }] },
              },
            },
          },
        },
      },
    });
    mocks.getRejectedComments.mockResolvedValue([{ comment: { message: 'Old reject' } }]);
    mocks.saveReviewCommentDraftApi.mockResolvedValue({ data: [{}], error: null });
    mocks.submitReviewCommentApi.mockResolvedValue({ data: [{}], error: null });
    mocks.validateCommentApproval.mockImplementation((json: any) => ({ valid: true, json }));
    mocks.getAllRefObj.mockReturnValue([]);
    mocks.getUserTeamId.mockResolvedValue('t-1');
    mocks.checkReferences.mockResolvedValue({ findProblemNodes: () => [] });
    mocks.activateReviewerContact.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('prefills the reject reason on opening, caps it, and clears edits and errors on reopening', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(false);
    const onOpenChange = vi.fn();
    const dialog = (open: boolean, initialReason?: string) => (
      <AppIntlProvider>
        <RejectReasonDialog
          open={open}
          initialReason={initialReason}
          onOpenChange={onOpenChange}
          onConfirm={onConfirm}
        />
      </AppIntlProvider>
    );
    const view = render(dialog(false, 'Saved reason'));
    view.rerender(dialog(true, 'Saved reason'));
    expect(screen.getByLabelText('Reject Reason')).toHaveValue('Saved reason');
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reject Reason'), {
      target: { value: '  Human correction  ' },
    });
    await user.click(screen.getByRole('button', { name: 'Confirm Reject' }));
    expect(onConfirm).toHaveBeenCalledWith('Human correction');
    fireEvent.change(screen.getByLabelText('Reject Reason'), { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Confirm Reject' }));
    expect(screen.getByText('Please enter the reject reason!')).toBeInTheDocument();
    view.rerender(dialog(false, 'Saved reason'));
    view.rerender(dialog(true, 'Saved reason'));
    expect(screen.getByLabelText('Reject Reason')).toHaveValue('Saved reason');
    expect(screen.queryByText('Please enter the reject reason!')).not.toBeInTheDocument();
    view.rerender(dialog(false));
    view.rerender(dialog(true, 'x'.repeat(1005)));
    expect(screen.getByLabelText('Reject Reason')).toHaveValue('x'.repeat(1000));
    view.rerender(dialog(false));
    view.rerender(dialog(true));
    expect(screen.getByLabelText('Reject Reason')).toHaveValue('');
  });

  it.each([
    {
      name: 'comment message',
      json: { comment: { message: '  Saved reason  ' } },
      reason: 'Saved reason',
      saved: true,
    },
    {
      name: 'legacy reason',
      json: { reason: '  Legacy reason  ' },
      reason: 'Legacy reason',
      saved: true,
    },
    {
      name: 'blank message fallback',
      json: { comment: { message: '  ' }, reason: 'Fallback reason' },
      reason: 'Fallback reason',
      saved: true,
    },
    {
      name: 'invalid message fallback',
      json: { comment: { message: 42 }, reason: 'Fallback reason' },
      reason: 'Fallback reason',
      saved: true,
    },
    {
      name: 'capped reason',
      json: { comment: { message: `  ${'x'.repeat(1005)}  ` } },
      reason: 'x'.repeat(1000),
      saved: true,
    },
    {
      name: 'validation only',
      json: {
        modellingAndValidation: {
          validation: { review: [{ 'common:typeOfReview': 'Independent external review' }] },
        },
      },
      reason: '',
      saved: true,
    },
    {
      name: 'compliance only',
      json: {
        modellingAndValidation: {
          complianceDeclarations: {
            compliance: [{ 'common:approvalOfOverallCompliance': 'Fully compliant' }],
          },
        },
      },
      reason: '',
      saved: true,
    },
    {
      name: 'empty review',
      json: { modellingAndValidation: { validation: { review: [{}] } } },
      reason: '',
      saved: false,
    },
    {
      name: 'blank reason and empty compliance',
      json: {
        reason: '  ',
        modellingAndValidation: { complianceDeclarations: { compliance: [{}] } },
      },
      reason: '',
      saved: false,
    },
    { name: 'invalid reason', json: { reason: 10 }, reason: '', saved: false },
    { name: 'empty pending assignment', json: null, reason: '', saved: false },
  ])(
    'preserves pending reviewer drafts on temporary save: $name',
    async ({ json, reason, saved }) => {
      const user = userEvent.setup();
      mocks.getCommentApi.mockResolvedValue({ data: [{ state_code: 0, json }], error: null });
      render(
        <AppIntlProvider>
          <ReviewDetailSheet
            target={{
              reviewId: 'draft-1',
              dataId: 'p-1',
              version: '01.00.000',
              isModel: false,
              mode: 'edit',
              tabType: 'review',
            }}
            onClose={vi.fn()}
            onSaved={vi.fn()}
          />
        </AppIntlProvider>,
      );
      await screen.findByText('Solar Process');
      const notice = screen.queryByText(
        'A saved draft has been prefilled. It has not been submitted yet.',
      );
      expect(Boolean(notice)).toBe(saved);
      expect(mocks.saveReviewCommentDraftApi).not.toHaveBeenCalled();
      expect(mocks.submitReviewCommentApi).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Temporary Save' }));
      await waitFor(() => expect(mocks.saveReviewCommentDraftApi).toHaveBeenCalledOnce());
      const payload = mocks.saveReviewCommentDraftApi.mock.calls[0][1];
      expect(payload).toHaveProperty('modellingAndValidation');
      expect(payload).toEqual({
        modellingAndValidation: expect.any(Object),
        ...(reason ? { comment: { message: reason } } : {}),
      });
      await user.click(screen.getByRole('button', { name: 'Reject Review' }));
      expect(await screen.findByLabelText('Reject Reason')).toHaveValue(reason);
      expect(mocks.submitReviewCommentApi).not.toHaveBeenCalled();
    },
  );

  it('submits formal approval without the draft reject reason and resets draft data for another task', async () => {
    const user = userEvent.setup();
    mocks.getCommentApi.mockResolvedValueOnce({
      data: [{ state_code: 0, json: { comment: { message: 'Draft reject reason' } } }],
      error: null,
    });
    const target = {
      reviewId: 'draft-1',
      dataId: 'p-1',
      version: '01.00.000',
      isModel: false,
      mode: 'edit' as const,
      tabType: 'review' as const,
    };
    const detail = (reviewId: string) => (
      <AppIntlProvider>
        <ReviewDetailSheet target={{ ...target, reviewId }} onClose={vi.fn()} onSaved={vi.fn()} />
      </AppIntlProvider>
    );
    const view = render(detail('draft-1'));
    await screen.findByText('Solar Process');
    await user.click(screen.getByRole('button', { name: 'Submit Review' }));
    await waitFor(() => expect(mocks.submitReviewCommentApi).toHaveBeenCalledOnce());
    expect(mocks.submitReviewCommentApi.mock.calls[0][1]).toEqual({
      modellingAndValidation: expect.any(Object),
    });
    mocks.getCommentApi.mockResolvedValueOnce({
      data: [
        { state_code: 1, json: { reason: 'Submitted opinion' } },
        { state_code: 0, json: {} },
      ],
      error: null,
    });
    view.rerender(detail('draft-2'));
    await screen.findByText('Solar Process');
    expect(
      screen.queryByText('A saved draft has been prefilled. It has not been submitted yet.'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reject Review' }));
    expect(await screen.findByLabelText('Reject Reason')).toHaveValue('');
  });

  it('imports assignment proposals into local selections and writes only after human confirmation', async () => {
    const user = userEvent.setup();
    const first = '11111111-1111-4111-8111-111111111111';
    const second = '22222222-2222-4222-8222-222222222222';
    const unknown = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    mocks.getReviewMembersApi.mockResolvedValue({
      data: [
        { user_id: first, email: 'first@test.com', display_name: 'First', role: 'review-member' },
        {
          user_id: second,
          email: 'second@test.com',
          display_name: 'Second',
          role: 'review-member',
        },
      ],
    });
    const onSaved = vi.fn();
    const onOpenChange = vi.fn();
    const sheet = (
      open: boolean,
      tabType: 'unassigned' | 'assigned' = 'unassigned',
      reviewIds = ['r-1', 'r-2'],
    ) => (
      <AppIntlProvider>
        <SelectReviewerSheet
          open={open}
          tabType={tabType}
          reviewIds={reviewIds}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      </AppIntlProvider>
    );
    const view = render(sheet(true));
    await screen.findByText('first@test.com');
    expect(screen.queryByLabelText('Assignment proposal JSON')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Select first@test.com'));
    await user.click(screen.getByRole('button', { name: 'Import assignment proposal' }));
    expect(screen.getByRole('button', { name: 'Import assignment proposal' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const apply = async (raw: string) => {
      fireEvent.change(screen.getByLabelText('Assignment proposal JSON'), {
        target: { value: raw },
      });
      await user.click(screen.getByRole('button', { name: 'Apply proposal' }));
    };
    for (const [raw, message] of [
      ['{', 'Enter valid JSON.'],
      [
        '{}',
        'Use a reviewId and reviewerIds, or an assignments array. Every reviewer ID must be a UUID.',
      ],
      [
        JSON.stringify({ reviewId: 'other', reviewerIds: [first] }),
        'The proposal does not match any selected review task.',
      ],
      [
        JSON.stringify({ reviewerIds: [unknown] }),
        'The proposal contains no current review team members.',
      ],
    ]) {
      await apply(raw);
      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(screen.getByLabelText('Select first@test.com')).toBeChecked();
    }
    await apply(
      JSON.stringify({
        assignments: [
          { reviewId: 'r-1', reviewerIds: [second, unknown] },
          { reviewId: 'r-2', reviewerIds: [second] },
        ],
      }),
    );
    expect(screen.getByLabelText('Select first@test.com')).not.toBeChecked();
    expect(screen.getByLabelText('Select second@test.com')).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Reviewers selected: 1; matching tasks: 2.',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Unknown reviewer IDs skipped: 1.');
    expect(screen.getByRole('status')).toHaveClass('border-warning/40');
    await apply(JSON.stringify({ reviewerIds: [first, second] }));
    expect(screen.getByRole('status')).not.toHaveClass('border-warning/40');
    expect(screen.getByLabelText('Select first@test.com')).toBeChecked();
    expect(screen.queryByText(/Unknown reviewer IDs skipped/)).not.toBeInTheDocument();
    expect(mocks.assignReviewersApi).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm assignment' }));
    await waitFor(() =>
      expect(mocks.assignReviewersApi).toHaveBeenCalledExactlyOnceWith(
        ['r-1', 'r-2'],
        [first, second],
        expect.any(String),
      ),
    );
    expect(onSaved).toHaveBeenCalledOnce();
    view.rerender(sheet(false));
    view.rerender(sheet(true));
    await screen.findByText('first@test.com');
    expect(screen.queryByLabelText('Assignment proposal JSON')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import assignment proposal' }));
    expect(screen.getByLabelText('Assignment proposal JSON')).toHaveValue('');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import assignment proposal' }));
    expect(screen.queryByLabelText('Assignment proposal JSON')).not.toBeInTheDocument();
    view.rerender(sheet(true, 'assigned', ['r-1']));
    await screen.findByText('Current reviewers');
    expect(
      screen.queryByRole('button', { name: 'Import assignment proposal' }),
    ).not.toBeInTheDocument();
  });

  it('covers RejectReasonDialog, SelectReviewerSheet, ReviewProgressSheet, and RejectionDetailsSheet', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(true);
    const onOpenChange = vi.fn();
    const vReject = render(
      <AppIntlProvider>
        <RejectReasonDialog open onOpenChange={onOpenChange} onConfirm={onConfirm} />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    expect(screen.getByText('Please enter the reject reason!')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.change(screen.getByLabelText('Reject Reason'), { target: { value: 'Needs work' } });
    await user.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('Needs work'));
    vReject.unmount();

    // SelectReviewerSheet: empty members + null reviewerIds + Cancel button
    mocks.getReviewMembersApi.mockResolvedValueOnce({ data: undefined, success: true, total: 0 });
    mocks.getReviewerIdsApi.mockResolvedValueOnce(null);
    const onSaved = vi.fn();
    const vSelectEmpty = render(
      <AppIntlProvider>
        <SelectReviewerSheet
          open
          onOpenChange={onOpenChange}
          reviewIds={['r-1']}
          tabType='unassigned'
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(mocks.getReviewerIdsApi).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    vSelectEmpty.unmount();

    // SelectReviewerSheet: unassigned + assigned (invalid deadline, null deadline, revoke empty/error/ok, empty deadline save)
    const vSelect = render(
      <AppIntlProvider>
        <SelectReviewerSheet
          open
          onOpenChange={onOpenChange}
          reviewIds={['r-1']}
          tabType='unassigned'
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('rev1@test.com')).toBeInTheDocument();
    expectReviewSheet('Assign for review', ['Cancel', 'Confirm assignment']);
    await user.click(screen.getByLabelText('Select rev1@test.com'));
    await user.click(screen.getByLabelText('Select rev1@test.com'));
    await user.click(screen.getByLabelText('Select rev1@test.com'));
    fireEvent.change(screen.getByLabelText('Review Deadline'), {
      target: { value: '2026-07-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: /Confirm assignment/i }));
    await waitFor(() => expect(mocks.assignReviewersApi).toHaveBeenCalled());

    // Assigned tab with invalid deadline + missing reviewer display_name + empty revoke data + empty deadline
    mocks.getReviewerIdsByReviewId.mockResolvedValueOnce([
      { reviewer_id: 'u-1', state_code: 0 },
      { reviewer_id: 'u-missing', state_code: 1 },
    ]);
    mocks.getReviewsDetail.mockResolvedValueOnce({ deadline: 'not-a-date' });
    const assignmentFrame = vi.fn(captureLoadingFrame);
    mocks.getReviewMembersApi.mockImplementationOnce(async () => {
      assignmentFrame();
      return { data: [] };
    });
    vSelect.rerender(
      <AppIntlProvider>
        <SelectReviewerSheet
          open
          onOpenChange={onOpenChange}
          reviewIds={['r-1']}
          tabType='assigned'
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    expect(assignmentFrame).toHaveReturnedWith({ loading: true, hasSubmit: false });
    expect(screen.getByRole('button', { name: 'Confirm assignment' })).toBeDisabled();
    expect(await screen.findByText('u-missing')).toBeInTheDocument();
    mocks.revokeReviewerApi.mockResolvedValueOnce({ data: [], error: null });
    await user.click(screen.getAllByLabelText('Revoke reviewer assignment')[0]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());

    await user.click(screen.getAllByLabelText('Revoke reviewer assignment')[0]);
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText('Review Deadline'), { target: { value: '' } });
    mocks.assignReviewersApi.mockResolvedValueOnce({ data: null, error: { message: 'err' } });
    await user.click(screen.getByRole('button', { name: /Confirm assignment/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(2));

    // Assigned tab with null rawReviewers and null deadline
    mocks.getReviewerIdsByReviewId.mockResolvedValueOnce(null);
    mocks.getReviewsDetail.mockResolvedValueOnce({ deadline: null });
    vSelect.rerender(
      <AppIntlProvider>
        <SelectReviewerSheet
          open
          onOpenChange={onOpenChange}
          reviewIds={['r-2']}
          tabType='assigned'
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(mocks.getReviewsDetail).toHaveBeenCalledWith('r-2'));
    // Closed states cover useEffect early returns & null targets
    const vClosed = render(
      <AppIntlProvider>
        <SelectReviewerSheet
          open={false}
          onOpenChange={onOpenChange}
          reviewIds={[]}
          tabType='unassigned'
          onSaved={onSaved}
        />
        <ReviewProgressSheet reviewId={null} onClose={vi.fn()} />
        <RejectionDetailsSheet reviewId={null} onClose={vi.fn()} />
      </AppIntlProvider>,
    );
    vClosed.unmount();

    // Assigned tab with valid ISO deadline
    mocks.getReviewsDetail.mockResolvedValueOnce({ deadline: '2026-06-01T12:00:00Z' });
    vSelect.rerender(
      <AppIntlProvider>
        <SelectReviewerSheet
          open
          onOpenChange={onOpenChange}
          reviewIds={['r-3']}
          tabType='assigned'
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(mocks.getReviewsDetail).toHaveBeenCalledWith('r-3'));
    vSelect.unmount();

    // ReviewProgressSheet (all comment formats, unknown status, empty rows, error, Escape close)
    mocks.getCommentApi.mockResolvedValueOnce({
      data: [
        { reviewer_id: 'u-1', state_code: 1, modified_at: '2026-05-01T10:00:00Z', json: {} },
        { reviewer_id: 'u-2', state_code: -3, json: { reason: 'Direct reason' } },
        {
          reviewer_id: 'u-3',
          state_code: -3,
          json: { comment: JSON.stringify({ message: 'Parsed JSON' }) },
        },
        { reviewer_id: 'u-4', state_code: -3, json: { comment: JSON.stringify({ message: 42 }) } },
        { reviewer_id: 'u-5', state_code: -3, json: { comment: { message: 'Obj msg' } } },
        { reviewer_id: 'u-6', state_code: -3, json: { comment: 'invalid-json' } },
        { reviewer_id: 'u-7', state_code: -3, json: {} },
        { reviewer_id: 'u-8', state_code: 0, json: {} },
        { reviewer_id: 'u-9', state_code: 99, json: {} },
      ],
      error: null,
    });
    const onClose = vi.fn();
    const vProg = render(
      <AppIntlProvider>
        <ReviewProgressSheet reviewId='r-1' onClose={onClose} />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Direct reason')).toBeInTheDocument();
    expectReviewSheet('Review Progress');
    expect(screen.getByText('Parsed JSON')).toBeInTheDocument();
    expect(screen.getByText('Obj msg')).toBeInTheDocument();
    expect(screen.getByText('Unknown Status')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();

    const progressFrame = vi.fn(captureLoadingFrame);
    mocks.getCommentApi.mockImplementationOnce(async () => {
      progressFrame();
      return { data: null, error: null };
    });
    vProg.rerender(
      <AppIntlProvider>
        <ReviewProgressSheet reviewId='r-empty' onClose={onClose} />
      </AppIntlProvider>,
    );
    expect(progressFrame).toHaveReturnedWith({ loading: true, hasSubmit: false });
    await waitFor(() => expect(mocks.getCommentApi).toHaveBeenCalledTimes(2));

    mocks.getCommentApi.mockRejectedValueOnce(new Error('fail'));
    vProg.rerender(
      <AppIntlProvider>
        <ReviewProgressSheet reviewId='r-2' onClose={onClose} />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(mocks.getCommentApi).toHaveBeenCalledTimes(3));
    vProg.unmount();

    // RejectionDetailsSheet (data with admin unknown actor + empty + error + Escape)
    mocks.getReviewRejectionDetails.mockResolvedValueOnce({
      data: [
        {
          source: 'review-admin',
          actor_id: null,
          reason: 'Admin rejected',
          submitted_at: '2026-05-01T12:00:00Z',
        },
        {
          source: 'reviewer',
          actor_id: 'u-unknown',
          reviewer_status: 'revoked',
          reason: 'Revoked reviewer reject',
        },
      ],
      error: null,
    });
    const vRejDetails = render(
      <AppIntlProvider>
        <RejectionDetailsSheet reviewId='r-1' onClose={onClose} />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Admin rejected')).toBeInTheDocument();
    expect(screen.getByText('Assignment revoked')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expectReviewSheet('Rejection reasons');
    const rejectionFrame = vi.fn(captureLoadingFrame);
    mocks.getReviewRejectionDetails.mockImplementationOnce(async () => {
      rejectionFrame();
      return { data: [], error: null };
    });
    vRejDetails.rerender(
      <AppIntlProvider>
        <RejectionDetailsSheet reviewId='r-2' onClose={onClose} />
      </AppIntlProvider>,
    );
    expect(rejectionFrame).toHaveReturnedWith({ loading: true, hasSubmit: false });
    expect(await screen.findByText('No visible rejection reason')).toBeInTheDocument();
    mocks.getReviewRejectionDetails.mockResolvedValueOnce({ data: [], error: { message: 'err' } });
    vRejDetails.rerender(
      <AppIntlProvider>
        <RejectionDetailsSheet reviewId='r-3' onClose={onClose} />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(mocks.getReviewRejectionDetails).toHaveBeenCalledTimes(3));
    vRejDetails.unmount();
  });

  it('closes with the localized inline button and reloads the same review on reopen', async () => {
    const onClose = vi.fn();
    const sheet = (reviewId: string | null) => (
      <AppIntlProvider initialLocale='zh-CN'>
        <RejectionDetailsSheet reviewId={reviewId} onClose={onClose} />
      </AppIntlProvider>
    );
    const view = render(sheet('r-1'));
    await screen.findByText('Admin rejected');
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    expect(onClose).toHaveBeenCalledOnce();
    view.rerender(sheet(null));
    view.rerender(sheet('r-1'));
    expect(screen.queryByText('Admin rejected')).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    await screen.findByText('Admin rejected');
  });

  it('covers BatchReviewActions & ReviewQualityDiagnosticDialog', async () => {
    const user = userEvent.setup();
    const onFinished = vi.fn();

    // Admin batch approve & reject + preview error + noneEligible + submit error
    const vBatch = render(
      <AppIntlProvider>
        <BatchReviewActions
          role='admin'
          reviewIds={['r-1', 'r-2', 'r-3']}
          allowApprove
          getReviewName={(id) => (id === 'r-2' ? 'Named Review' : undefined)}
          onFinished={onFinished}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: /Batch approve/i }));
    expect(await screen.findByText('Named Review')).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /Batch approve/i }),
    );
    await waitFor(() => expect(onFinished).toHaveBeenCalled());

    // Reviewer batch with OPINION_ALREADY_SUBMITTED (approve, reject, comment.error, empty data, throw) + missing reason_code + partial result
    mocks.getReviewBatchEligibility.mockResolvedValueOnce({
      data: [
        { review_id: 'r-1', eligible: true, reviewer_count: 1 },
        {
          review_id: 'r-a',
          eligible: false,
          reason_code: 'OPINION_ALREADY_SUBMITTED',
          reviewer_count: 1,
        },
        {
          review_id: 'r-b',
          eligible: false,
          reason_code: 'OPINION_ALREADY_SUBMITTED',
          reviewer_count: 1,
        },
        {
          review_id: 'r-c',
          eligible: false,
          reason_code: 'OPINION_ALREADY_SUBMITTED',
          reviewer_count: 1,
        },
        {
          review_id: 'r-e',
          eligible: false,
          reason_code: 'OPINION_ALREADY_SUBMITTED',
          reviewer_count: 1,
        },
        {
          review_id: 'r-f',
          eligible: false,
          reason_code: 'OPINION_ALREADY_SUBMITTED',
          reviewer_count: 1,
        },
        { review_id: 'r-d', eligible: false, reviewer_count: 0 },
      ],
      error: null,
    });
    mocks.getCommentApi
      .mockResolvedValueOnce({ data: [{ state_code: 1 }], error: null })
      .mockResolvedValueOnce({ data: [{ state_code: -3 }], error: null })
      .mockResolvedValueOnce({ data: [], error: { message: 'c err' } })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockRejectedValueOnce(new Error('err'));
    vBatch.rerender(
      <AppIntlProvider>
        <BatchReviewActions
          role='reviewer'
          reviewIds={['r-1', 'r-a', 'r-b', 'r-c', 'r-e', 'r-f', 'r-d']}
          allowApprove
          onFinished={onFinished}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: /Batch reject/i }));
    expect(await screen.findByText(/already submitted an approve opinion/i)).toBeInTheDocument();
    expect(screen.getByText(/already submitted a reject opinion/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Reject Reason'), { target: { value: 'Batch bad' } });
    await user.click(screen.getByRole('button', { name: /Batch reject 1 items/i }));
    await waitFor(() => expect(mocks.toastWarning).toHaveBeenCalled());

    // None eligible + Cancel approve dialog + previewError + submit error (both result.error and empty data)
    mocks.getReviewBatchEligibility.mockResolvedValueOnce({
      data: [
        {
          review_id: 'r-1',
          eligible: false,
          reason_code: 'REVIEW_ALREADY_COMPLETED',
          reviewer_count: 1,
        },
      ],
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Batch approve/i }));
    const approveDialog = await screen.findByRole('dialog');
    await user.click(within(approveDialog).getByRole('button', { name: /Batch approve/i }));
    await waitFor(() => expect(mocks.toastWarning).toHaveBeenCalledTimes(2));
    await user.click(within(approveDialog).getByRole('button', { name: 'Cancel' }));

    mocks.getReviewBatchEligibility.mockResolvedValueOnce({ data: [], error: { message: 'err' } });
    await user.click(screen.getByRole('button', { name: /Batch reject/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());

    mocks.getReviewBatchEligibility.mockResolvedValueOnce({
      data: [{ review_id: 'r-1', eligible: true, reviewer_count: 1 }],
      error: null,
    });
    mocks.submitReviewerBatchDecision.mockResolvedValueOnce({
      data: [],
      error: { message: 'submit err' },
    });
    await user.click(screen.getByRole('button', { name: /Batch approve/i }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: /Batch approve/i }),
    );
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(2));
    mocks.submitReviewerBatchDecision.mockResolvedValueOnce({ data: [], error: null });
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /Batch approve/i }),
    );
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(3));
    vBatch.unmount();

    // ReviewQualityDiagnosticDialog: completed with sections + polling running -> failed -> empty + error
    const realSetInterval = window.setInterval;
    let pollFn: (() => void) | undefined;
    const intSpy = vi.spyOn(window, 'setInterval').mockImplementation(((fn: any, ms?: number) => {
      if (ms === 3000) {
        pollFn = fn;
        return 88 as any;
      }
      return realSetInterval(fn, ms);
    }) as any);

    const onClose = vi.fn();
    const vDiag = render(
      <AppIntlProvider>
        <ReviewQualityDiagnosticDialog open onClose={onClose} />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('diag-1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Data completeness/i }));
    expect(screen.getByText('Missing flow')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Numerical stability/i }));
    expect(screen.getByText('No findings in this section.')).toBeInTheDocument();

    // Start returns running -> poll triggers read -> returns failed -> retry start error
    mocks.requestReviewQualityDiagnosticApi.mockResolvedValueOnce({
      data: [{ runId: 'diag-2', status: 'running' }],
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Run quality diagnostic/i }));
    expect(await screen.findByText('diag-2')).toBeInTheDocument();

    mocks.requestReviewQualityDiagnosticApi.mockResolvedValueOnce({
      data: [
        {
          runId: 'diag-2',
          status: 'failed',
          error: { code: 'WORKER_CODE' },
          report: {
            sections: [{ key: 'completeness', status: 'clear' }],
          },
        },
      ],
      error: null,
    });
    act(() => {
      pollFn?.();
    });
    expect(await screen.findByText('WORKER_CODE')).toBeInTheDocument();

    mocks.requestReviewQualityDiagnosticApi.mockResolvedValueOnce({
      data: [],
      error: { message: 'start fail' },
    });
    await user.click(screen.getByRole('button', { name: /Run again/i }));
    expect(await screen.findByText('start fail')).toBeInTheDocument();

    mocks.requestReviewQualityDiagnosticApi.mockResolvedValueOnce({
      data: [],
      error: { message: 'read fail' },
    });
    await user.click(screen.getByRole('button', { name: /Refresh report/i }));
    expect(await screen.findByText('read fail')).toBeInTheDocument();

    mocks.requestReviewQualityDiagnosticApi.mockResolvedValueOnce({
      data: [{ runId: 'diag-3', status: 'completed', report: {} }],
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Refresh report/i }));
    expect(await screen.findByText('diag-3')).toBeInTheDocument();

    mocks.requestReviewQualityDiagnosticApi.mockResolvedValueOnce({ data: [], error: null });
    await user.click(screen.getByRole('button', { name: /Refresh report/i }));
    expect(await screen.findByText('No quality diagnostic has been run yet.')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();

    intSpy.mockRestore();
    vDiag.unmount();
  });

  it('covers DatasetPreviewHost, ReviewDetailSheet, and ReviewerProfileCard', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const tables = [
      'contacts',
      'sources',
      'unitgroups',
      'flowproperties',
      'flows',
      'processes',
      'lifecyclemodels',
    ] as const;
    const emptyPreview = render(
      <AppIntlProvider>
        <DatasetPreviewHost target={null} onClose={onClose} />
      </AppIntlProvider>,
    );
    expect(emptyPreview.container).toBeEmptyDOMElement();
    emptyPreview.unmount();

    for (const table of tables) {
      const v = render(
        <AppIntlProvider>
          <DatasetPreviewHost
            target={{ table, id: 'id-1', version: '01.00.000' }}
            onClose={onClose}
          />
        </AppIntlProvider>,
      );
      expect(screen.getByTestId(`preview-${table}`)).toBeInTheDocument();
      v.unmount();
    }

    // ReviewDetailSheet: edit process (with empty + meaningful compliance + raw rejected comment)
    mocks.getRejectedComments.mockResolvedValueOnce([
      { comment: { message: 'Old reject' } },
      { raw: 'fallback' },
    ]);
    mocks.getCommentApi.mockResolvedValueOnce({
      data: [
        {
          json: {
            modellingAndValidation: {
              validation: { review: [{ '@type': 'Independent external review' }] },
              complianceDeclarations: { compliance: [{}] },
            },
          },
        },
        {
          json: {
            modellingAndValidation: {
              complianceDeclarations: {
                compliance: [{ 'common:approvalOfOverallCompliance': 'Fully compliant' }],
              },
            },
          },
        },
      ],
      error: null,
    });
    const onSaved = vi.fn();
    const vDetail = render(
      <AppIntlProvider>
        <ReviewDetailSheet
          target={{
            reviewId: 'r-1',
            dataId: 'p-1',
            version: '01.00.000',
            isModel: false,
            mode: 'edit',
            tabType: 'review',
          }}
          onClose={onClose}
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Solar Process')).toBeInTheDocument();
    // Open Rejection reasons tab to render both comment.message and JSON.stringify fallback
    await user.click(screen.getByRole('tab', { name: /Rejection reasons/i }));
    expect(screen.getByText('Old reject')).toBeInTheDocument();
    expect(screen.getByText(/"raw":"fallback"/)).toBeInTheDocument();
    const header = expectReviewSheet('Review Process', [
      'Reject Review',
      'Temporary Save',
      'Submit Review',
    ]);
    const viewData = within(header).getByRole('button', { name: 'View data' });
    expect(header.querySelector('[data-slot="sheet-title"]')).not.toContainElement(viewData);
    expect(viewData.nextElementSibling).toHaveClass('h-5', 'w-px', 'bg-border');
    // View data button opens DatasetPreviewHost
    await user.click(screen.getByRole('button', { name: /View data/i }));
    const preview = screen.getByTestId('preview-processes');
    expect(preview).toHaveAttribute('data-presentation', 'embedded');
    expect(preview.parentElement).toHaveClass(
      'flex',
      'min-h-0',
      'overflow-hidden',
      'xl:col-span-7',
    );
    expect(header.nextElementSibling).toHaveClass(
      'grid',
      'grid-rows-2',
      'overflow-hidden',
      'xl:grid-cols-12',
      'xl:grid-rows-1',
    );
    expect(preview.parentElement!.nextElementSibling).toHaveClass(
      'overflow-y-auto',
      'xl:col-span-5',
    );
    expect(header.nextElementSibling!.nextElementSibling).toContainElement(
      screen.getByRole('button', { name: 'Submit Review' }),
    );
    expect(within(header).getByRole('button', { name: 'View data' })).toBe(viewData);
    fireEvent.click(screen.getByText('CloseProcessPreview'));

    // Temporary save (error then success)
    mocks.saveReviewCommentDraftApi.mockResolvedValueOnce({
      data: null,
      error: { message: 'err' },
    });
    await user.click(screen.getByRole('button', { name: /Temporary Save/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: /Temporary Save/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

    // Reject (error then success)
    await user.click(screen.getByRole('button', { name: /Reject Review/i }));
    fireEvent.change(screen.getByLabelText('Reject Reason'), { target: { value: 'Not ready' } });
    mocks.submitReviewCommentApi.mockResolvedValueOnce({ data: null, error: { message: 'err' } });
    await user.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledTimes(2));

    // Submit review: invalid -> underReview problem -> problemNodes -> null path error -> success
    mocks.validateCommentApproval.mockImplementationOnce(
      (_j: any, _k: any, _r: any, _i: any, cb: any) => {
        cb('complianceDeclarations');
        return { valid: false };
      },
    );
    await user.click(screen.getByRole('button', { name: /Submit Review/i }));
    mocks.checkReferences.mockImplementationOnce(
      async (_r: any, _m: any, _t: any, _un: any, underReview: any[]) => {
        underReview.push({ '@refObjectId': 'ur-1', '@version': '01.00.000', '@type': 'flow' });
        return null;
      },
    );
    await user.click(screen.getByRole('button', { name: /Submit Review/i }));
    expect(await screen.findByText('Review submission blocked')).toBeInTheDocument();

    mocks.checkReferences.mockResolvedValueOnce({
      findProblemNodes: () => [{ '@refObjectId': 'bad', '@version': '01.00.000' }],
    });
    await user.click(screen.getByRole('button', { name: /Submit Review/i }));
    expect(await screen.findByText('Review submission blocked')).toBeInTheDocument();

    mocks.checkReferences.mockResolvedValueOnce(null);
    mocks.submitReviewCommentApi.mockResolvedValueOnce({ data: null, error: { message: 'err' } });
    await user.click(screen.getByRole('button', { name: /Submit Review/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(3));

    await user.click(screen.getByRole('button', { name: /Submit Review/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledTimes(3));

    // Rerender as edit mode for lifecycle model with empty comment/detail fallback -> preview lifecyclemodels + submit model
    const detailFrame = vi.fn(captureLoadingFrame);
    mocks.getLifeCycleModelDetail.mockImplementationOnce(async () => {
      detailFrame();
      return { data: {} };
    });
    mocks.getCommentApi.mockResolvedValueOnce({ data: null, error: null });
    vDetail.rerender(
      <AppIntlProvider>
        <ReviewDetailSheet
          target={{
            reviewId: 'r-2',
            dataId: 'm-1',
            version: '01.00.000',
            isModel: true,
            mode: 'edit',
            tabType: 'review',
          }}
          onClose={onClose}
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    expect(detailFrame).toHaveReturnedWith({ loading: true, hasSubmit: false });
    expect(screen.queryByText('Solar Process')).not.toBeInTheDocument();
    expect(await screen.findByText('m-1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /View data/i }));
    expect(screen.getByTestId('preview-lifecyclemodels')).toHaveAttribute(
      'data-presentation',
      'embedded',
    );
    await user.click(screen.getByRole('button', { name: /Submit Review/i }));
    await waitFor(() => expect(mocks.validateCommentApproval).toHaveBeenCalled());

    // Rerender as view mode for reviewer-rejected process with empty comments & null rejectedComments -> Escape close
    mocks.getProcessDetail.mockResolvedValueOnce({ data: { stateCode: 20 } });
    mocks.getCommentApi.mockResolvedValueOnce({ data: [], error: null });
    mocks.getRejectedComments.mockResolvedValueOnce(null);
    vDetail.rerender(
      <AppIntlProvider>
        <ReviewDetailSheet
          target={{
            reviewId: 'r-3',
            dataId: 'p-3',
            version: '01.00.000',
            isModel: false,
            mode: 'view',
            tabType: 'reviewer-rejected',
          }}
          onClose={onClose}
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    await screen.findByTestId('validation-view');
    expect(screen.getByText('p-3', { selector: 'strong' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
    // Rerender as assigned tab (isReviewerScope=false) and then target=null (closed state)
    vDetail.rerender(
      <AppIntlProvider>
        <ReviewDetailSheet
          target={{
            reviewId: 'r-4',
            dataId: 'm-1',
            version: '01.00.000',
            isModel: true,
            mode: 'view',
            tabType: 'assigned',
          }}
          onClose={onClose}
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Solar Model')).toBeInTheDocument();
    vDetail.rerender(
      <AppIntlProvider>
        <ReviewDetailSheet target={null} onClose={onClose} onSaved={onSaved} />
      </AppIntlProvider>,
    );
    vDetail.unmount();

    // ReviewerProfileCard: loading, error + retry, create (validation + fill + cancel publish + confirm publish + exception), update (Needs update badge + empty contactInfo + publish only ok + bind fallback error)
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const vProf = render(
      <AppIntlProvider>
        <ReviewerProfileCard status={null} loading error={null} onRefresh={onRefresh} />
      </AppIntlProvider>,
    );
    vProf.rerender(
      <AppIntlProvider>
        <ReviewerProfileCard
          status={null}
          loading={false}
          error={new Error('boom')}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRefresh).toHaveBeenCalled();

    // Create mode: validation -> add shortName & name -> Validate and publish -> Cancel -> Validate and publish -> exception -> Confirm success
    vProf.rerender(
      <AppIntlProvider>
        <ReviewerProfileCard
          status={{ status: 'missing', ready: false, contact: null, dataset: null } as any}
          loading={false}
          error={null}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: /Create reviewer profile/i }));
    expectReviewSheet('Create reviewer profile', ['Cancel', 'Validate and publish']);
    await user.click(screen.getByRole('button', { name: /Validate and publish/i }));
    expect(
      screen.getAllByText(/Complete and publish your reviewer profile/i).length,
    ).toBeGreaterThan(0);
    // Add the missing translations using the field-specific menus.
    for (const menu of screen
      .getAllByRole('button', { name: /Language options for/ })
      .slice(0, 2)) {
      await user.click(menu);
      await user.click(screen.getByRole('menuitem', { name: 'Add 简体中文' }));
    }
    await user.click(screen.getByRole('button', { name: /Validate and publish/i }));
    const pubDialog = await screen.findByRole('dialog');
    await user.click(within(pubDialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: /Validate and publish/i }));
    mocks.activateReviewerContact.mockRejectedValueOnce(new Error('net boom'));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: /^Confirm$/i }),
    );
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /^Confirm$/i }),
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

    // Update mode with ready=false (Needs update badge) + empty contactInformation fallback
    vProf.rerender(
      <AppIntlProvider>
        <ReviewerProfileCard
          status={
            {
              status: 'invalid',
              ready: false,
              contact: { '@refObjectId': 'c-0', '@version': '01.00.000' },
              dataset: { json_ordered: { contactDataSet: {} } },
            } as any
          }
          loading={false}
          error={null}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('Update required')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Update reviewer profile/i }));
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Update mode with ready=true contact -> publish only (error without message -> success) + publish and bind
    vProf.rerender(
      <AppIntlProvider>
        <ReviewerProfileCard
          status={
            {
              status: 'ready',
              ready: true,
              contact: { '@refObjectId': 'c-1', '@version': '01.00.000' },
              dataset: {
                json_ordered: {
                  contactDataSet: {
                    contactInformation: {
                      dataSetInformation: {
                        'common:shortName': [{ '@xml:lang': 'en', '#text': 'Rev' }],
                        'common:name': [{ '@xml:lang': 'en', '#text': 'Reviewer Name' }],
                        email: 'rev@test.com',
                      },
                    },
                  },
                },
              },
            } as any
          }
          loading={false}
          error={null}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('Reviewer Name')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Update reviewer profile/i }));
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    fireEvent.change(screen.getByLabelText(/E-?mail/i), { target: { value: 'new@test.com' } });
    await user.click(screen.getByRole('button', { name: /Validate and publish/i }));
    mocks.activateReviewerContact.mockResolvedValueOnce({ data: { ok: false }, error: null });
    await user.click(screen.getByRole('button', { name: /Publish only/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: /Publish only/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Update reviewer profile/i }));
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    await user.click(screen.getByRole('button', { name: /Validate and publish/i }));
    await user.click(screen.getByRole('button', { name: /Publish and bind/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    vProf.unmount();
  });
  it('lets a reviewer approve chosen linked pending references after the root task succeeds', async () => {
    const user = userEvent.setup();
    mocks.getRootReviewReferenceProgress.mockResolvedValue({
      data: [
        {
          reference_review_id: 'linked-1',
          state_code: 20,
          actor_comment_state_code: 0,
          target_table: 'flows',
          data_version: '01.00.000',
          data_name: { baseName: [{ '@xml:lang': 'en', '#text': 'Linked flow' }] },
        },
      ],
      error: null,
    });
    mocks.getReviewBatchEligibility.mockResolvedValue({
      data: [{ review_id: 'linked-1', eligible: true }],
      error: null,
    });
    mocks.submitReviewerBatchDecision.mockResolvedValue({
      data: [{ summary: { succeeded: 1, failed: 0 } }],
      error: null,
    });
    const onSaved = vi.fn();
    render(
      <AppIntlProvider>
        <ReviewDetailSheet
          target={{
            reviewId: 'root-1',
            dataId: 'p-1',
            version: '01.00.000',
            isModel: false,
            mode: 'edit',
            tabType: 'review',
          }}
          onClose={vi.fn()}
          onSaved={onSaved}
        />
      </AppIntlProvider>,
    );
    await screen.findByText('Solar Process');
    await user.click(screen.getByRole('button', { name: /Submit Review/i }));
    await screen.findByRole('checkbox', { name: 'Linked flow' });
    expect(mocks.submitReviewCommentApi).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Submit current and 1 linked/i }));
    await waitFor(() =>
      expect(mocks.submitReviewerBatchDecision).toHaveBeenCalledWith(
        ['linked-1'],
        'approve',
        undefined,
      ),
    );
    expect(mocks.submitReviewCommentApi.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.submitReviewerBatchDecision.mock.invocationCallOrder[0],
    );
    expect(onSaved).toHaveBeenCalledOnce();
  });
  it('retries linked reads, rejects only checked references, and reports partial completion without replaying the root', async () => {
    const user = userEvent.setup();
    mocks.getRootReviewReferenceProgress
      .mockResolvedValueOnce({ data: [], error: {} })
      .mockResolvedValue({
        data: [
          {
            reference_review_id: 'linked-1',
            state_code: 1,
            actor_comment_state_code: 0,
            target_table: 'flows',
            data_version: '01.00.000',
            data_name: { baseName: [{ '@xml:lang': 'en', '#text': 'Linked flow' }] },
          },
          {
            reference_review_id: 'linked-2',
            state_code: 1,
            actor_comment_state_code: 0,
            target_table: 'sources',
            data_version: '01.00.000',
            data_name: { baseName: [{ '@xml:lang': 'en', '#text': 'Linked source' }] },
          },
        ],
        error: null,
      });
    mocks.getReviewBatchEligibility.mockResolvedValue({
      data: [
        { review_id: 'linked-1', eligible: true },
        { review_id: 'linked-2', eligible: true },
      ],
      error: null,
    });
    mocks.submitReviewerBatchDecision.mockResolvedValue({
      data: [{ summary: { succeeded: 0, failed: 1 } }],
      error: null,
    });
    const close = vi.fn();
    const saved = vi.fn();
    render(
      <AppIntlProvider>
        <ReviewDetailSheet
          target={{
            reviewId: 'root-1',
            dataId: 'p-1',
            version: '01.00.000',
            isModel: false,
            mode: 'edit',
            tabType: 'review',
          }}
          onClose={close}
          onSaved={saved}
        />
      </AppIntlProvider>,
    );
    await screen.findByText('Solar Process');
    await user.click(screen.getByRole('button', { name: /Reject Review/i }));
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Linked source' }));
    fireEvent.change(screen.getByLabelText('Reject Reason'), {
      target: { value: 'Needs evidence' },
    });
    await user.click(screen.getByRole('button', { name: /Confirm Reject/ }));
    await waitFor(() =>
      expect(mocks.submitReviewerBatchDecision).toHaveBeenCalledWith(
        ['linked-1'],
        'reject',
        'Needs evidence',
      ),
    );
    expect(mocks.submitReviewCommentApi).toHaveBeenCalledOnce();
    expect(mocks.submitReviewCommentApi).toHaveBeenCalledWith(
      'root-1',
      expect.objectContaining({ comment: { message: 'Needs evidence' } }),
      -3,
    );
    expect(mocks.toastWarning).toHaveBeenCalledWith(
      expect.stringContaining('0 succeeded, 1 failed'),
    );
    expect(close).toHaveBeenCalledOnce();
    expect(saved).toHaveBeenCalledOnce();
  });

  it('keeps linked approval open after a root failure, supports retry/current-only, and cancels without writing', async () => {
    const user = userEvent.setup();
    mocks.getRootReviewReferenceProgress.mockResolvedValue({ data: [], error: {} });
    render(
      <AppIntlProvider>
        <ReviewDetailSheet
          target={{
            reviewId: 'root-1',
            dataId: 'p-1',
            version: '01.00.000',
            isModel: true,
            mode: 'edit',
            tabType: 'review',
          }}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppIntlProvider>,
    );
    await screen.findByText('Solar Model');
    await user.click(screen.getByRole('button', { name: /Submit Review/ }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(mocks.submitReviewCommentApi).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Submit Review/ }));
    await screen.findByRole('button', { name: 'Submit current only' });
    mocks.submitReviewCommentApi.mockRejectedValueOnce(new Error('offline'));
    await user.click(screen.getByRole('button', { name: 'Submit current only' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Submit current only' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Submit current only' }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    expect(mocks.submitReviewerBatchDecision).not.toHaveBeenCalled();
  });

  it.each([
    ['temporary', 'success'],
    ['temporary', 'failure'],
    ['reject-root', 'success'],
    ['reject-root', 'failure'],
    ['reject-linked', 'success'],
    ['approve-user', 'success'],
    ['approve-references', 'success'],
    ['approve-load', 'success'],
    ['approve-root', 'success'],
    ['approve-root', 'failure'],
    ['approve-linked', 'success'],
    ['confirm-root', 'failure'],
  ])(
    'abandons obsolete %s %s callbacks after the reviewed task changes',
    async (stage, outcome) => {
      const user = userEvent.setup();
      let resolve!: (value: unknown) => void;
      let reject!: (reason: unknown) => void;
      const pending = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
      });
      const held =
        stage === 'temporary'
          ? mocks.saveReviewCommentDraftApi
          : stage === 'approve-user'
            ? mocks.getUserTeamId
            : stage === 'approve-references'
              ? mocks.checkReferences
              : stage === 'approve-load'
                ? mocks.getRootReviewReferenceProgress
                : stage.endsWith('linked')
                  ? mocks.submitReviewerBatchDecision
                  : mocks.submitReviewCommentApi;
      if (stage.endsWith('linked'))
        mocks.getRootReviewReferenceProgress.mockResolvedValue({
          data: [
            {
              reference_review_id: 'linked-1',
              state_code: 1,
              actor_comment_state_code: 0,
              target_table: 'flows',
              data_version: '01.00.000',
              data_name: {},
            },
          ],
          error: null,
        });
      if (stage === 'confirm-root')
        mocks.getRootReviewReferenceProgress.mockResolvedValue({ data: [], error: {} });
      mocks.getReviewBatchEligibility.mockResolvedValue({
        data: [{ review_id: 'linked-1', eligible: true }],
        error: null,
      });
      held.mockImplementationOnce(() => pending);
      const saved = vi.fn();
      const close = vi.fn();
      const target = {
        reviewId: 'root-1',
        dataId: 'p-1',
        version: '01.00.000',
        isModel: false,
        mode: 'edit' as const,
        tabType: 'review' as const,
      };
      const view = render(
        <AppIntlProvider>
          <ReviewDetailSheet target={target} onClose={close} onSaved={saved} />
        </AppIntlProvider>,
      );
      await screen.findByText('Solar Process');
      const waitForReadyRejectDialog = () =>
        waitFor(() => expect(screen.getByRole('button', { name: /Confirm Reject/ })).toBeEnabled());
      if (stage === 'temporary')
        await user.click(screen.getByRole('button', { name: /Temporary Save/ }));
      else if (stage.startsWith('reject')) {
        await user.click(screen.getByRole('button', { name: /Reject Review/ }));
        await waitForReadyRejectDialog();
        fireEvent.change(screen.getByLabelText('Reject Reason'), { target: { value: 'reason' } });
        await user.click(screen.getByRole('button', { name: /Confirm Reject/ }));
      } else {
        await user.click(screen.getByRole('button', { name: /Submit Review/ }));
        if (stage === 'approve-linked')
          await user.click(await screen.findByRole('button', { name: /Submit current and/ }));
        if (stage === 'confirm-root')
          await user.click(await screen.findByRole('button', { name: 'Submit current only' }));
      }
      await waitFor(() => expect(held).toHaveBeenCalled());
      view.rerender(
        <AppIntlProvider>
          <ReviewDetailSheet target={null} onClose={close} onSaved={saved} />
        </AppIntlProvider>,
      );
      await act(async () => {
        if (outcome === 'failure') reject(new Error('obsolete'));
        else
          resolve(
            stage === 'approve-user'
              ? 'team'
              : stage === 'approve-references'
                ? { findProblemNodes: () => [] }
                : stage === 'approve-load'
                  ? { data: [], error: null }
                  : stage.endsWith('linked')
                    ? { data: [{ summary: { succeeded: 1, failed: 0 } }], error: null }
                    : { data: [{}], error: null },
          );
      });
      expect(saved).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      expect(mocks.toastError).not.toHaveBeenCalled();
      expect(mocks.toastSuccess).not.toHaveBeenCalled();
    },
  );
  it('prevents reentrant saves, review preparation, confirmation and rejection writes', async () => {
    const user = userEvent.setup();
    const target = {
      reviewId: 'root-1',
      dataId: 'p-1',
      version: '01.00.000',
      isModel: false,
      mode: 'edit' as const,
      tabType: 'review' as const,
    };
    const close = vi.fn();
    render(
      <AppIntlProvider>
        <ReviewDetailSheet target={target} onClose={close} onSaved={vi.fn()} />
      </AppIntlProvider>,
    );
    await screen.findByText('Solar Process');
    act(() => {
      mocks.capturedApprove!();
    });
    expect(mocks.submitReviewCommentApi).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledTimes(2);
    close.mockClear();
    let finish!: (value: unknown) => void;
    mocks.saveReviewCommentDraftApi.mockImplementationOnce(() => {
      fireEvent.click(screen.getByRole('button', { name: /Temporary Save/ }));
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    fireEvent.click(screen.getByRole('button', { name: /Temporary Save/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await act(async () => {
      await mocks.capturedReject!('must not submit');
    });
    expect(close).not.toHaveBeenCalled();
    expect(mocks.saveReviewCommentDraftApi).toHaveBeenCalledOnce();
    expect(mocks.submitReviewCommentApi).not.toHaveBeenCalled();
    await act(async () => {
      finish({ data: [{}], error: null });
    });
    mocks.getUserTeamId.mockImplementationOnce(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Submit Review/ }));
      return 'team';
    });
    mocks.getRootReviewReferenceProgress.mockResolvedValue({ data: [], error: {} });
    fireEvent.click(screen.getByRole('button', { name: /Submit Review/ }));
    await screen.findByRole('button', { name: 'Submit current only' });
    expect(mocks.getUserTeamId).toHaveBeenCalledOnce();
    mocks.submitReviewCommentApi.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    act(() => {
      mocks.capturedApprove!();
      mocks.capturedApprove!();
    });
    expect(mocks.submitReviewCommentApi).toHaveBeenCalledOnce();
    await act(async () => {
      finish({ data: [{}], error: null });
    });
    expect(mocks.submitReviewerBatchDecision).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Reject Review/ }));
    await screen.findByRole('button', { name: /Confirm Reject/ });
  });

  it('reject reason confirmation rejects reentrant clicks and stays disabled until references finish loading', async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    const confirm = vi.fn().mockImplementation(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }));
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    const view = render(
      <AppIntlProvider>
        <RejectReasonDialog open onOpenChange={vi.fn()} onConfirm={confirm} confirmDisabled />
      </AppIntlProvider>,
    );
    expect(screen.getByRole('button', { name: 'Confirm Reject' })).toBeDisabled();
    view.rerender(
      <AppIntlProvider>
        <RejectReasonDialog open onOpenChange={vi.fn()} onConfirm={confirm} />
      </AppIntlProvider>,
    );
    await user.type(screen.getByLabelText('Reject Reason'), 'reason');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Confirm Reject' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await act(async () => {
      finish();
    });
  });
});

it('keeps the review identity and keyboard tabs usable while deferring the field grid', async () => {
  vi.useFakeTimers();
  const pending = deferred<unknown>();
  mocks.getProcessDetail.mockReturnValueOnce(pending.promise);
  mocks.getCommentApi.mockResolvedValueOnce({ data: [] });
  render(
    <AppIntlProvider>
      <ReviewDetailSheet
        target={{
          dataId: 'pending-id',
          reviewId: 'pending-review',
          version: '01.00.003',
          mode: 'view',
          isModel: false,
          tabType: 'assigned',
        }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    </AppIntlProvider>,
  );
  expect(screen.getByText('pending-id')).toBeVisible();
  expect(screen.getByText('01.00.003')).toBeVisible();
  expect(screen.getByText('Process')).toBeVisible();
  const tab = screen.getByRole('tab', { name: 'Compliance declarations' });
  expect(screen.getByRole('tab', { name: 'Validation' })).toBeVisible();
  fireEvent.keyDown(tab, { key: 'Enter' });
  expect(tab).toHaveAttribute('aria-selected', 'true');
  act(() => vi.advanceTimersByTime(299));
  expect(document.querySelector('[data-slot="skeleton"]')).toBeNull();
  expect(screen.queryByTestId('compliance-view')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  const panel = screen.getByRole('tabpanel');
  expect(panel.querySelectorAll('dl')).toHaveLength(2);
  panel.focus();
  await act(async () => pending.resolve({ data: {} }));
  expect(panel).toHaveFocus();
  expect(screen.getByTestId('compliance-view').closest('.surface-reveal')).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Compliance declarations' })).toBe(tab);
});

it('reserves the reviewer card, then shows its header and paired fields until loaded', () => {
  vi.useFakeTimers();
  const card = (loading: boolean) => (
    <AppIntlProvider>
      <ReviewerProfileCard loading={loading} error={null} status={null} onRefresh={vi.fn()} />
    </AppIntlProvider>
  );
  const { container, rerender } = render(card(true));
  expect(container.querySelector('[data-slot="card"]')).toHaveAttribute('aria-busy', 'true');
  act(() => vi.advanceTimersByTime(299));
  expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(
    container.querySelectorAll('[data-slot="card-header"] [data-slot="skeleton"]'),
  ).toHaveLength(2);
  expect(
    container.querySelectorAll('[data-slot="card-content"] [data-slot="skeleton"]'),
  ).toHaveLength(8);
  rerender(card(false));
  expect(screen.getByText('Reviewer profile').closest('[data-slot="card"]')).toHaveClass(
    'surface-reveal',
  );
});
