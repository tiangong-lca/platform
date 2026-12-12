import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createIntl, IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LinkedReferenceSelectionSection,
  LinkedReferenceApproveDialog,
  loadEligiblePendingLinkedReferences,
  submitLinkedReferenceDecisions,
  notifyLinkedReviewDecisionResult,
  useLinkedReferenceSelection,
} from '@/features/review/LinkedReferenceDecision';

const api = vi.hoisted(() => ({ progress: vi.fn(), eligibility: vi.fn(), submit: vi.fn() }));
vi.mock('@/services/reviews/api', () => ({
  getRootReviewReferenceProgress: (...args: unknown[]) => api.progress(...args),
  getReviewBatchEligibility: (...args: unknown[]) => api.eligibility(...args),
  submitReviewerBatchDecision: (...args: unknown[]) => api.submit(...args),
}));
const rows = [
  {
    reference_review_id: 'one',
    state_code: 1,
    actor_comment_state_code: 0,
    target_table: 'flows',
    data_version: '01.00.000',
    data_name: { baseName: [{ '@xml:lang': 'en', '#text': 'First flow' }] },
  },
  {
    reference_review_id: 'two',
    state_code: 1,
    actor_comment_state_code: 0,
    target_table: 'sources',
    data_version: '02.00.000',
    data_name: {},
  },
];
const items = [
  { reviewId: 'one', targetTable: 'flows' as const, dataVersion: '01.00.000', name: 'First flow' },
  {
    reviewId: 'two',
    targetTable: 'sources' as const,
    dataVersion: '02.00.000',
    name: 'Second source',
  },
];
const intl = createIntl({ locale: 'en', messages: {} });
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <IntlProvider locale='en' messages={{}}>
    {children}
  </IntlProvider>
);

beforeEach(() => {
  vi.resetAllMocks();
  api.progress.mockResolvedValue({ data: rows, error: null });
  api.eligibility.mockResolvedValue({
    data: rows.map((row) => ({ review_id: row.reference_review_id, eligible: true })),
    error: null,
  });
  api.submit.mockResolvedValue({ data: [{ summary: { succeeded: 2, failed: 0 } }], error: null });
});

describe('linked review decision service and feedback', () => {
  it('filters completed, unassigned, foreign and repeated reviews, excludes the root and rechecks action eligibility', async () => {
    api.progress.mockResolvedValue({
      data: [
        ...rows,
        rows[0],
        { ...rows[0], reference_review_id: 'root' },
        { ...rows[0], reference_review_id: 'unassigned', state_code: 0 },
        { ...rows[0], reference_review_id: 'already-voted', actor_comment_state_code: 1 },
        { ...rows[0], reference_review_id: 'foreign', actor_comment_state_code: null },
      ],
      error: null,
    });
    api.eligibility.mockResolvedValueOnce({
      data: [
        { review_id: 'one', eligible: true },
        { review_id: 'two', eligible: false },
      ],
      error: null,
    });
    expect(await loadEligiblePendingLinkedReferences('root', 'approve', 'en')).toEqual({
      items: [items[0]],
      error: false,
    });
    expect(api.eligibility).toHaveBeenCalledWith(['one', 'two'], 'reviewer-approve');
    const reject = await loadEligiblePendingLinkedReferences('root', 'reject', 'en');
    expect(api.eligibility).toHaveBeenLastCalledWith(['one', 'two'], 'reviewer-reject');
    expect(reject.items[1].name).toBe('-');
  });
  it('does not query eligibility for an empty reference set and exposes recoverable read failures', async () => {
    api.progress
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: {} })
      .mockRejectedValueOnce(new Error('offline'));
    expect(await loadEligiblePendingLinkedReferences('root', 'approve', 'en')).toEqual({
      items: [],
      error: false,
    });
    expect(api.eligibility).not.toHaveBeenCalled();
    expect((await loadEligiblePendingLinkedReferences('root', 'approve', 'en')).error).toBe(true);
    expect((await loadEligiblePendingLinkedReferences('root', 'approve', 'en')).error).toBe(true);
    api.eligibility.mockResolvedValueOnce({ data: [], error: {} });
    expect((await loadEligiblePendingLinkedReferences('root', 'approve', 'en')).error).toBe(true);
  });
  it('distinguishes current-only, completed, partial and unavailable linked submissions', async () => {
    expect(await submitLinkedReferenceDecisions([], 'approve')).toEqual({ status: 'none' });
    expect(api.submit).not.toHaveBeenCalled();
    expect(await submitLinkedReferenceDecisions(['one', 'two'], 'approve')).toEqual({
      status: 'success',
      succeeded: 2,
    });
    api.submit.mockResolvedValueOnce({
      data: [{ summary: { succeeded: 1, failed: 1 } }],
      error: null,
    });
    expect(await submitLinkedReferenceDecisions(['one', 'two'], 'reject', 'reason')).toEqual({
      status: 'partial',
      succeeded: 1,
      failed: 1,
    });
    expect(api.submit).toHaveBeenLastCalledWith(['one', 'two'], 'reject', 'reason');
    api.submit
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: {} })
      .mockRejectedValueOnce(new Error('offline'));
    for (let count = 0; count < 3; count += 1)
      expect(await submitLinkedReferenceDecisions(['one'], 'approve')).toEqual({ status: 'error' });
  });
  it.each(['approve', 'reject'] as const)(
    'reports honest %s results for every outcome',
    (decision) => {
      const messages = { success: vi.fn(), warning: vi.fn() };
      notifyLinkedReviewDecisionResult(decision, { status: 'none' }, intl, messages);
      notifyLinkedReviewDecisionResult(
        decision,
        { status: 'success', succeeded: 2 },
        intl,
        messages,
      );
      notifyLinkedReviewDecisionResult(
        decision,
        { status: 'partial', succeeded: 1, failed: 1 },
        intl,
        messages,
      );
      notifyLinkedReviewDecisionResult(decision, { status: 'error' }, intl, messages);
      expect(messages.success).toHaveBeenCalledTimes(2);
      expect(messages.success.mock.calls[1][0]).toContain('2 linked');
      expect(messages.warning.mock.calls[0][0]).toContain('1 succeeded, 1 failed');
      expect(messages.warning.mock.calls[1][0]).toContain('could not be processed');
    },
  );
});

describe('linked reference selection state and SPA controls', () => {
  it('auto-selects eligible results, constrains selection, resets and rejects responses from older loads or identities', async () => {
    const { result, rerender, unmount } = renderHook(
      ({ reviewId }) => useLinkedReferenceSelection(reviewId, 'en'),
      { initialProps: { reviewId: 'root' } },
    );
    await act(async () => {
      await result.current.load('approve');
    });
    expect(result.current.selectedIds).toEqual(['one', 'two']);
    act(() => result.current.select(['one', 'one', 'foreign']));
    expect(result.current.selectedIds).toEqual(['one']);
    let finish!: (value: unknown) => void;
    api.progress.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let pending!: ReturnType<typeof result.current.load>;
    act(() => {
      pending = result.current.load('approve');
    });
    await act(async () => {
      await result.current.load('reject');
    });
    await act(async () => {
      finish({ data: [], error: null });
      await pending;
    });
    expect(result.current.selectedIds).toEqual(['one', 'two']);
    api.progress.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    act(() => {
      pending = result.current.load('approve');
    });
    rerender({ reviewId: 'different' });
    await act(async () => {
      finish({ data: rows, error: null });
      await pending;
    });
    expect(result.current.items).toEqual([]);
    api.progress.mockResolvedValueOnce({ data: [], error: {} });
    await act(async () => {
      await result.current.load('approve');
    });
    expect(result.current.loadError).toBe(true);
    api.progress.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    act(() => {
      pending = result.current.load('approve');
    });
    unmount();
    await act(async () => {
      finish({ data: [], error: null });
      await pending;
    });
  });
  it('renders loading, retry and both selection modes with individual and collective toggles', async () => {
    const user = userEvent.setup();
    const select = vi.fn();
    const retry = vi.fn();
    const props = {
      decision: 'approve' as const,
      items,
      selectedIds: [],
      loading: true,
      loadError: false,
      onSelectionChange: select,
      onRetry: retry,
    };
    const view = render(<LinkedReferenceSelectionSection {...props} />, { wrapper });
    expect(screen.getByRole('status')).toHaveTextContent('Loading referenced reviews');
    view.rerender(<LinkedReferenceSelectionSection {...props} loading={false} loadError />);
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledOnce();
    view.rerender(<LinkedReferenceSelectionSection {...props} loading={false} items={[]} />);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    view.rerender(<LinkedReferenceSelectionSection {...props} loading={false} />);
    await user.click(screen.getByRole('checkbox', { name: /Also approve/ }));
    expect(select).toHaveBeenLastCalledWith(['one', 'two']);
    await user.click(screen.getByRole('checkbox', { name: 'First flow' }));
    expect(select).toHaveBeenLastCalledWith(['one']);
    view.rerender(
      <LinkedReferenceSelectionSection {...props} loading={false} selectedIds={['one']} />,
    );
    expect(screen.getByRole('checkbox', { name: /Also approve/ })).toHaveAttribute(
      'data-state',
      'indeterminate',
    );
    await user.click(screen.getByRole('checkbox', { name: 'First flow' }));
    expect(select).toHaveBeenLastCalledWith([]);
    view.rerender(
      <LinkedReferenceSelectionSection
        {...props}
        loading={false}
        selectedIds={['one', 'two']}
        decision='reject'
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: /Also reject/ }));
    expect(select).toHaveBeenLastCalledWith([]);
    view.rerender(<LinkedReferenceSelectionSection {...props} loading={false} disabled />);
    expect(screen.getByRole('checkbox', { name: 'First flow' })).toBeDisabled();
  });
  it('disables confirmation while loading/submitting and keeps cancel and retry explicit', async () => {
    const user = userEvent.setup();
    const cancel = vi.fn();
    const confirm = vi.fn();
    const load = vi.fn();
    const selection = {
      items: [],
      selectedIds: [],
      loading: true,
      loadError: false,
      select: vi.fn(),
      load,
      reset: vi.fn(),
    };
    const view = render(
      <LinkedReferenceApproveDialog
        open
        selection={selection}
        submitting={false}
        onCancel={cancel}
        onConfirm={confirm}
      />,
      { wrapper },
    );
    expect(screen.getByRole('button', { name: 'Submit current only' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(cancel).toHaveBeenCalledOnce();
    view.rerender(
      <LinkedReferenceApproveDialog
        open
        selection={{ ...selection, loading: false, loadError: true }}
        submitting={false}
        onCancel={cancel}
        onConfirm={confirm}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(load).toHaveBeenCalledWith('approve');
    await user.click(screen.getByRole('button', { name: 'Submit current only' }));
    expect(confirm).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(2);
    view.rerender(
      <LinkedReferenceApproveDialog
        open
        selection={{ ...selection, loading: false, items, selectedIds: ['one', 'two'] }}
        submitting
        onCancel={cancel}
        onConfirm={confirm}
      />,
    );
    expect(screen.getByRole('button', { name: /Submit current and 2 linked/ })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});
