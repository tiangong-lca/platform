import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '../../components/shared/deferred';

const mocks = vi.hoisted(() => ({
  getReviewUserRoleApi: vi.fn(),
  getReviewerContactStatus: vi.fn(),
  getReviewsTableDataOfReviewAdmin: vi.fn(),
  getReviewsTableDataOfReviewMember: vi.fn(),
  getReviewsTableDataOfReviewerWorkload: vi.fn(),
  getRootReviewReferenceProgress: vi.fn(),
  getReviewBatchEligibility: vi.fn(),
  approveReviewApi: vi.fn(),
  rejectReviewApi: vi.fn(),
  submitSimpleReviewDecision: vi.fn(),
  getUserManageTableData: vi.fn(),
  updateRoleApi: vi.fn(),
  delRoleApi: vi.fn(),
  addReviewMemberApi: vi.fn(),
  getUserInfoByEmail: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/roles/api', () => ({
  getReviewUserRoleApi: (...args: unknown[]) => mocks.getReviewUserRoleApi(...args),
  getUserManageTableData: (...args: unknown[]) => mocks.getUserManageTableData(...args),
  updateRoleApi: (...args: unknown[]) => mocks.updateRoleApi(...args),
  delRoleApi: (...args: unknown[]) => mocks.delRoleApi(...args),
  addReviewMemberApi: (...args: unknown[]) => mocks.addReviewMemberApi(...args),
}));

vi.mock('@/services/reviewerContacts/api', () => ({
  getReviewerContactStatus: (...args: unknown[]) => mocks.getReviewerContactStatus(...args),
}));

vi.mock('@/services/reviews/api', () => ({
  getReviewsTableDataOfReviewAdmin: (...args: unknown[]) =>
    mocks.getReviewsTableDataOfReviewAdmin(...args),
  getReviewsTableDataOfReviewMember: (...args: unknown[]) =>
    mocks.getReviewsTableDataOfReviewMember(...args),
  getReviewsTableDataOfReviewerWorkload: (...args: unknown[]) =>
    mocks.getReviewsTableDataOfReviewerWorkload(...args),
  getRootReviewReferenceProgress: (...args: unknown[]) =>
    mocks.getRootReviewReferenceProgress(...args),
  getReviewBatchEligibility: (...args: unknown[]) => mocks.getReviewBatchEligibility(...args),
  approveReviewApi: (...args: unknown[]) => mocks.approveReviewApi(...args),
  rejectReviewApi: (...args: unknown[]) => mocks.rejectReviewApi(...args),
  submitSimpleReviewDecision: (...args: unknown[]) => mocks.submitSimpleReviewDecision(...args),
}));

vi.mock('@/services/users/api', () => ({
  getUserInfoByEmail: (...args: unknown[]) => mocks.getUserInfoByEmail(...args),
}));

vi.mock('@/features/review/ReviewDialogs', async (original) => ({
  ...(await original<typeof import('@/features/review/ReviewDialogs')>()),
  BatchReviewActions: ({ getReviewName, onFinished }: any) => (
    <button
      type='button'
      onClick={() => {
        getReviewName?.('rev-1');
        onFinished([]);
      }}
    >
      MockBatchAction
    </button>
  ),
  RejectReasonDialog: ({ open, onConfirm, onOpenChange }: any) =>
    open ? (
      <div data-testid='mock-reject-dialog'>
        <button
          type='button'
          onClick={async () => {
            await onConfirm('Reason X');
            onOpenChange(false);
          }}
        >
          ConfirmMockReject
        </button>
      </div>
    ) : null,
  RejectionDetailsSheet: ({ reviewId, onClose }: any) =>
    reviewId ? (
      <div data-testid='mock-rejection-details'>
        {reviewId}
        <button type='button' onClick={onClose}>
          CloseRej
        </button>
      </div>
    ) : null,
  ReviewProgressSheet: ({ reviewId, onClose }: any) =>
    reviewId ? (
      <div data-testid='mock-progress-sheet'>
        {reviewId}
        <button type='button' onClick={onClose}>
          CloseProg
        </button>
      </div>
    ) : null,
  ReviewQualityDiagnosticDialog: ({ open, onClose }: any) =>
    open ? (
      <div data-testid='mock-diagnostic-dialog'>
        <button type='button' onClick={onClose}>
          CloseDiag
        </button>
      </div>
    ) : null,
  SelectReviewerSheet: ({ open, onSaved, onOpenChange }: any) =>
    open ? (
      <div data-testid='mock-select-reviewer'>
        <button
          type='button'
          onClick={() => {
            onSaved();
            onOpenChange(false);
          }}
        >
          SaveReviewer
        </button>
      </div>
    ) : null,
}));

vi.mock('@/features/review/ReviewDetailSheet', () => ({
  DatasetPreviewHost: ({ target, onClose }: any) =>
    target ? (
      <div data-testid='mock-dataset-preview'>
        {target.id}
        <button type='button' onClick={onClose}>
          ClosePreview
        </button>
      </div>
    ) : null,
  ReviewDetailSheet: ({ target, onSaved, onClose }: any) =>
    target ? (
      <div data-testid='mock-review-detail'>
        {target.reviewId}
        <button
          type='button'
          onClick={() => {
            onSaved();
            onClose();
          }}
        >
          SaveDetail
        </button>
      </div>
    ) : null,
  ReviewerProfileCard: ({ status }: any) => (
    <div data-testid='mock-reviewer-profile'>{status?.ready ? 'Ready' : 'Incomplete'}</div>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
  },
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ReviewPage } from '@/features/review/ReviewPage';
import {
  isExpandableRootReview,
  isReferenceMatchingReviewTab,
  isReviewTargetTableCompatible,
  ReviewQueuePanel,
} from '@/features/review/ReviewQueuePanel';

const sampleReviewRows = [
  {
    id: 'rev-1',
    name: 'Process Review 1',
    userName: 'Alice',
    createAt: '2026-05-01T00:00:00Z',
    deadline: '2026-06-01T00:00:00Z',
    stateCode: 1,
    reviewKind: 'root',
    targetTable: 'processes',
    isFromLifeCycle: false,
    reviewerCount: 1,
    completedReviewerCount: 1,
    approveOpinionCount: 1,
    rejectOpinionCount: 0,
    hasRejectionInfo: true,
    actorHasRejectionInfo: true,
    actorCommentStateCode: -3,
    json: { data: { id: 'proc-1', version: '01.00.000' } },
  },
  {
    id: 'rev-2',
    name: 'Flow Review 2',
    userName: 'Bob',
    createAt: '2026-05-02T00:00:00Z',
    stateCode: 2,
    reviewKind: 'reference',
    targetTable: 'flows',
    isFromLifeCycle: false,
    reviewerCount: 0,
    completedReviewerCount: 0,
    actorCommentStateCode: 1,
    json: { data: { id: 'flow-1', version: '01.00.000' } },
  },
  {
    id: 'rev-3',
    name: 'Pending Flow 3',
    userName: 'Carol',
    stateCode: -1,
    reviewKind: 'root',
    targetTable: 'contacts',
    reviewerCount: 1,
    approveOpinionCount: 0,
    actorCommentStateCode: 0,
    json: { data: { id: 'c-1', version: '01.00.000' } },
  },
  {
    id: 'rev-4',
    name: 'Sparse Model Review',
    userName: 'Dave',
    stateCode: 1,
    reviewKind: 'root',
    isFromLifeCycle: true,
    reviewerCount: 1,
    json: { data: { id: 'm-4' } },
  },
  {
    id: 'rev-5',
    name: 'No Reviewer Count',
    userName: 'Eve',
    stateCode: 1,
    reviewKind: 'reference',
    json: {},
  },
  {
    id: 'rev-6',
    name: 'Expandable Model Review',
    userName: 'Frank',
    stateCode: 1,
    reviewKind: 'root',
    targetTable: 'lifecyclemodels',
    isFromLifeCycle: true,
    reviewerCount: 1,
    approveOpinionCount: 1,
    json: { data: { id: 'm-6' } },
  },
];

describe('Phase 6D ReviewPage, ReviewQueuePanel & ReviewMembersTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getReviewUserRoleApi.mockResolvedValue({ user_id: 'admin-1', role: 'review-admin' });
    mocks.getReviewerContactStatus.mockResolvedValue({
      data: { status: 'ready', ready: true },
      error: null,
    });
    mocks.getReviewsTableDataOfReviewAdmin.mockResolvedValue({
      data: sampleReviewRows,
      success: true,
      total: 25,
    });
    mocks.getReviewsTableDataOfReviewMember.mockResolvedValue({
      data: sampleReviewRows,
      success: true,
      total: 3,
    });
    mocks.getReviewsTableDataOfReviewerWorkload.mockResolvedValue({
      data: sampleReviewRows.slice(0, 1),
      success: true,
      total: 1,
    });
    mocks.getRootReviewReferenceProgress.mockResolvedValue({
      data: [
        {
          reference_review_id: 'ref-1',
          target_table: 'flows',
          data_id: 'f-1',
          data_version: '01.00.000',
          data_name: { baseName: [{ '@xml:lang': 'en', '#text': 'Coal Flow' }] },
          state_code: 0,
          reviewer_count: 1,
          completed_reviewer_count: 1,
        },
        {
          reference_review_id: 'ref-2',
          target_table: 'flows',
          data_id: 'f-2',
          data_version: '01.00.000',
          state_code: 1,
          reviewer_count: 1,
          completed_reviewer_count: 1,
        },
      ],
      error: null,
    });
    mocks.getReviewBatchEligibility.mockResolvedValue({
      data: [{ review_id: 'ref-2', approve_opinion_count: 1, reject_opinion_count: 0 }],
      error: null,
    });
    mocks.approveReviewApi.mockResolvedValue({ data: [{}], error: null });
    mocks.rejectReviewApi.mockResolvedValue({ data: [{}], error: null });
    mocks.submitSimpleReviewDecision.mockResolvedValue({ data: [{}], error: null });
    mocks.getUserManageTableData.mockResolvedValue({
      data: [
        {
          team_id: 't-1',
          user_id: 'm-1',
          email: 'member@test.com',
          display_name: 'Member One',
          role: 'review-member',
          pendingCount: 2,
          reviewedCount: 1,
        },
        {
          team_id: 't-1',
          user_id: 'a-1',
          email: 'admin@test.com',
          display_name: 'Admin One',
          role: 'review-admin',
          pendingCount: 0,
          reviewedCount: 0,
        },
      ],
      success: true,
      total: 2,
    });
    mocks.updateRoleApi.mockResolvedValue({ error: null });
    mocks.delRoleApi.mockResolvedValue({ error: null });
    mocks.getUserInfoByEmail.mockResolvedValue({ success: true, user: { id: 'new-u' } });
    mocks.addReviewMemberApi.mockResolvedValue({ success: true, error: null });
  });

  it.each([
    { targetTable: 'processes', cached: false },
    { targetTable: 'lifecyclemodels', cached: false },
    { targetTable: 'processes', cached: true },
  ])(
    'warns about all unpublished references for $targetTable (cached=$cached) without approving automatically',
    async ({ targetTable, cached }) => {
      const user = userEvent.setup();
      mocks.getReviewsTableDataOfReviewAdmin.mockResolvedValue({
        data: [{ ...sampleReviewRows[0], targetTable }],
        success: true,
        total: 1,
      });
      mocks.getRootReviewReferenceProgress.mockResolvedValue({
        data: [
          {
            reference_review_id: 'published',
            target_table: 'flows',
            state_code: 2,
            reviewer_count: 1,
          },
          { reference_review_id: 'ref-2', target_table: 'flows', state_code: 1, reviewer_count: 1 },
          {
            reference_review_id: 'source-report',
            target_table: 'sources',
            state_code: 20,
            reviewer_count: 1,
          },
          {
            reference_review_id: 'unassigned',
            target_table: 'contacts',
            state_code: 0,
            reviewer_count: 0,
          },
          {
            reference_review_id: 'rejected',
            target_table: 'contacts',
            state_code: -1,
            reviewer_count: 0,
          },
        ],
        error: null,
      });
      render(
        <AppIntlProvider>
          <ReviewQueuePanel
            userData={{ user_id: 'admin-1', role: 'review-admin' }}
            tableType='in-progress'
          />
        </AppIntlProvider>,
      );
      await screen.findByText('Process Review 1');
      if (cached) {
        await user.click(screen.getByLabelText('Relation paths Process Review 1'));
      }
      await user.click(screen.getAllByLabelText('Approve')[0]);
      const dialog = screen.getByRole('dialog', { name: 'Confirm approval?' });
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Unpublished linked reference reviews: 4. Approve them as well so the published dataset does not point to unpublished references.',
      );
      expect(mocks.getRootReviewReferenceProgress).toHaveBeenCalledExactlyOnceWith('rev-1');
      expect(mocks.approveReviewApi).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mocks.approveReviewApi).not.toHaveBeenCalled();
      await user.click(screen.getAllByLabelText('Approve')[0]);
      await screen.findByRole('alert');
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
      await waitFor(() =>
        expect(mocks.approveReviewApi).toHaveBeenCalledExactlyOnceWith('rev-1', targetTable),
      );
    },
  );

  it.each(['published', 'empty', 'rpc-error', 'rejection'] as const)(
    'keeps final approval available when reference lookup is %s',
    async (outcome) => {
      const user = userEvent.setup();
      mocks.getReviewsTableDataOfReviewAdmin.mockResolvedValue({
        data: [sampleReviewRows[0]],
        success: true,
        total: 1,
      });
      if (outcome === 'rejection')
        mocks.getRootReviewReferenceProgress.mockRejectedValue(new Error('offline'));
      else
        mocks.getRootReviewReferenceProgress.mockResolvedValue({
          data: outcome === 'published' ? [{ state_code: 2 }] : [],
          error: outcome === 'rpc-error' ? new Error('unavailable') : null,
        });
      render(
        <AppIntlProvider>
          <ReviewQueuePanel
            userData={{ user_id: 'admin-1', role: 'review-admin' }}
            tableType='in-progress'
          />
        </AppIntlProvider>,
      );
      await screen.findByText('Process Review 1');
      await user.click(screen.getByLabelText('Approve'));
      expect(mocks.getRootReviewReferenceProgress).toHaveBeenCalledWith('rev-1');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
      expect(mocks.approveReviewApi).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
      await waitFor(() =>
        expect(mocks.approveReviewApi).toHaveBeenCalledExactlyOnceWith('rev-1', 'processes'),
      );
    },
  );

  it('discards a late reference response after cancellation and task switching', async () => {
    const user = userEvent.setup();
    const pending = deferred<{ data: { state_code: number }[]; error: null }>();
    mocks.getReviewsTableDataOfReviewAdmin.mockResolvedValue({
      data: [
        sampleReviewRows[0],
        { ...sampleReviewRows[0], id: 'other', name: 'Other root', targetTable: 'lifecyclemodels' },
      ],
      success: true,
      total: 2,
    });
    mocks.getRootReviewReferenceProgress
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue({ data: [], error: null });
    render(
      <AppIntlProvider>
        <ReviewQueuePanel
          userData={{ user_id: 'admin-1', role: 'review-admin' }}
          tableType='in-progress'
        />
      </AppIntlProvider>,
    );
    await screen.findByText('Process Review 1');
    await user.click(screen.getAllByLabelText('Approve')[0]);
    await user.keyboard('{Escape}');
    await user.click(screen.getAllByLabelText('Approve')[1]);
    await act(async () => pending.resolve({ data: [{ state_code: 20 }], error: null }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(mocks.approveReviewApi).not.toHaveBeenCalled();
    const decision = deferred<{ data: unknown[]; error: null }>();
    mocks.approveReviewApi.mockReturnValueOnce(decision.promise);
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Confirm approval?' })).toBeInTheDocument();
    await act(async () => decision.resolve({ data: [], error: null }));
    expect(mocks.approveReviewApi).toHaveBeenCalledExactlyOnceWith('other', 'lifecyclemodels');
  });

  it('covers pure helper functions and unauthorized role handling', async () => {
    expect(isReferenceMatchingReviewTab({ state_code: 0 } as any, 'unassigned')).toBe(true);
    expect(isReferenceMatchingReviewTab({ state_code: 1 } as any, 'in-progress')).toBe(true);
    expect(isReferenceMatchingReviewTab({ state_code: 2 } as any, 'completed')).toBe(true);
    expect(
      isReferenceMatchingReviewTab(
        { state_code: 1, actor_comment_state_code: 0 } as any,
        'pending',
      ),
    ).toBe(true);
    expect(
      isReferenceMatchingReviewTab(
        { state_code: 1, actor_comment_state_code: 1 } as any,
        'submitted',
      ),
    ).toBe(true);
    expect(isExpandableRootReview({ reviewKind: 'root', targetTable: 'processes' })).toBe(true);
    expect(isExpandableRootReview({ reviewKind: 'reference', targetTable: 'flows' })).toBe(false);
    expect(isReviewTargetTableCompatible('all', 'flows')).toBe(true);
    expect(isReviewTargetTableCompatible('model_process', 'processes')).toBe(true);
    expect(isReviewTargetTableCompatible('other', 'flows')).toBe(true);

    mocks.getReviewUserRoleApi.mockResolvedValueOnce({ user_id: 'u1', role: 'guest' });
    const v1 = render(
      <AppIntlProvider>
        <MemoryRouter>
          <ReviewPage />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('403')).toBeInTheDocument();
    v1.unmount();

    mocks.getReviewUserRoleApi.mockResolvedValueOnce(null);
    const vNull = render(
      <AppIntlProvider>
        <MemoryRouter>
          <ReviewPage />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('403')).toBeInTheDocument();
    vNull.unmount();

    mocks.getReviewUserRoleApi.mockRejectedValueOnce(new Error('fail'));
    const v2 = render(
      <AppIntlProvider>
        <MemoryRouter>
          <ReviewPage />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('403')).toBeInTheDocument();
    v2.unmount();
  });

  it('filters unassigned reviews and manages references, assignment, rejection and diagnostics', async () => {
    const user = userEvent.setup();
    render(
      <AppIntlProvider>
        <ReviewPage />
      </AppIntlProvider>,
    );

    expect(await screen.findByText('Process Review 1')).toBeInTheDocument();

    // Filters: displayMode without keyword -> dataType Flows -> dataType All -> dataType Flows -> incompatible displayMode (resets targetTable) -> keyword search -> pagination
    await user.click(screen.getByLabelText('Display mode'));
    await user.click(await screen.findByRole('option', { name: 'Other reviews' }));
    await user.click(screen.getByLabelText('Data type'));
    await user.click(await screen.findByRole('option', { name: 'Flows' }));
    await user.click(screen.getByLabelText('Data type'));
    await user.click(await screen.findByRole('option', { name: 'All data types' }));
    await user.click(screen.getByLabelText('Data type'));
    await user.click(await screen.findByRole('option', { name: 'Flows' }));
    await user.click(screen.getByLabelText('Display mode'));
    await user.click(await screen.findByRole('option', { name: 'Process and model reviews' }));
    fireEvent.change(screen.getByLabelText(/Full-text search/i), {
      target: { value: 'Solar' },
    });
    await user.click(screen.getByLabelText('Search'));
    await user.click(screen.getByLabelText('Next page'));
    await user.click(screen.getByLabelText('Previous page'));
    await user.click(screen.getByRole('button', { name: /^Clear$/ }));
    expect(screen.getByLabelText(/Full-text search/i)).toHaveValue('');

    // Expand references + toggle selection on/off + view ref data + collapse + re-expand (cache hit) + expand error & empty
    await user.click(screen.getByLabelText('Relation paths Process Review 1'));
    expect(await screen.findByText('Coal Flow')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Select ref-1'));
    await user.click(screen.getByLabelText('Select ref-1'));
    await user.click(screen.getByLabelText('Select ref-1'));
    await user.click(screen.getByLabelText('View ref-1'));
    expect(screen.getByTestId('mock-dataset-preview')).toBeInTheDocument();
    await user.click(screen.getByText('ClosePreview'));
    await user.click(screen.getByLabelText('Relation paths Process Review 1'));
    // Re-expand hits cached subRows
    await user.click(screen.getByLabelText('Relation paths Process Review 1'));
    await user.click(screen.getByLabelText('Relation paths Process Review 1'));
    // Expand Expandable Model Review with error -> empty rows fallback
    mocks.getRootReviewReferenceProgress.mockResolvedValueOnce({
      data: [],
      error: { message: 'err' },
    });
    await user.click(screen.getByLabelText('Relation paths Expandable Model Review'));
    await waitFor(() => expect(mocks.getRootReviewReferenceProgress).toHaveBeenCalledTimes(2));

    // Batch actions (toolbar + single-row Assign) & clear selection + quality diagnostic
    await user.click(screen.getAllByRole('button', { name: /Assign for review/i })[0]);
    expect(screen.getByTestId('mock-select-reviewer')).toBeInTheDocument();
    await user.click(screen.getByText('SaveReviewer'));
    // Single row Assign on unassigned
    await user.click(screen.getAllByLabelText('Assign for review')[0]);
    await user.click(screen.getByText('SaveReviewer'));

    await user.click(screen.getByLabelText('Select Process Review 1'));
    await user.click(screen.getByText('MockBatchAction'));
    await user.click(screen.getByLabelText('Select Process Review 1'));
    await user.click(screen.getByRole('button', { name: /Clear selection/i }));

    await user.click(screen.getByRole('button', { name: /Run quality diagnostic/i }));
    expect(screen.getByTestId('mock-diagnostic-dialog')).toBeInTheDocument();
    await user.click(screen.getByText('CloseDiag'));

    // Unassigned row reject (including admin reject error) & view data
    await user.click(screen.getAllByLabelText('View data')[0]);
    expect(screen.getByTestId('mock-dataset-preview')).toBeInTheDocument();
    await user.click(screen.getByText('ClosePreview'));

    mocks.rejectReviewApi.mockResolvedValueOnce({ data: null, error: { message: 'rej err' } });
    await user.click(screen.getAllByLabelText('Reject')[0]);
    await user.click(screen.getByText('ConfirmMockReject'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());

    await user.click(screen.getAllByLabelText('Reject')[0]);
    await user.click(screen.getByText('ConfirmMockReject'));
    await waitFor(() => expect(mocks.rejectReviewApi).toHaveBeenCalledTimes(2));
  });

  it('manages active and completed reviews and reviewer membership', async () => {
    const user = userEvent.setup();
    render(
      <AppIntlProvider>
        <ReviewPage />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Process Review 1')).toBeInTheDocument();
    // Switch to In Progress tab -> diagnostic, assign, reject, expand (with eligibility), progress sheet, approve (err + ok), detail view
    await user.click(screen.getByRole('tab', { name: /Review Tasks in Progress/i }));
    expect(await screen.findByText('Process Review 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Run quality diagnostic/i }));
    await user.click(screen.getByText('CloseDiag'));
    await user.click(screen.getAllByLabelText('Assign for review')[0]);
    await user.click(screen.getByText('SaveReviewer'));
    await user.click(screen.getAllByLabelText('Reject')[0]);
    await user.click(screen.getByText('ConfirmMockReject'));

    await user.click(screen.getByLabelText('Relation paths Process Review 1'));
    await waitFor(() => expect(mocks.getReviewBatchEligibility).toHaveBeenCalled());

    await user.click(screen.getAllByLabelText('View review progress')[0]);
    expect(screen.getByTestId('mock-progress-sheet')).toBeInTheDocument();
    await user.click(screen.getByText('CloseProg'));

    await user.click(screen.getAllByLabelText('Approve')[0]);
    mocks.approveReviewApi.mockResolvedValueOnce({ data: null, error: { message: 'err' } });
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    await user.click(screen.getAllByLabelText('Approve')[0]);
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    // Also approve rev-6 (no version, no rejectOpinionCount) to cover fallback formatting
    const approveBtns = screen.getAllByLabelText('Approve');
    await user.click(approveBtns[approveBtns.length - 1]);
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));

    await user.click(screen.getAllByLabelText('View review details')[0]);
    expect(screen.getByTestId('mock-review-detail')).toBeInTheDocument();
    await user.click(screen.getByText('SaveDetail'));

    // Switch to Completed tab -> rejection details, expand (non-batch colSpan), view details
    await user.click(screen.getByRole('tab', { name: /Completed Review Tasks/i }));
    expect(await screen.findByText('Process Review 1')).toBeInTheDocument();
    await user.click(screen.getAllByLabelText('View rejection reasons')[0]);
    expect(screen.getByTestId('mock-rejection-details')).toBeInTheDocument();
    await user.click(screen.getByText('CloseRej'));
    await user.click(screen.getAllByLabelText('View review details')[0]);
    await user.click(screen.getByText('SaveDetail'));
    await user.click(screen.getByLabelText('Relation paths Process Review 1'));

    // Switch to Members tab -> workload sheet (with filter + view details), add member (Cancel + validation/not-found/dup/err/ok), role update, delete, load error
    mocks.getUserManageTableData.mockResolvedValueOnce({
      data: [
        {
          team_id: 't-1',
          user_id: 'm-1',
          email: 'member@test.com',
          display_name: 'Member One',
          role: 'review-member',
          pendingCount: 2,
          reviewedCount: 1,
        },
        {
          team_id: 't-1',
          user_id: 'a-1',
          email: 'admin@test.com',
          display_name: 'Admin One',
          role: 'review-admin',
        },
      ],
      success: true,
      total: 2,
    });
    await user.click(screen.getByRole('tab', { name: /Member Management/i }));
    expect(await screen.findByText('member@test.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '2' }));
    expect(await screen.findByText('Process Review 1')).toBeInTheDocument();
    const workload = screen.getByRole('dialog', { name: 'Pending Review' });
    expect(workload).toHaveAccessibleDescription('Pending Review');
    expect(workload).toHaveClass('gap-0', 'p-0', 'max-w-full', 'sm:max-w-5xl');
    const header = workload.querySelector('[data-slot="sheet-header"]')!;
    expect(header).toHaveClass('shrink-0', 'border-b');
    expect(header.querySelector('[data-slot="sheet-description"]')).toHaveClass('sr-only');
    expect(header).toContainElement(screen.getByRole('button', { name: 'Close' }));
    expect(header.nextElementSibling).toHaveClass('min-h-0', 'overflow-y-auto', 'flex-1');
    expect(header.nextElementSibling).toContainElement(screen.getByText('Process Review 1'));
    // Apply filter inside reviewer workload sheet & click View review details (hideReviewButton=true)
    const workloadDisplays = screen.getAllByLabelText('Display mode');
    await user.click(workloadDisplays[workloadDisplays.length - 1]);
    await user.click(await screen.findByRole('option', { name: 'Other reviews' }));
    await user.click(screen.getAllByLabelText('View review details')[0]);
    await user.click(screen.getByText('SaveDetail'));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@test.com' } });
    mocks.getUserInfoByEmail.mockResolvedValueOnce({ success: false });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    mocks.addReviewMemberApi.mockResolvedValueOnce({ success: false, error: { code: '23505' } });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    mocks.addReviewMemberApi.mockResolvedValueOnce({ success: false, error: { code: '500' } });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.addReviewMemberApi).toHaveBeenCalledTimes(3));

    // Set admin / set member / delete (error + ok + loadMembers error catch)
    mocks.updateRoleApi.mockResolvedValueOnce({ error: { message: 'err' } });
    await user.click(screen.getAllByLabelText('Set as Administrator')[0]);
    await user.click(screen.getAllByLabelText('Set as Member')[1]);
    await user.click(screen.getAllByLabelText('Delete')[0]);
    mocks.delRoleApi.mockResolvedValueOnce({ error: { message: 'err' } });
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    await user.click(screen.getAllByLabelText('Delete')[0]);
    mocks.getUserManageTableData.mockResolvedValueOnce({
      data: undefined,
      success: true,
      total: 0,
    });
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.delRoleApi).toHaveBeenCalledTimes(2));
    // Also trigger loadMembers catch branch
    mocks.getUserManageTableData.mockRejectedValueOnce(new Error('load fail'));
    await user.click(screen.getByRole('tab', { name: /Completed Review Tasks/i }));
    await user.click(screen.getByRole('tab', { name: /Member Management/i }));
    await waitFor(() => expect(mocks.getUserManageTableData).toHaveBeenCalled());
  });

  it('covers ReviewPage review-member workflow (profile gating, pending simple approve/reject, submitted, completed, query error)', async () => {
    const user = userEvent.setup();
    mocks.getReviewUserRoleApi.mockResolvedValue({ user_id: 'mem-1', role: 'review-member' });

    // Incomplete profile lands on reviewerProfile tab
    mocks.getReviewerContactStatus.mockResolvedValueOnce({
      data: { status: 'missing', ready: false },
      error: null,
    });
    const vIncomplete = render(
      <AppIntlProvider>
        <ReviewPage />
      </AppIntlProvider>,
    );
    expect(await screen.findByTestId('mock-reviewer-profile')).toHaveTextContent('Incomplete');
    vIncomplete.unmount();

    // Ready profile lands on pending tab -> filter, select batch, simple approve & reject (err + ok), process review detail, submitted (rows + query failure), completed (reviewer view details + rejected promise)
    const vReady = render(
      <AppIntlProvider>
        <ReviewPage />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Flow Review 2')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Display mode'));
    await user.click(await screen.findByRole('option', { name: 'Other reviews' }));
    await user.click(screen.getByLabelText('Select Process Review 1'));
    await user.click(screen.getByText('MockBatchAction'));

    await user.click(screen.getAllByLabelText('Approve')[0]);
    await user.click(await screen.findByRole('button', { name: /^Confirm$/i }));
    await waitFor(() =>
      expect(mocks.submitSimpleReviewDecision).toHaveBeenCalledWith('rev-2', 'approve'),
    );

    await user.click(screen.getAllByLabelText('Reject')[0]);
    mocks.submitSimpleReviewDecision.mockResolvedValueOnce({
      data: null,
      error: { message: 'err' },
    });
    await user.click(screen.getByText('ConfirmMockReject'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());

    await user.click(screen.getAllByLabelText('Reject')[0]);
    await user.click(screen.getByText('ConfirmMockReject'));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

    await user.click(screen.getAllByLabelText('Review')[0]);
    expect(screen.getByTestId('mock-review-detail')).toBeInTheDocument();
    await user.click(screen.getByText('SaveDetail'));

    // Submitted tab (renders rows including simple review -> null actions, rejection details click, then query failure via filter)
    await user.click(screen.getByRole('tab', { name: /Submitted Opinions/i }));
    expect(await screen.findByText('Flow Review 2')).toBeInTheDocument();
    await user.click(screen.getAllByLabelText('View rejection reasons')[0]);
    expect(screen.getByTestId('mock-rejection-details')).toBeInTheDocument();
    await user.click(screen.getByText('CloseRej'));
    mocks.getReviewsTableDataOfReviewMember.mockResolvedValueOnce({
      data: undefined,
      success: true,
      total: undefined,
    });
    await user.click(screen.getByLabelText('Display mode'));
    await user.click(await screen.findByRole('option', { name: 'Other reviews' }));
    mocks.getReviewsTableDataOfReviewMember.mockResolvedValueOnce({
      data: [],
      success: false,
      total: 0,
    });
    await user.click(screen.getByLabelText('Display mode'));
    await user.click(await screen.findByRole('option', { name: 'All reviews' }));
    expect(await screen.findByText(/Request failed/i)).toBeInTheDocument();

    // Completed tab (reviewer view details + actorHasRejectionInfo, then rejected promise)
    await user.click(screen.getByRole('tab', { name: /Completed Review Tasks/i }));
    expect(await screen.findByText('Process Review 1')).toBeInTheDocument();
    await user.click(screen.getAllByLabelText('View review details')[0]);
    await user.click(screen.getByText('SaveDetail'));
    mocks.getReviewsTableDataOfReviewMember.mockRejectedValueOnce(new Error('net'));
    await user.click(screen.getByLabelText('Display mode'));
    await user.click(await screen.findByRole('option', { name: 'Other reviews' }));
    expect(await screen.findByText(/Request failed/i)).toBeInTheDocument();

    vReady.unmount();
  });

  it('waits for review-member profile readiness with a delayed skeleton before rendering tabs', async () => {
    vi.useFakeTimers();
    try {
      const profileReq = deferred<{ data: { status: string; ready: boolean }; error: null }>();
      mocks.getReviewUserRoleApi.mockResolvedValueOnce({
        user_id: 'mem-2',
        role: 'review-member',
      });
      mocks.getReviewerContactStatus.mockReturnValueOnce(profileReq.promise);
      const { container, unmount } = render(
        <AppIntlProvider>
          <ReviewPage />
        </AppIntlProvider>,
      );
      await act(async () => {
        await Promise.resolve();
      });
      // Still waiting for profile status -> stays busy, never flashes Reviewer profile or disabled tabs
      expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: /Reviewer profile/i })).toBeNull();
      expect(screen.queryByRole('tab', { name: /Pending Review Tasks/i })).toBeNull();
      expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
      act(() => vi.advanceTimersByTime(300));
      expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBe(2);

      await act(async () => {
        profileReq.resolve({ data: { status: 'ready', ready: true }, error: null });
      });
      const pendingTab = screen.getByRole('tab', { name: /Pending Review Tasks/i });
      expect(pendingTab).not.toBeDisabled();
      expect(pendingTab).toHaveAttribute('aria-selected', 'true');
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});
