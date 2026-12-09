// @ts-nocheck
import {
  LinkedReferenceApproveModal,
  LinkedReferenceSelectionSection,
  loadEligiblePendingLinkedReferences,
  notifyLinkedReviewDecisionResult,
  submitLinkedReferenceDecisions,
} from '@/pages/Review/Components/LinkedReferenceDecision';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

jest.mock('@umijs/max', () => ({
  __esModule: true,
  useIntl: () => ({
    formatMessage: ({ defaultMessage, id }: any, values: Record<string, any> = {}) =>
      Object.entries(values).reduce(
        (text, [key, value]) => text.replace(`{${key}}`, String(value)),
        defaultMessage ?? id,
      ),
  }),
}));

jest.mock('antd', () => {
  const React = require('react');

  const Alert = ({ title, action }: any) => (
    <div data-testid='alert'>
      <span>{title}</span>
      {action}
    </div>
  );

  const Button = ({ children, onClick, disabled }: any) => (
    <button type='button' disabled={disabled} onClick={disabled ? undefined : onClick}>
      {children}
    </button>
  );

  const Checkbox = ({ children, checked, indeterminate, disabled, onChange }: any) => (
    <label>
      <input
        type='checkbox'
        checked={Boolean(checked)}
        data-indeterminate={indeterminate ? 'true' : 'false'}
        disabled={disabled}
        onChange={(event) => onChange?.({ target: { checked: event.target.checked } })}
      />
      {children}
    </label>
  );

  const Modal = ({
    open,
    title,
    children,
    okText,
    cancelText,
    okButtonProps,
    cancelButtonProps,
    onOk,
    onCancel,
  }: any) =>
    open ? (
      <div data-testid='approve-modal'>
        <h3>{title}</h3>
        <div>{children}</div>
        <button type='button' disabled={okButtonProps?.disabled} onClick={onOk}>
          {okText}
        </button>
        <button type='button' disabled={cancelButtonProps?.disabled} onClick={onCancel}>
          {cancelText}
        </button>
      </div>
    ) : null;

  const Space = ({ children }: any) => <div>{children}</div>;
  const Spin = () => <span data-testid='spin' />;
  const Tag = ({ children }: any) => <span>{children}</span>;
  const theme = {
    useToken: () => ({
      token: {
        colorTextSecondary: '#666',
        colorBorderSecondary: '#ddd',
        borderRadiusLG: 8,
        colorFillQuaternary: '#fafafa',
      },
    }),
  };

  return {
    __esModule: true,
    Alert,
    Button,
    Checkbox,
    Modal,
    Space,
    Spin,
    Tag,
    theme,
  };
});

const mockGetRootReviewReferenceProgress = jest.fn();
const mockGetReviewBatchEligibility = jest.fn();
const mockSubmitReviewerBatchDecision = jest.fn();

jest.mock('@/services/reviews/api', () => ({
  __esModule: true,
  getRootReviewReferenceProgress: (...args: any[]) => mockGetRootReviewReferenceProgress(...args),
  getReviewBatchEligibility: (...args: any[]) => mockGetReviewBatchEligibility(...args),
  submitReviewerBatchDecision: (...args: any[]) => mockSubmitReviewerBatchDecision(...args),
}));

const mockGenProcessName = jest.fn();
jest.mock('@/services/processes/util', () => ({
  __esModule: true,
  genProcessName: (...args: any[]) => mockGenProcessName(...args),
}));

describe('LinkedReferenceDecision', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGenProcessName.mockImplementation((name: any) => name?.baseName ?? '');
  });

  describe('loadEligiblePendingLinkedReferences', () => {
    it('returns error when progress lookup fails or throws', async () => {
      mockGetRootReviewReferenceProgress.mockResolvedValueOnce({
        data: [],
        error: { message: 'boom' },
      });

      await expect(loadEligiblePendingLinkedReferences('root-1', 'reject', 'en')).resolves.toEqual({
        items: [],
        error: true,
      });

      mockGetRootReviewReferenceProgress.mockRejectedValueOnce(new Error('network'));

      await expect(loadEligiblePendingLinkedReferences('root-1', 'approve', 'en')).resolves.toEqual(
        { items: [], error: true },
      );
    });

    it('returns empty items without calling eligibility when no pending references exist', async () => {
      mockGetRootReviewReferenceProgress.mockResolvedValueOnce({
        data: [
          {
            reference_review_id: 'ref-unassigned',
            target_table: 'flows',
            data_version: '01.00.000',
            data_name: { baseName: 'Unassigned flow' },
            state_code: 0,
            actor_comment_state_code: 0,
          },
          {
            reference_review_id: 'ref-submitted',
            target_table: 'sources',
            data_version: '01.00.000',
            data_name: { baseName: 'Submitted source' },
            state_code: 1,
            actor_comment_state_code: 1,
          },
        ],
        error: null,
      });

      await expect(loadEligiblePendingLinkedReferences('root-1', 'approve', 'en')).resolves.toEqual(
        { items: [], error: false },
      );
      expect(mockGetReviewBatchEligibility).not.toHaveBeenCalled();
    });

    it('returns error when eligibility check fails', async () => {
      mockGetRootReviewReferenceProgress.mockResolvedValueOnce({
        data: [
          {
            reference_review_id: 'ref-1',
            target_table: 'flows',
            data_version: '01.00.000',
            data_name: { baseName: 'Flow A' },
            state_code: 1,
            actor_comment_state_code: 0,
          },
        ],
        error: null,
      });
      mockGetReviewBatchEligibility.mockResolvedValueOnce({
        data: [],
        error: { message: 'elig error' },
      });

      await expect(loadEligiblePendingLinkedReferences('root-1', 'reject', 'en')).resolves.toEqual({
        items: [],
        error: true,
      });
      expect(mockGetReviewBatchEligibility).toHaveBeenCalledWith(['ref-1'], 'reviewer-reject');
    });

    it('deduplicates pending references, filters by eligibility, and falls back to dash name', async () => {
      mockGetRootReviewReferenceProgress.mockResolvedValueOnce({
        data: [
          {
            reference_review_id: 'ref-1',
            target_table: 'flows',
            data_version: '01.00.000',
            data_name: { baseName: 'Flow A' },
            state_code: 1,
            actor_comment_state_code: 0,
          },
          {
            reference_review_id: 'ref-1',
            target_table: 'flows',
            data_version: '01.00.000',
            data_name: { baseName: 'Flow A duplicate' },
            state_code: 1,
            actor_comment_state_code: 0,
          },
          {
            reference_review_id: 'ref-2',
            target_table: 'contacts',
            data_version: '02.00.000',
            data_name: null,
            state_code: 1,
            actor_comment_state_code: 0,
          },
          {
            reference_review_id: 'ref-3',
            target_table: 'sources',
            data_version: '01.00.000',
            data_name: { baseName: 'Ineligible source' },
            state_code: 1,
            actor_comment_state_code: 0,
          },
        ],
        error: null,
      });
      mockGetReviewBatchEligibility.mockResolvedValueOnce({
        data: [
          { review_id: 'ref-1', eligible: true },
          { review_id: 'ref-2', eligible: true },
          { review_id: 'ref-3', eligible: false },
        ],
        error: null,
      });

      const result = await loadEligiblePendingLinkedReferences('root-1', 'approve', 'zh');
      expect(mockGetReviewBatchEligibility).toHaveBeenCalledWith(
        ['ref-1', 'ref-2', 'ref-3'],
        'reviewer-approve',
      );
      expect(result).toEqual({
        items: [
          {
            reviewId: 'ref-1',
            targetTable: 'flows',
            dataVersion: '01.00.000',
            name: 'Flow A',
          },
          {
            reviewId: 'ref-2',
            targetTable: 'contacts',
            dataVersion: '02.00.000',
            name: '-',
          },
        ],
        error: false,
      });
    });
  });

  describe('submitLinkedReferenceDecisions', () => {
    it('returns none when selection is empty', async () => {
      await expect(submitLinkedReferenceDecisions([], 'approve')).resolves.toEqual({
        status: 'none',
      });
      expect(mockSubmitReviewerBatchDecision).not.toHaveBeenCalled();
    });

    it('returns success, partial, and error outcomes', async () => {
      mockSubmitReviewerBatchDecision.mockResolvedValueOnce({
        data: [{ summary: { total: 2, succeeded: 2, failed: 0 } }],
        error: null,
      });
      await expect(
        submitLinkedReferenceDecisions(['ref-1', 'ref-2'], 'reject', 'Needs fix'),
      ).resolves.toEqual({ status: 'success', succeeded: 2 });
      expect(mockSubmitReviewerBatchDecision).toHaveBeenCalledWith(
        ['ref-1', 'ref-2'],
        'reject',
        'Needs fix',
      );

      mockSubmitReviewerBatchDecision.mockResolvedValueOnce({
        data: [{ summary: { total: 2, succeeded: 1, failed: 1 } }],
        error: null,
      });
      await expect(submitLinkedReferenceDecisions(['ref-1', 'ref-2'], 'approve')).resolves.toEqual({
        status: 'partial',
        succeeded: 1,
        failed: 1,
      });

      mockSubmitReviewerBatchDecision.mockResolvedValueOnce({
        data: null,
        error: { message: 'failed' },
      });
      await expect(submitLinkedReferenceDecisions(['ref-1'], 'approve')).resolves.toEqual({
        status: 'error',
      });

      mockSubmitReviewerBatchDecision.mockResolvedValueOnce({
        data: [],
        error: null,
      });
      await expect(submitLinkedReferenceDecisions(['ref-1'], 'approve')).resolves.toEqual({
        status: 'error',
      });

      mockSubmitReviewerBatchDecision.mockRejectedValueOnce(new Error('network'));
      await expect(submitLinkedReferenceDecisions(['ref-1'], 'reject', 'reason')).resolves.toEqual({
        status: 'error',
      });
    });
  });

  describe('notifyLinkedReviewDecisionResult', () => {
    const intl = {
      formatMessage: ({ defaultMessage, id }: any, values: Record<string, any> = {}) =>
        Object.entries(values).reduce(
          (text, [key, value]) => text.replace(`{${key}}`, String(value)),
          defaultMessage ?? id,
        ),
    };

    it('notifies all approve and reject outcomes', () => {
      const messageApi = { success: jest.fn(), warning: jest.fn() };

      notifyLinkedReviewDecisionResult('approve', { status: 'none' }, intl, messageApi);
      notifyLinkedReviewDecisionResult('reject', { status: 'none' }, intl, messageApi);
      notifyLinkedReviewDecisionResult(
        'approve',
        { status: 'success', succeeded: 2 },
        intl,
        messageApi,
      );
      notifyLinkedReviewDecisionResult(
        'reject',
        { status: 'success', succeeded: 3 },
        intl,
        messageApi,
      );
      notifyLinkedReviewDecisionResult(
        'approve',
        { status: 'partial', succeeded: 1, failed: 1 },
        intl,
        messageApi,
      );
      notifyLinkedReviewDecisionResult(
        'reject',
        { status: 'partial', succeeded: 2, failed: 1 },
        intl,
        messageApi,
      );
      notifyLinkedReviewDecisionResult('approve', { status: 'error' }, intl, messageApi);
      notifyLinkedReviewDecisionResult('reject', { status: 'error' }, intl, messageApi);

      expect(messageApi.success).toHaveBeenNthCalledWith(1, 'Review submitted successfully');
      expect(messageApi.success).toHaveBeenNthCalledWith(2, 'Rejected successfully!');
      expect(messageApi.success).toHaveBeenNthCalledWith(
        3,
        'Review submitted for the current task and 2 linked datasets.',
      );
      expect(messageApi.success).toHaveBeenNthCalledWith(
        4,
        'Rejected the current task and 3 linked datasets.',
      );
      expect(messageApi.warning).toHaveBeenNthCalledWith(
        1,
        'Current task submitted; linked datasets: 1 succeeded, 1 failed.',
      );
      expect(messageApi.warning).toHaveBeenNthCalledWith(
        2,
        'Current task rejected; linked datasets: 2 succeeded, 1 failed.',
      );
      expect(messageApi.warning).toHaveBeenNthCalledWith(
        3,
        'Current task submitted, but linked datasets could not be processed.',
      );
      expect(messageApi.warning).toHaveBeenNthCalledWith(
        4,
        'Current task rejected, but linked datasets could not be processed.',
      );
    });
  });

  describe('LinkedReferenceSelectionSection and LinkedReferenceApproveModal', () => {
    const sampleItems = [
      {
        reviewId: 'ref-1',
        targetTable: 'flows' as const,
        dataVersion: '01.00.000',
        name: 'Electricity flow',
      },
      {
        reviewId: 'ref-2',
        targetTable: 'sources' as const,
        dataVersion: '02.00.000',
        name: 'Reference report',
      },
    ];

    it('renders loading, loadError retry, and empty states', () => {
      const onRetry = jest.fn();
      const { rerender, container } = render(
        <LinkedReferenceSelectionSection
          decision='reject'
          items={[]}
          selectedIds={[]}
          loading
          loadError={false}
          onSelectionChange={jest.fn()}
          onRetry={onRetry}
        />,
      );
      expect(screen.getByTestId('spin')).toBeInTheDocument();
      expect(screen.getByText('Loading referenced reviews...')).toBeInTheDocument();

      rerender(
        <LinkedReferenceSelectionSection
          decision='reject'
          items={[]}
          selectedIds={[]}
          loading={false}
          loadError
          onSelectionChange={jest.fn()}
          onRetry={onRetry}
        />,
      );
      expect(screen.getByTestId('alert')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(onRetry).toHaveBeenCalledTimes(1);

      rerender(
        <LinkedReferenceSelectionSection
          decision='reject'
          items={[]}
          selectedIds={[]}
          loading={false}
          loadError={false}
          onSelectionChange={jest.fn()}
          onRetry={onRetry}
        />,
      );
      expect(container).toBeEmptyDOMElement();
    });

    it('toggles all items and individual items for reject and approve decisions', () => {
      const onSelectionChange = jest.fn();
      const { rerender } = render(
        <LinkedReferenceSelectionSection
          decision='reject'
          items={sampleItems}
          selectedIds={['ref-1', 'ref-2']}
          loading={false}
          loadError={false}
          onSelectionChange={onSelectionChange}
          onRetry={jest.fn()}
        />,
      );

      const checkboxes = screen.getAllByRole('checkbox');
      expect(screen.getByText('Also reject linked pending datasets (2/2)')).toBeInTheDocument();

      fireEvent.click(checkboxes[0]);
      expect(onSelectionChange).toHaveBeenLastCalledWith([]);

      fireEvent.click(checkboxes[1]);
      expect(onSelectionChange).toHaveBeenLastCalledWith(['ref-2']);

      rerender(
        <LinkedReferenceSelectionSection
          decision='approve'
          items={sampleItems}
          selectedIds={['ref-2']}
          loading={false}
          loadError={false}
          onSelectionChange={onSelectionChange}
          onRetry={jest.fn()}
        />,
      );

      const approveCheckboxes = screen.getAllByRole('checkbox');
      expect(screen.getByText('Also approve linked pending datasets (1/2)')).toBeInTheDocument();
      expect(approveCheckboxes[0]).toHaveAttribute('data-indeterminate', 'true');

      fireEvent.click(approveCheckboxes[0]);
      expect(onSelectionChange).toHaveBeenLastCalledWith(['ref-1', 'ref-2']);

      fireEvent.click(approveCheckboxes[1]);
      expect(onSelectionChange).toHaveBeenLastCalledWith(['ref-2', 'ref-1']);
    });

    it('renders approve modal labels and triggers confirm and cancel handlers', () => {
      const onConfirm = jest.fn();
      const onCancel = jest.fn();
      const { rerender } = render(
        <LinkedReferenceApproveModal
          open
          items={sampleItems}
          selectedIds={['ref-1', 'ref-2']}
          loading={false}
          loadError={false}
          confirmLoading={false}
          onSelectionChange={jest.fn()}
          onRetry={jest.fn()}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />,
      );

      expect(screen.getByText('Confirm review submission')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Submit current and 2 linked' }));
      expect(onConfirm).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onCancel).toHaveBeenCalledTimes(1);

      rerender(
        <LinkedReferenceApproveModal
          open
          items={sampleItems}
          selectedIds={[]}
          loading
          loadError={false}
          confirmLoading={false}
          onSelectionChange={jest.fn()}
          onRetry={jest.fn()}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />,
      );

      expect(screen.getByRole('button', { name: 'Submit current only' })).toBeDisabled();
    });
  });
});
