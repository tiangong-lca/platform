import { deferred } from '../../components/shared/deferred';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  lcaTasks: [] as any[],
  pkgTasks: [] as any[],
  dpTasks: [] as any[],
  openListeners: new Set<() => void>(),
  refreshLca: vi.fn(),
  refreshPkg: vi.fn(),
  refreshDp: vi.fn(),
  clearLca: vi.fn(),
  clearPkg: vi.fn(),
  downloadPkg: vi.fn(),
  getFreshUserMetadata: vi.fn(),
  updateTeamNotificationTime: vi.fn(),
  updateDataNotificationTime: vi.fn(),
  updateIssueNotificationTime: vi.fn(),
  getNotifyReviewsCount: vi.fn(),
  getNotifyReviews: vi.fn(),
  getNotificationsCount: vi.fn(),
  getNotifications: vi.fn(),
  getTeamInvitationCountApi: vi.fn(),
  getTeamInvitationStatusApi: vi.fn(),
  acceptTeamInvitationApi: vi.fn(),
  rejectTeamInvitationApi: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/auth/taskCenters', () => ({
  getTaskCenterIdentityGeneration: () => 1,
  subscribeTaskCenterIdentity: () => () => {},
}));

vi.mock('@/services/lca/taskCenter', () => ({
  subscribeLcaTasks: () => () => {},
  listLcaTasks: () => mocks.lcaTasks,
  refreshLcaTasksFromWorkerJobs: (...args: unknown[]) => mocks.refreshLca(...args),
  clearFinishedLcaTasks: () => mocks.clearLca(),
  subscribeLcaTaskCenterOpenRequests: (cb: () => void) => {
    mocks.openListeners.add(cb);
    return () => mocks.openListeners.delete(cb);
  },
}));

vi.mock('@/services/tidasPackage/taskCenter', () => ({
  subscribeTidasPackageTasks: () => () => {},
  listTidasPackageTasks: () => mocks.pkgTasks,
  refreshTidasPackageTasksFromWorkerJobs: (...args: unknown[]) => mocks.refreshPkg(...args),
  clearFinishedTidasPackageTasks: () => mocks.clearPkg(),
  downloadTidasPackageExportTask: (...args: unknown[]) => mocks.downloadPkg(...args),
}));

vi.mock('@/services/dataProducts/taskCenter', () => ({
  subscribeDataProductTasks: () => () => {},
  listDataProductTasks: () => mocks.dpTasks,
  refreshDataProductTasks: (...args: unknown[]) => mocks.refreshDp(...args),
}));

vi.mock('@/features/data-processing/ClosureTaskDetail', () => ({
  ClosureTaskDetail: ({ closureCheckId }: any) => (
    <div data-testid='mock-closure-detail'>{closureCheckId}</div>
  ),
}));

vi.mock('@/features/display/DataTransferPage', () => ({
  TidasImportReportButton: ({ jobId }: any) => (
    <button type='button' data-testid='mock-import-report'>
      {jobId}
    </button>
  ),
}));

vi.mock('@/services/auth', () => ({
  getFreshUserMetadata: (...args: unknown[]) => mocks.getFreshUserMetadata(...args),
  updateTeamNotificationTime: (...args: unknown[]) => mocks.updateTeamNotificationTime(...args),
  updateDataNotificationTime: (...args: unknown[]) => mocks.updateDataNotificationTime(...args),
  updateIssueNotificationTime: (...args: unknown[]) => mocks.updateIssueNotificationTime(...args),
}));

vi.mock('@/services/reviews/api', () => ({
  getNotifyReviewsCount: (...args: unknown[]) => mocks.getNotifyReviewsCount(...args),
  getNotifyReviews: (...args: unknown[]) => mocks.getNotifyReviews(...args),
}));

vi.mock('@/services/notifications/api', () => ({
  getNotificationsCount: (...args: unknown[]) => mocks.getNotificationsCount(...args),
  getNotifications: (...args: unknown[]) => mocks.getNotifications(...args),
}));

vi.mock('@/services/roles/api', () => ({
  getTeamInvitationCountApi: (...args: unknown[]) => mocks.getTeamInvitationCountApi(...args),
  getTeamInvitationStatusApi: (...args: unknown[]) => mocks.getTeamInvitationStatusApi(...args),
  acceptTeamInvitationApi: (...args: unknown[]) => mocks.acceptTeamInvitationApi(...args),
  rejectTeamInvitationApi: (...args: unknown[]) => mocks.rejectTeamInvitationApi(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
  },
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  formatTaskDuration,
  LcaTaskCenterDrawer,
} from '@/features/shell-widgets/LcaTaskCenterDrawer';
import { NotificationDrawer } from '@/features/shell-widgets/NotificationDrawer';
import { UnitConvertDialog } from '@/features/shell-widgets/UnitConvertDialog';

function expectWidgetSheet(title: string) {
  const sheet = screen.getByRole('dialog', { name: title });
  const header = sheet.querySelector<HTMLElement>('[data-slot="sheet-header"]')!;
  expect(sheet).toHaveClass(
    'max-w-full',
    'gap-0',
    'p-0',
    title === 'Task Center' ? 'sm:max-w-2xl' : 'sm:max-w-xl',
  );
  expect(sheet).toHaveAccessibleDescription(title);
  expect(header).toHaveClass('shrink-0', 'flex-row', 'border-b');
  expect(header.querySelector('[data-slot="sheet-description"]')).toHaveClass('sr-only');
  expect(header.nextElementSibling).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
  const close = within(sheet).getByRole('button', { name: 'Close' });
  expect(header).toContainElement(close);
  expect(close).toHaveAttribute('data-variant', 'ghost');
  expect(close.previousElementSibling).toHaveClass('h-5', 'w-px', 'bg-border');
  return close.parentElement!;
}

describe('Phase 6D Shell Widgets (LcaTaskCenterDrawer, NotificationDrawer, UnitConvertDialog)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.openListeners.clear();
    mocks.lcaTasks = [
      {
        id: 'lca-1',
        state: 'running',
        phase: 'solving',
        mode: 'all_unit',
        scope: 'open_data',
        createdAt: '2026-05-01T10:00:00Z',
        updatedAt: '2026-05-01T10:01:00Z',
        workerJobId: 'wj-1',
      },
      {
        id: 'lca-build',
        state: 'running',
        phase: 'building_snapshot',
        mode: 'single',
        scope: 'full_library',
        createdAt: '2026-05-01T09:30:00Z',
        updatedAt: '2026-05-01T09:31:00Z',
      },
      {
        id: 'lca-sub',
        state: 'running',
        phase: 'submitting',
        mode: 'single',
        scope: 'data_product',
        createdAt: '2026-05-01T09:15:00Z',
        updatedAt: '2026-05-01T09:16:00Z',
      },
      {
        id: 'lca-2',
        state: 'completed',
        phase: 'completed',
        mode: 'single',
        scope: 'current_user',
        createdAt: '2026-05-01T09:00:00Z',
        updatedAt: 'invalid-end',
      },
      {
        id: 'lca-3',
        state: 'failed',
        phase: 'failed',
        mode: 'single',
        scope: 'custom_scope',
        error: 'solver crash',
        createdAt: 'invalid',
        updatedAt: 'invalid',
      },
    ];
    mocks.pkgTasks = [
      {
        id: 'pkg-exp-1',
        kind: 'tidas_package_export',
        state: 'completed',
        phase: 'completed',
        filename: 'bundle.zip',
        scope: 'current_user',
        rootCount: 2,
        createdAt: '2026-05-01T08:00:00Z',
        updatedAt: '2026-05-01T08:02:00Z',
      },
      {
        id: 'pkg-exp-run1',
        kind: 'tidas_package_export',
        state: 'running',
        phase: 'finalize_zip',
        scope: 'current_user_and_open_data',
        createdAt: '2026-05-01T07:50:00Z',
        updatedAt: '2026-05-01T07:51:00Z',
      },
      {
        id: 'pkg-exp-run2',
        kind: 'tidas_package_export',
        state: 'running',
        phase: 'collect_refs',
        scope: 'selected_roots',
        createdAt: '2026-05-01T07:40:00Z',
        updatedAt: '2026-05-01T07:41:00Z',
      },
      {
        id: 'pkg-exp-run3',
        kind: 'tidas_package_export',
        state: 'running',
        phase: 'queued',
        scope: 'all_data',
        createdAt: '2026-05-01T07:30:00Z',
        updatedAt: '2026-05-01T07:31:00Z',
      },
      {
        id: 'pkg-exp-run4',
        kind: 'tidas_package_export',
        state: 'running',
        phase: 'submitting',
        createdAt: '2026-05-01T07:20:00Z',
        updatedAt: '2026-05-01T07:21:00Z',
      },
      {
        id: 'pkg-exp-fail',
        kind: 'tidas_package_export',
        state: 'failed',
        phase: 'finalize_zip',
        error: 'object exceeded the maximum allowed size',
        createdAt: '2026-05-01T07:00:00Z',
        updatedAt: '2026-05-01T07:01:00Z',
      },
      {
        id: 'pkg-exp-fail-noerr',
        kind: 'tidas_package_export',
        state: 'failed',
        phase: 'failed',
        createdAt: '2026-05-01T06:30:00Z',
        updatedAt: '2026-05-01T06:31:00Z',
      },
      {
        id: 'pkg-imp-1',
        kind: 'tidas_package_import',
        state: 'completed',
        phase: 'completed',
        jobId: 'job-imp-1',
        importOutcome: 'partial',
        importReportAvailable: true,
        importSummary: {
          total_entries: 10,
          imported_count: 8,
          existing_count: 1,
          not_imported_count: 1,
          successful_root_count: 1,
          blocked_root_count: 1,
        },
        createdAt: '2026-05-01T06:00:00Z',
        updatedAt: '2026-05-01T06:01:00Z',
      },
      {
        id: 'pkg-imp-fail',
        kind: 'tidas_package_import',
        state: 'completed',
        phase: 'queued',
        importOutcome: 'none',
        filename: 'bad.zip',
        createdAt: '2026-05-01T05:00:00Z',
        updatedAt: '2026-05-01T05:01:00Z',
      },
      {
        id: 'pkg-imp-err',
        kind: 'tidas_package_import',
        state: 'failed',
        phase: 'import_package',
        filename: 'corrupt.zip',
        error: 'Bad archive',
        createdAt: '2026-05-01T04:00:00Z',
        updatedAt: '2026-05-01T04:01:00Z',
      },
    ];
    mocks.dpTasks = [
      {
        id: 'dp-1',
        category: 'data_product',
        jobKind: 'lcia.scope_closure_check',
        title: 'Closure check 1',
        workerStatus: 'running',
        runState: 'active',
        domainValidity: 'valid',
        closureCheckId: 'cc-1',
        resultSetId: 'rs-1',
        updatedAt: '2026-05-01T10:00:00Z',
        capabilities: { canDownloadReport: true },
        deepLink: {
          routeKey: 'data_product.closure_check',
          params: { closureCheckId: 'cc-1', resultSetId: 'rs-1' },
        },
      },
      {
        id: 'dp-2',
        category: 'data_product',
        jobKind: 'lcia.scope_closure_check',
        title: 'Closure missing id',
        workerStatus: 'failed',
        runState: 'failed',
        errorSummary: 'Check crashed',
        domainValidity: 'none',
        updatedAt: '2026-05-01T09:00:00Z',
        capabilities: { canDownloadReport: false },
      },
      {
        id: 'dp-3',
        category: 'data_product',
        jobKind: 'lcia_result.package_build',
        title: 'Package build 1',
        workerStatus: 'completed',
        runState: 'succeeded',
        phase: 'custom_worker_phase',
        domainValidity: 'none',
        updatedAt: '2026-05-01T08:00:00Z',
        capabilities: { canDownloadReport: false },
        deepLink: { routeKey: 'data_product.package', params: { packageId: 'pkg-1' } },
      },
    ];
    mocks.refreshLca.mockResolvedValue(undefined);
    mocks.refreshPkg.mockResolvedValue(undefined);
    mocks.refreshDp.mockResolvedValue(undefined);
    mocks.downloadPkg.mockResolvedValue({ filename: 'bundle.zip' });
    mocks.getFreshUserMetadata.mockResolvedValue({
      update_team_notification_time: 100,
      update_data_notification_time: 100,
      update_issue_notification_time: 100,
    });
    mocks.getNotifyReviewsCount.mockResolvedValue({ success: true, total: 2 });
    mocks.getNotificationsCount.mockResolvedValue({ success: true, total: 1 });
    mocks.getTeamInvitationCountApi.mockResolvedValue({ success: true, total: 1 });
    mocks.updateTeamNotificationTime.mockResolvedValue(undefined);
    mocks.updateDataNotificationTime.mockResolvedValue(undefined);
    mocks.updateIssueNotificationTime.mockResolvedValue(undefined);
    mocks.getTeamInvitationStatusApi.mockResolvedValue({
      success: true,
      data: {
        team_id: 't-1',
        user_id: 'u-1',
        teamTitle: [{ '@xml:lang': 'en', '#text': 'Green Team' }],
        role: 'is_invited',
      },
    });
    mocks.acceptTeamInvitationApi.mockResolvedValue({ success: true });
    mocks.rejectTeamInvitationApi.mockResolvedValue({ success: false });
    mocks.getNotifyReviews.mockResolvedValue({
      success: true,
      total: 12,
      data: [
        {
          id: 'nr-1',
          name: [{ '@xml:lang': 'en', '#text': 'Rejected Process' }],
          teamName: 'Team A',
          modifiedAt: '2026-05-01T10:00:00Z',
          isFromLifeCycle: false,
          stateCode: -1,
          json: {
            data: { id: 'p-1', version: '01.00.000' },
            comment: JSON.stringify({ message: 'Please fix exchange' }),
          },
        },
        {
          id: 'nr-2',
          name: 'Approved Model',
          teamName: 'Team B',
          modifiedAt: '',
          isFromLifeCycle: true,
          stateCode: 2,
          json: { data: { id: 'm-1', version: '01.00.000' }, comment: '{}' },
        },
        {
          id: 'nr-3',
          name: null,
          teamName: 'Team C',
          isFromLifeCycle: false,
          targetTable: 'processes',
          stateCode: 1,
          json: { comment: 'bad-json' },
        },
        {
          id: 'nr-4',
          name: 'Unknown State',
          teamName: 'Team D',
          isFromLifeCycle: false,
          stateCode: 99,
          json: { comment: {} },
        },
        {
          id: 'nr-5',
          name: 'Rejected Without Comment',
          teamName: 'Team E',
          isFromLifeCycle: false,
          stateCode: -1,
          json: { data: { id: 'p-5', version: '01.00.000' } },
        },
      ],
    });
    mocks.getNotifications.mockResolvedValue({
      success: true,
      total: 12,
      data: [
        {
          id: 'iss-1',
          datasetType: 'process data set',
          datasetId: 'p-1',
          datasetVersion: '01.00.000',
          senderName: '-',
          link: '/mydata/processes?id=p-1&version=01.00.000',
          json: { issueCodes: ['sdkInvalid'] },
        },
        {
          id: 'iss-2',
          datasetType: 'flow data set',
          datasetId: 'f-1',
          datasetVersion: '01.00.000',
          senderName: 'Alice',
          link: 'javascript:alert(1)',
          json: {},
        },
      ],
    });
  });

  it('covers LcaTaskCenterDrawer across filters, details, diagnostics, downloads, refresh, and clear', async () => {
    expect(formatTaskDuration(500)).toBe('500 ms');
    expect(formatTaskDuration(5000)).toBe('5.00 s');
    expect(formatTaskDuration(25_000)).toBe('25.0 s');
    expect(formatTaskDuration(90_000)).toBe('1m 30s');
    expect(formatTaskDuration(3_700_000)).toBe('1h 1m');

    const user = userEvent.setup();
    const vTasks = render(
      <AppIntlProvider>
        <MemoryRouter>
          <LcaTaskCenterDrawer />
        </MemoryRouter>
      </AppIntlProvider>,
    );

    expect(screen.getByTestId('task-center-running-badge')).toHaveTextContent('8');
    // Visibility change to hidden & back to visible while active
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));

    // Click header trigger button directly (hits onClick & dedups pending refresh)
    await user.click(screen.getByLabelText('Task Center'));
    expect(await screen.findByText('Closure check 1')).toBeInTheDocument();

    const actions = expectWidgetSheet('Task Center');
    expect(actions).toContainElement(screen.getByRole('button', { name: 'Refresh' }));
    expect(actions).toContainElement(screen.getByRole('button', { name: 'Clear finished' }));
    await user.click(within(actions).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Also test external open request listener
    act(() => {
      mocks.openListeners.forEach((cb) => cb());
    });

    // Expand all task detail panels & collapse first one
    const viewButtons = screen.getAllByLabelText('View');
    for (const btn of viewButtons) {
      expect(btn).toHaveAttribute('aria-expanded', 'false');
      await user.click(btn);
      expect(btn).toHaveAttribute('aria-expanded', 'true');
    }
    await user.click(viewButtons[0]);
    expect(viewButtons[0]).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Task details are currently unavailable.')).toBeInTheDocument();
    expect(screen.getByText('solver crash')).toBeInTheDocument();
    expect(screen.getByText(/Export package is too large/i)).toBeInTheDocument();
    expect(screen.getByTestId('mock-import-report')).toHaveTextContent('job-imp-1');

    const diagButtons = screen.getAllByLabelText('Diagnostics');
    await user.click(diagButtons[0]);
    expect(screen.getByText(/"wj-1"/)).toBeInTheDocument();
    expect(diagButtons[0]).toHaveAttribute('aria-expanded', 'true');
    await user.click(diagButtons[0]);
    expect(diagButtons[0]).toHaveAttribute('aria-expanded', 'false');

    // Download export (success, Error reject, fallback error)
    await user.click(screen.getByLabelText('Download'));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    mocks.downloadPkg.mockRejectedValueOnce(new Error('dl fail'));
    await user.click(screen.getByLabelText('Download'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    mocks.downloadPkg.mockRejectedValueOnce({});
    await user.click(screen.getByLabelText('Download'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(2));

    // Filter tabs
    await user.click(screen.getByRole('tab', { name: 'LCA Calculation' }));
    await user.click(screen.getByRole('tab', { name: 'TIDAS Export' }));
    await user.click(screen.getByRole('tab', { name: 'TIDAS Import' }));
    await user.click(screen.getByRole('tab', { name: 'Data Product' }));
    await user.click(screen.getByRole('tab', { name: 'All' }));

    // Refresh error (Error + fallback message) & clear finished
    mocks.refreshLca.mockRejectedValueOnce(new Error('refresh err'));
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(3));

    mocks.refreshLca.mockRejectedValueOnce({});
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(4));

    await user.click(screen.getByRole('button', { name: /Clear finished/i }));
    expect(mocks.clearLca).toHaveBeenCalled();
    expect(mocks.clearPkg).toHaveBeenCalled();

    // Click Continue link on data product task (closes dialog)
    await user.click(screen.getAllByRole('link', { name: /Continue/i })[0]);
    vTasks.unmount();

    // Empty task center + hidden without active tasks (nextDelay returns null) + in-flight refresh dedup & quiet catch
    mocks.lcaTasks = [];
    mocks.pkgTasks = [];
    mocks.dpTasks = [];
    let rejectPending!: (reason?: unknown) => void;
    mocks.refreshLca.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPending = reject;
        }),
    );
    const vEmpty = render(
      <AppIntlProvider>
        <MemoryRouter>
          <LcaTaskCenterDrawer />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    // Fire visibilitychange while initial poll is still in-flight (covers !inFlight === false)
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    // Open while initial refresh is still in-flight (hits pendingRefresh dedup!)
    await user.click(screen.getByLabelText('Task Center'));
    await act(async () => {
      rejectPending(new Error('bg fail'));
    });
    expect(await screen.findByText('No tasks')).toBeInTheDocument();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    // Also cover mount while already hidden with no active tasks
    const vHidden = render(
      <AppIntlProvider>
        <MemoryRouter>
          <LcaTaskCenterDrawer />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    vHidden.unmount();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    vEmpty.unmount();
  });

  it('keeps each notification header mounted, reserves four rows and dims previous pages', async () => {
    vi.useFakeTimers();
    render(
      <AppIntlProvider>
        <MemoryRouter>
          <NotificationDrawer />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    for (const [tab, api, count, rows] of [
      [
        'Team',
        mocks.getTeamInvitationStatusApi,
        3,
        { team_id: 't', user_id: 'u', teamTitle: 'Team A', role: 'is_invited' },
      ],
      ['Data', mocks.getNotifyReviews, 5, [{ id: 'd', name: 'Record A', stateCode: 2, json: {} }]],
      ['Issue', mocks.getNotifications, 5, [{ id: 'i', datasetType: 'Issue A', json: {} }]],
    ] as const) {
      const pending = deferred<unknown>();
      api.mockReturnValueOnce(pending.promise);
      if (tab === 'Team') fireEvent.click(screen.getByLabelText('Notification Center'));
      else
        fireEvent.keyDown(screen.getByRole('tab', { name: new RegExp(tab + ' Notifications') }), {
          key: 'Enter',
        });
      const table = screen.getByRole('table');
      const body = table.querySelector('tbody')!;
      const header = table.querySelector('thead');
      expect(body).toHaveAttribute('aria-busy', 'true');
      expect(body.querySelectorAll('tr.invisible')).toHaveLength(4);
      expect(table.querySelectorAll('col')).toHaveLength(count);
      expect(table.querySelectorAll('th')).toHaveLength(count);
      expect(screen.queryByText('No records found')).toBeNull();
      act(() => vi.advanceTimersByTime(299));
      expect(table.querySelector('[data-slot="skeleton"]')).toBeNull();
      act(() => vi.advanceTimersByTime(1));
      expect(table.querySelectorAll('tbody [data-slot="skeleton"]')).toHaveLength(count * 4);
      await act(async () => pending.resolve({ success: true, total: 20, data: rows }));
      expect(screen.getByRole('table').querySelector('thead')).toBe(header);
      expect(body).toHaveClass('surface-reveal');
      expect(body.rows).toHaveLength(1);
      const next = deferred<unknown>();
      api.mockReturnValueOnce(next.promise);
      if (tab === 'Team') {
        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
        });
      } else {
        fireEvent.click(screen.getByLabelText('Next page'));
      }
      expect(body).toHaveClass('opacity-60');
      expect(body.rows).toHaveLength(1);
      await act(async () => next.resolve({ success: tab === 'Team', total: 20, data: rows }));
      expect(body).not.toHaveClass('surface-reveal');
      expect(body).not.toHaveAttribute('aria-busy');
      expect(body.rows).toHaveLength(1);
    }
  });

  it('covers NotificationDrawer across Team, Data, and Issue tabs, pagination, rejection modal, and time filter', async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    const vNotif = render(
      <AppIntlProvider>
        <MemoryRouter>
          <NotificationDrawer />
        </MemoryRouter>
      </AppIntlProvider>,
    );

    expect(await screen.findByTestId('notification-unread-badge')).toHaveTextContent('4');
    await user.click(screen.getByLabelText('Notification Center'));

    const actions = expectWidgetSheet('Notification Center');
    expect(actions).toContainElement(screen.getByLabelText('Time range'));

    // Team tab: accept & reject (plus fallback title formats on reload)
    expect(await screen.findByText('Green Team')).toBeInTheDocument();
    mocks.getTeamInvitationStatusApi.mockResolvedValueOnce({
      success: true,
      data: {
        team_id: 't-2',
        user_id: 'u-1',
        teamTitle: [{ '@xml:lang': 'de', '#text': 'Deutsch Team' }],
        role: 'is_invited',
      },
    });
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    expect(await screen.findByText('Deutsch Team')).toBeInTheDocument();

    mocks.getTeamInvitationStatusApi.mockResolvedValueOnce({
      success: true,
      data: { team_id: 't-3', user_id: 'u-1', teamTitle: 'Plain String Team', role: 'member' },
    });
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(await screen.findByText('Plain String Team')).toBeInTheDocument();

    // Change time filter with array empty title & null title
    mocks.getTeamInvitationStatusApi.mockResolvedValueOnce({
      success: true,
      data: { team_id: 't-4', user_id: 'u-1', teamTitle: [], role: 'member' },
    });
    await user.click(screen.getByLabelText('Time range'));
    await user.click(await screen.findByRole('option', { name: 'Last 7 Days' }));
    expect(await screen.findByText('Unknown Team')).toBeInTheDocument();

    mocks.getTeamInvitationStatusApi.mockResolvedValueOnce({
      success: true,
      data: { team_id: 't-5', user_id: 'u-1', teamTitle: null, role: 'member' },
    });
    await user.click(screen.getByLabelText('Time range'));
    await user.click(await screen.findByRole('option', { name: 'Last 30 Days' }));

    // Data tab: open rejection modal -> Close button -> reopen -> Escape -> reopen -> Fix Data link
    await user.click(screen.getByRole('tab', { name: /Data Notifications/i }));
    expect(await screen.findByText('Rejected Process')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(await screen.findByText('Please fix exchange')).toBeInTheDocument();
    const rejDialogs = screen.getAllByRole('dialog');
    await user.click(
      within(rejDialogs[rejDialogs.length - 1]).getAllByRole('button', { name: 'Close' })[0],
    );
    await user.click(screen.getAllByRole('button', { name: 'View' })[1]);
    expect(await screen.findByText('No review comment available.')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    await user.click(await screen.findByRole('link', { name: 'Fix Data' }));

    // Reopen drawer -> Data tab pagination & View link
    await user.click(screen.getByLabelText('Notification Center'));
    await user.click(screen.getByRole('tab', { name: /Data Notifications/i }));
    expect(await screen.findByText('Approved Model')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Next page'));
    await user.click(screen.getByLabelText('Previous page'));

    // Issue tab: click safe link + pagination
    await user.click(screen.getByRole('tab', { name: /Issue Notifications/i }));
    expect(await screen.findByText('sdkInvalid')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View' }));
    expect(openSpy).toHaveBeenCalled();
    await user.click(screen.getByLabelText('Next page'));
    await user.click(screen.getByLabelText('Previous page'));

    // Click a non-rejected View link on Data tab (closes dialog via L635)
    await user.click(screen.getByRole('tab', { name: /Data Notifications/i }));
    await user.click((await screen.findAllByRole('link', { name: 'View' }))[0]);
    vNotif.unmount();

    // Empty/failed count & fetch fallbacks + updateTeamNotificationTime rejection catch
    mocks.getFreshUserMetadata.mockResolvedValueOnce(null);
    mocks.getNotifyReviewsCount.mockResolvedValueOnce({ success: false, total: 0 });
    mocks.getNotificationsCount.mockResolvedValueOnce({ success: false, total: 0 });
    mocks.getTeamInvitationCountApi.mockResolvedValueOnce({ success: false, total: 0 });
    mocks.getTeamInvitationStatusApi.mockResolvedValueOnce({ success: false, data: null });
    mocks.updateTeamNotificationTime.mockRejectedValueOnce(new Error('mark fail'));
    mocks.getNotifyReviews.mockResolvedValueOnce({ success: true });
    mocks.getNotifications.mockResolvedValueOnce({ success: true });
    const vNotifEmpty = render(
      <AppIntlProvider>
        <MemoryRouter>
          <NotificationDrawer />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    await user.click(screen.getByLabelText('Notification Center'));
    await user.click(screen.getByRole('tab', { name: /Data Notifications/i }));
    await user.click(screen.getByRole('tab', { name: /Issue Notifications/i }));
    vNotifEmpty.unmount();

    openSpy.mockRestore();
  });

  it('covers UnitConvertDialog conversion, invalid input, and confirm', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const first = render(
      <AppIntlProvider>
        <UnitConvertDialog
          open
          onClose={onClose}
          onConfirm={onConfirm}
          targetUnit='kg'
          value={2}
          units={[
            { name: 'kg', meanValue: 1 },
            { name: 'g', meanValue: 0.001 },
            { name: 'bad', meanValue: NaN },
          ]}
        />
      </AppIntlProvider>,
    );

    expect(screen.getByTestId('unit-convert-result')).toHaveValue('2');
    await user.click(screen.getByLabelText('Unit'));
    await user.click(await screen.findByRole('option', { name: 'g' }));
    expect(screen.getByTestId('unit-convert-result')).toHaveValue('0.002');

    await user.click(screen.getByLabelText('Unit'));
    await user.click(await screen.findByRole('option', { name: 'bad' }));
    expect(screen.getByTestId('unit-convert-result')).toHaveValue('');

    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '500' } });
    await user.click(screen.getByLabelText('Unit'));
    await user.click(await screen.findByRole('option', { name: 'g' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledWith(0.5);
    expect(onClose).toHaveBeenCalled();
    first.unmount();

    // Also cover undefined initial value, unmatched targetUnit, and Escape close
    const vEmpty = render(
      <AppIntlProvider>
        <UnitConvertDialog
          open
          onClose={onClose}
          onConfirm={onConfirm}
          targetUnit='missing'
          units={[{ name: 'kg', meanValue: 1 }]}
        />
      </AppIntlProvider>,
    );
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '10' } });
    await user.keyboard('{Escape}');
    vEmpty.unmount();
  });
  it('uses semantic data-product badges, localized phases and a compact nonwrapping metadata footer', async () => {
    mocks.lcaTasks = [];
    mocks.pkgTasks = [];
    mocks.dpTasks = [
      {
        ...mocks.dpTasks[0],
        id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        title: 'Running check',
        domainStatus: 'queued',
        workerStatus: 'running',
        domainValidity: 'pending',
        phase: 'validate_documents',
        progressFraction: 0.25,
      },
      {
        ...mocks.dpTasks[0],
        id: 'blocked-check',
        title: 'Blocked check',
        domainStatus: 'blocked',
        workerStatus: 'completed',
        domainValidity: 'none',
      },
      {
        ...mocks.dpTasks[0],
        id: 'passed-check',
        title: 'Passed check',
        domainStatus: 'passed',
        workerStatus: 'completed',
        domainValidity: 'valid',
        progressLabel: '3 / 3',
      },
      {
        ...mocks.dpTasks[0],
        id: 'cancelled-check',
        title: 'Cancelled check',
        workerStatus: 'cancelled',
        domainValidity: 'none',
      },
    ];
    const view = render(
      <AppIntlProvider initialLocale='en-US'>
        <MemoryRouter>
          <LcaTaskCenterDrawer />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    await userEvent.setup().click(screen.getByLabelText('Task Center'));
    expect(screen.getByText('Certificate: Pending')).toBeInTheDocument();
    expect(screen.getByText('Validating datasets')).toBeInTheDocument();
    expect(screen.getByText('Worker job ID: aaaaaaaa…')).toHaveAttribute(
      'title',
      'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    );
    expect(screen.getByText('Blocked')).toHaveClass('border-warning/50', 'text-warning');
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    for (const time of screen.getByRole('dialog').querySelectorAll('time'))
      expect(time).toHaveClass('whitespace-nowrap', 'tabular-nums');
    view.unmount();
  });
});
