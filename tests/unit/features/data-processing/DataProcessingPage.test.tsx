import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSystemUserRoleApi: vi.fn(),
  listLciaResultSets: vi.fn(),
  getLciaResultSet: vi.fn(),
  createLciaResultSet: vi.fn(),
  createClosureCheck: vi.fn(),
  getClosureCheck: vi.fn(),
  listClosureCheckIssues: vi.fn(),
  createLciaResultBuildRequest: vi.fn(),
  previewLciaResultPackage: vi.fn(),
  publishLciaResultPackage: vi.fn(),
  unpublishLciaResultPublication: vi.fn(),
  listLciaResultPublications: vi.fn(),
  tasks: [] as any[],
  listeners: new Set<() => void>(),
  refreshDataProductTasks: vi.fn(),
  upsertDataProductTasks: vi.fn(),
  getDataProductTaskGeneration: vi.fn(() => 1),
  getDataProductTaskOwnerId: vi.fn(() => 'owner-1'),
}));

vi.mock('@/services/roles/api', () => ({
  getSystemUserRoleApi: (...args: unknown[]) => mocks.getSystemUserRoleApi(...args),
}));

vi.mock('@/services/dataProducts', () => ({
  listLciaResultSets: (...args: unknown[]) => mocks.listLciaResultSets(...args),
  getLciaResultSet: (...args: unknown[]) => mocks.getLciaResultSet(...args),
  createLciaResultSet: (...args: unknown[]) => mocks.createLciaResultSet(...args),
  createClosureCheck: (...args: unknown[]) => mocks.createClosureCheck(...args),
  getClosureCheck: (...args: unknown[]) => mocks.getClosureCheck(...args),
  listClosureCheckIssues: (...args: unknown[]) => mocks.listClosureCheckIssues(...args),
  createLciaResultBuildRequest: (...args: unknown[]) => mocks.createLciaResultBuildRequest(...args),
  previewLciaResultPackage: (...args: unknown[]) => mocks.previewLciaResultPackage(...args),
  publishLciaResultPackage: (...args: unknown[]) => mocks.publishLciaResultPackage(...args),
  unpublishLciaResultPublication: (...args: unknown[]) =>
    mocks.unpublishLciaResultPublication(...args),
  listLciaResultPublications: (...args: unknown[]) => mocks.listLciaResultPublications(...args),
}));

vi.mock('@/services/dataProducts/taskCenter', () => ({
  subscribeDataProductTasks: (cb: () => void) => {
    mocks.listeners.add(cb);
    return () => mocks.listeners.delete(cb);
  },
  listDataProductTasks: () => mocks.tasks,
  refreshDataProductTasks: (...args: unknown[]) => mocks.refreshDataProductTasks(...args),
  upsertDataProductTasks: (...args: unknown[]) => mocks.upsertDataProductTasks(...args),
  getDataProductTaskGeneration: () => mocks.getDataProductTaskGeneration(),
  getDataProductTaskOwnerId: () => mocks.getDataProductTaskOwnerId(),
}));

vi.mock('@/features/data-processing/ClosureTaskDetail', () => ({
  ClosureArtifactList: ({ onDownloadError, onRerun }: any) => (
    <div data-testid='mock-closure-artifacts'>
      <button type='button' onClick={() => onDownloadError?.('artifact err')}>
        Trigger Artifact Error
      </button>
      <button type='button' onClick={() => onRerun?.()}>
        Trigger Artifact Rerun
      </button>
    </div>
  ),
}));

vi.mock('@/features/data-processing/CalculationBundlePanel', () => ({
  CalculationBundlePanel: ({ packageId, view, onReviewCalculation, onOpenExports }: any) => (
    <div data-testid={`mock-bundle-${view ?? 'full'}`}>
      <span>{packageId}</span>
      {onReviewCalculation && (
        <button type='button' onClick={onReviewCalculation}>
          Review Calc
        </button>
      )}
      {onOpenExports && (
        <button type='button' onClick={onOpenExports}>
          Open Exports
        </button>
      )}
    </div>
  ),
}));

vi.mock('@/features/display/PublishedResultsPage', () => ({
  LcaReleaseReadPanel: () => <div data-testid='mock-release-read-panel' />,
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { formatLocaleDateTime } from '@/utils/localeFormatting';
import { DataProcessingPage } from '@/features/data-processing/DataProcessingPage';

const sampleResultSets = [
  { resultSetId: 'rs-1', name: 'Spring 2026', createdAt: '2026-05-01T00:00:00Z' },
  { resultSetId: 'rs-2', name: 'Autumn 2026', createdAt: '2026-06-01T00:00:00Z' },
];

const sampleTasks = [
  {
    schemaVersion: 'task-summary.v2',
    jobId: 'job-closure-1',
    jobKind: 'lcia.scope_closure_check',
    resultSetId: 'rs-1',
    closureCheckId: 'cc-1',
    workerStatus: 'completed',
    domainStatus: 'passed',
    domainValidity: 'valid',
    runState: 'terminal',
    updatedAt: '2026-05-01T10:00:00Z',
    projectionUpdatedAt: '2026-05-01T10:00:00Z',
  },
  {
    schemaVersion: 'task-summary.v2',
    jobId: 'job-build-1',
    jobKind: 'lcia_result.package_build',
    resultSetId: 'rs-1',
    resultPackageId: 'pkg-1',
    title: 'Build 1',
    workerStatus: 'completed',
    domainStatus: 'ready',
    domainValidity: 'valid',
    runState: 'terminal',
    phase: 'waiting_for_worker_processing',
    progressCounters: { completed: 5, total: 5 },
    updatedAt: '2026-05-01T11:00:00Z',
    projectionUpdatedAt: '2026-05-01T11:00:00Z',
  },
  {
    schemaVersion: 'task-summary.v2',
    jobId: 'job-build-2',
    jobKind: 'lcia_result.package_build',
    resultSetId: 'rs-1',
    resultPackageId: 'pkg-2',
    title: 'Build 2',
    workerStatus: 'failed',
    errorSummary: 'worker crash',
    runState: 'terminal',
    updatedAt: '2026-05-01T12:00:00Z',
    projectionUpdatedAt: '2026-05-01T12:00:00Z',
  },
];

const samplePreview = {
  summary: {
    packageId: 'pkg-1',
    packageVersion: 'v1',
    status: 'ready',
    coverageMode: 'global_eligible',
    defaultImpactCategory: 'm-1:01.00.000',
    availableImpactCategories: ['m-1:01.00.000'],
  },
  inputScope: {
    processCount: 2,
    selectionMode: 'global',
    predicateVersion: 'v1',
    stateCodeCounts: [{ stateCode: 100, count: 2 }],
  },
  artifactManifest: {
    artifactManifestVersion: '1',
    resultDiagnostics: { storage: 's3', persist_mode: 'bundle' },
    snapshotBuilder: {
      resolved_snapshot_id: 'snap-1',
      stdout_tail:
        '[matrix] process_count=2 flow_count=4 impact_count=1\n[coverage] unique_match=2 any_match=2 singular_risk=low',
    },
  },
  queryArtifact: { artifactFormat: 'parquet', artifactByteSize: 1024, artifactSha256: 'q-sha' },
  resultArtifact: { artifactFormat: 'parquet', artifactByteSize: 2048, artifactSha256: 'r-sha' },
  previewWarnings: [{ code: 'warn_1', message: 'partial' }],
  impactOptions: [
    {
      impactCategoryId: 'm-1:01.00.000',
      impactName: 'Climate',
      impactVersion: '01.00.000',
      unit: 'kg CO2',
    },
    {
      impactCategoryId: 'm-2:01.00.000',
      impactName: 'Acidification',
      impactVersion: '01.00.000',
      unit: 'mol',
    },
  ],
  detailPage: {
    status: 'ready',
    impactCategoryId: 'm-1:01.00.000',
    unit: 'kg CO2',
    totalCount: 25,
    limit: 20,
    offset: 0,
    rows: [
      {
        rowNumber: 1,
        processId: 'pr-1',
        processVersion: '01.00.000',
        processName: 'Solar Power',
        value: 0.42,
      },
      { rowNumber: 2, processName: 'Unlinked Row', value: null },
    ],
  },
};

function renderPage(initialEntry = '/data-processing') {
  return render(
    <AppIntlProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path='/data-processing' element={<DataProcessingPage />} />
          <Route path='/mydata/processes' element={<div>Process Route Target</div>} />
        </Routes>
      </MemoryRouter>
    </AppIntlProvider>,
  );
}

describe('Phase 6C DataProcessingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tasks = [...sampleTasks];
    mocks.getSystemUserRoleApi.mockResolvedValue({ user_id: 'u1', role: 'data_product_manager' });
    mocks.listLciaResultSets.mockResolvedValue({ data: { items: sampleResultSets }, error: null });
    mocks.getLciaResultSet.mockResolvedValue({ data: null, error: { message: 'Not found' } });
    mocks.createLciaResultSet.mockResolvedValue({
      data: { resultSetId: 'rs-new', name: 'New Set', createdAt: '2026-07-01T00:00:00Z' },
      error: null,
    });
    mocks.createClosureCheck.mockResolvedValue({
      data: { closureCheckId: 'cc-new', workerJobId: 'j-cc-new' },
      error: null,
    });
    mocks.getClosureCheck.mockResolvedValue({
      data: {
        closureCheckId: 'cc-1',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        requestedScopeHash: 'hash-scope',
        policyFingerprint: 'fp-1',
        blockerCodes: [],
        artifacts: [],
      },
      error: null,
    });
    mocks.listClosureCheckIssues.mockResolvedValue({
      data: {
        issues: [
          {
            issueId: 'iss-1',
            code: 'matrix_readiness_singular_risk_medium',
            title: 'Matrix risk',
            severity: 'warning',
            summary: 'Medium risk summary',
            suggestedAction: 'Inspect links',
          },
          {
            issueId: 'iss-2',
            code: 'missing_flow',
            title: 'Missing flow',
            severity: 'blocker',
            summary: 'Flow missing',
            suggestedAction: 'Add flow',
          },
        ],
        nextCursor: 'iss-cursor-2',
      },
      error: null,
    });
    mocks.createLciaResultBuildRequest.mockResolvedValue({
      data: { buildId: 'b-new', workerJobId: 'j-b-new', name: 'Spring 2026' },
      error: null,
    });
    mocks.previewLciaResultPackage.mockResolvedValue({ data: samplePreview, error: null });
    mocks.publishLciaResultPackage.mockResolvedValue({
      data: { publicationId: 'pub-new', packageId: 'pkg-1', status: 'published' },
      error: null,
    });
    mocks.unpublishLciaResultPublication.mockResolvedValue({
      data: { publicationId: 'pub-1', status: 'unpublished' },
      error: null,
    });
    mocks.listLciaResultPublications.mockResolvedValue({
      data: [
        {
          publicationId: 'pub-1',
          packageId: 'pkg-1',
          packageName: 'Spring 2026',
          packageVersion: 'v1',
          status: 'published',
          isCurrent: true,
          displayDefaultImpactCategory: 'm-1:01.00.000',
          publishedAt: '2026-05-02T00:00:00Z',
          includedInputCount: 5,
          eligibleInputCount: 5,
        },
        {
          publicationId: 'pub-2',
          packageId: 'pkg-2',
          status: 'unpublished',
          isCurrent: false,
          unpublishedAt: '2026-05-01T00:00:00Z',
        },
      ],
      error: null,
    });
    mocks.refreshDataProductTasks.mockResolvedValue(undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            files: [
              {
                id: 'm-1',
                version: '01.00.000',
                description: 'Climate change',
                referenceQuantity: { 'common:shortDescription': 'kg CO2' },
              },
            ],
          }),
      }),
    );
  });

  it('denies access for non data_product_manager roles and handles role load error', async () => {
    mocks.getSystemUserRoleApi.mockResolvedValueOnce({ user_id: 'u1', role: 'member' });
    const v1 = renderPage();
    expect(await screen.findByText('403')).toBeInTheDocument();
    v1.unmount();

    mocks.getSystemUserRoleApi.mockRejectedValueOnce(new Error('auth fail'));
    const v2 = renderPage();
    expect(await screen.findByText('403')).toBeInTheDocument();
    v2.unmount();
  });

  it('covers directory view, Create Result Set dialog validation & submission, and deep-link navigation', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Spring 2026')).toBeInTheDocument();

    // Open Create dialog -> empty validation -> error -> success
    await user.click(screen.getByRole('button', { name: /Create result set/i }));
    const submitBtns = screen.getAllByRole('button', { name: /Create result set/i });
    await user.click(submitBtns[submitBtns.length - 1]);
    expect(screen.getByText('Result set name is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('New result set name'), {
      target: { value: 'New Set' },
    });
    mocks.createLciaResultSet.mockResolvedValueOnce({
      data: null,
      error: { message: 'Duplicate name' },
    });
    await user.click(submitBtns[submitBtns.length - 1]);
    expect(await screen.findByText('Duplicate name')).toBeInTheDocument();

    await user.click(submitBtns[submitBtns.length - 1]);
    expect(await screen.findByText('Back to result sets')).toBeInTheDocument();

    // Back to list -> click Autumn 2026 (no tasks -> builds tab)
    await user.click(screen.getByRole('button', { name: /Back to result sets/i }));
    expect(await screen.findByText('Autumn 2026')).toBeInTheDocument();
    await user.click(screen.getByText('Autumn 2026'));
    expect(await screen.findByText('Data completeness preflight')).toBeInTheDocument();
  });

  it('covers workspace Builds tab: closure preflight, issues, artifacts, build request, and job preview', async () => {
    const user = userEvent.setup();
    renderPage('/data-processing?resultSetId=rs-1&tab=builds&closureCheckId=cc-1');

    expect(await screen.findByText('Review calculation matrix stability')).toBeInTheDocument();
    expect(screen.getByText('Missing flow')).toBeInTheDocument();

    // Toggle technical evidence on issue & load more issues
    const evidenceBtns = screen.getAllByRole('button', { name: /Technical evidence/i });
    await user.click(evidenceBtns[0]);
    expect(screen.getByText('matrix_readiness_singular_risk_medium')).toBeInTheDocument();

    mocks.listClosureCheckIssues.mockResolvedValueOnce({
      data: { issues: [], nextCursor: undefined },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Load more issues/i }));

    // Trigger artifact error & rerun
    await user.click(screen.getByText('Trigger Artifact Error'));
    expect(screen.getByText('artifact err')).toBeInTheDocument();

    // Run closure check -> current_release_required error, then success
    mocks.createClosureCheck.mockResolvedValueOnce({
      data: null,
      error: { code: 'current_release_required', message: 'release missing' },
    });
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    expect(
      await screen.findByText(/current public release or snapshot is unavailable/i),
    ).toBeInTheDocument();

    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-new',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        requestedScopeHash: 'hash-scope',
        policyFingerprint: 'fp-1',
        blockerCodes: [],
        artifacts: [],
      },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    await waitFor(() =>
      expect(screen.queryByText('Data completeness check submitted')).not.toBeInTheDocument(),
    );

    // Select coverage mode subset -> shows scope mismatch -> switch back to global_eligible
    await user.click(screen.getByLabelText('Coverage mode'));
    await user.click(await screen.findByRole('option', { name: 'Subset' }));
    expect(screen.getByText(/current selection differs from this check/i)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Coverage mode'));
    await user.click(await screen.findByRole('option', { name: 'Global eligible' }));

    // Select default impact category & start calculation build
    await user.click(screen.getByLabelText('Default impact category'));
    await user.click(await screen.findByRole('option', { name: /Climate change/ }));
    await user.click(
      screen.getByRole('button', { name: /Start a new calculation with this check/i }),
    );
    expect(await screen.findByText('Result generation request submitted')).toBeInTheDocument();
    expect(mocks.upsertDataProductTasks).toHaveBeenCalled();

    // Refresh build jobs error & success
    mocks.refreshDataProductTasks.mockRejectedValueOnce(new Error('jobs err'));
    await user.click(screen.getByRole('button', { name: /Refresh jobs/i }));
    expect(await screen.findByText('jobs err')).toBeInTheDocument();

    // Preview result set from job eye button -> switches to Preview tab
    await user.click(screen.getAllByLabelText('Preview result set')[0]);
    expect(await screen.findByText('Solar Power')).toBeInTheDocument();
  });

  it('covers Preview tab (pagination, LCIA switch, process sheet, technical evidence), Exports tab, and Publication tab', async () => {
    const user = userEvent.setup();
    renderPage('/data-processing?resultSetId=rs-1&tab=preview&packageId=pkg-1');

    expect(await screen.findByText('Solar Power')).toBeInTheDocument();

    // Open Technical evidence
    await user.click(screen.getByRole('button', { name: /Technical evidence/i }));
    expect(screen.getByText('s3 / bundle')).toBeInTheDocument();

    // Open Process results Sheet -> click Open Exports inside mock bundle
    await user.click(screen.getAllByRole('button', { name: /View results/i })[0]);
    expect(await screen.findByTestId('mock-bundle-results')).toBeInTheDocument();
    const sheet = screen.getByRole('dialog', { name: 'Process results' });
    expect(sheet).toHaveAccessibleDescription('Process results');
    expect(sheet).toHaveClass('gap-0', 'p-0', 'max-w-full', 'sm:max-w-4xl');
    const header = sheet.querySelector('[data-slot="sheet-header"]')!;
    expect(header).toHaveClass('shrink-0', 'border-b');
    expect(header.querySelector('[data-slot="sheet-description"]')).toHaveClass('sr-only');
    expect(header).toContainElement(screen.getByRole('button', { name: 'Close' }));
    expect(header.nextElementSibling).toHaveClass('min-h-0', 'overflow-y-auto', 'flex-1');
    expect(header.nextElementSibling).toContainElement(screen.getByTestId('mock-bundle-results'));
    await user.click(screen.getByText('Open Exports'));
    expect(await screen.findByTestId('mock-bundle-exports')).toBeInTheDocument();

    // Review Calc switches back to builds
    await user.click(screen.getByText('Review Calc'));
    expect(await screen.findByText('Data completeness preflight')).toBeInTheDocument();

    // Switch back to Preview -> test impact switch, pagination, retry, and process navigation
    await user.click(screen.getByRole('tab', { name: 'Result Preview' }));
    await user.click(screen.getByRole('button', { name: /Load calculation version/i }));
    expect(await screen.findByText('Solar Power')).toBeInTheDocument();

    await user.click(screen.getByLabelText('LCIA method'));
    await user.click(await screen.findByRole('option', { name: /Acidification/ }));
    await user.click(screen.getByLabelText('Next page'));
    await user.click(screen.getByRole('button', { name: /Retry/i }));

    // Switch to Publication tab -> validation -> publish -> unpublish -> refresh
    await user.click(screen.getByRole('tab', { name: 'Publication' }));
    expect(await screen.findByTestId('mock-release-read-panel')).toBeInTheDocument();

    // Missing impact category validation
    await user.click(screen.getByRole('button', { name: /Publish result set/i }));
    expect(screen.getByText('Default impact category is required')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Publish default impact category'));
    await user.click(await screen.findByRole('option', { name: /Climate change/ }));
    fireEvent.change(screen.getByLabelText('Publish reason'), { target: { value: 'Release Q2' } });
    await user.click(screen.getByRole('button', { name: /Publish result set/i }));
    expect(await screen.findByText('Result set published')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Unpublish publication'));
    expect(await screen.findByText('Publication unpublished')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Refresh publications/i }));

    // Switch result set in top selector
    await user.click(screen.getByLabelText('Current result set'));
    await user.click(await screen.findByRole('option', { name: 'Autumn 2026' }));
  });

  it('covers missing resultSetId lookup, failed/cancelled/queued closure checks, empty exports, and empty lists', async () => {
    const user = userEvent.setup();

    // Missing result set context + fetch failure for LCIA list
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    mocks.listLciaResultSets.mockResolvedValueOnce({ data: { items: [] }, error: null });
    mocks.getLciaResultSet.mockResolvedValueOnce({ data: null, error: { message: 'Missing RS' } });
    const v1 = renderPage('/data-processing?resultSetId=rs-missing&tab=exports');
    expect(await screen.findByText('Missing RS')).toBeInTheDocument();
    expect(screen.getByText('Select a result set to continue')).toBeInTheDocument();
    v1.unmount();

    // Failed closure check + empty build jobs + empty publications + no packageId on exports tab
    mocks.tasks = [];
    mocks.listLciaResultPublications.mockResolvedValue({ data: [], error: { message: 'pub err' } });
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-fail',
        runStatus: 'failed',
        certificateValidity: 'none',
        scanCompleteness: 'incomplete',
        workerJob: { jobId: 'j-fail', errorCode: 'E_FAIL' },
        artifacts: [],
      },
      error: null,
    });
    const v2 = renderPage('/data-processing?closureCheckId=cc-fail&tab=builds');
    expect(await screen.findByText('Data completeness check failed to run')).toBeInTheDocument();
    expect(screen.getByTestId('data-product-jobs-empty')).toBeInTheDocument();

    // Method catalog unavailable error on closure check button
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    expect(
      screen.getByText('The reviewed LCIA method catalog is unavailable.'),
    ).toBeInTheDocument();

    // Exports tab with no selectedPackageId
    await user.click(screen.getByRole('tab', { name: 'Exports' }));
    expect(
      screen.getByText('Open a completed calculation in Results before exporting.'),
    ).toBeInTheDocument();

    // Publication tab with error + empty list + missing package validation
    await user.click(screen.getByRole('tab', { name: 'Publication' }));
    expect(screen.getByText('pub err')).toBeInTheDocument();
    expect(screen.getByTestId('data-product-publications-empty')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Publish result set/i }));
    expect(screen.getByText('Result set is required')).toBeInTheDocument();
    v2.unmount();

    // Cancelled & queued closure checks
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-cancel',
        runStatus: 'cancelled',
        certificateValidity: 'none',
        scanCompleteness: 'incomplete',
        artifacts: [],
      },
      error: null,
    });
    const v3 = renderPage('/data-processing?closureCheckId=cc-cancel&tab=builds');
    expect(
      await screen.findByText(
        'Data completeness check was cancelled. Run a new check to continue.',
      ),
    ).toBeInTheDocument();
    v3.unmount();

    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-q',
        runStatus: 'queued',
        certificateValidity: 'none',
        scanCompleteness: 'incomplete',
      },
      error: null,
    });
    const v4 = renderPage('/data-processing?closureCheckId=cc-q&tab=builds');
    expect(await screen.findByText(/The check is still running/i)).toBeInTheDocument();
    v4.unmount();
  });

  it('covers polling, terminal task dedup, check history, build validations, resultSet errors, and directory nextActions', async () => {
    const user = userEvent.setup();

    // 1. Directory query change, refresh, Cancel/Escape on create dialog, and nextAction=view_publication & preview
    mocks.listLciaResultSets.mockResolvedValueOnce({ data: null, error: null });
    const dirView = renderPage('/data-processing?rsOrder=oldest');
    expect(await screen.findByText('Unable to load result sets.')).toBeInTheDocument();

    mocks.listLciaResultSets.mockRejectedValueOnce(new Error('rs net err'));
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(await screen.findByText('rs net err')).toBeInTheDocument();

    mocks.listLciaResultSets.mockRejectedValueOnce('rs str err');
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(await screen.findByText('rs str err')).toBeInTheDocument();

    // Succeed -> search updates query -> Cancel & Escape create dialog
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(await screen.findByText('Spring 2026')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Search loaded names/i), {
      target: { value: 'Spring' },
    });

    await user.click(screen.getByRole('button', { name: /Create result set/i }));
    await user.click(screen.getByRole('button', { name: /Cancel/i }));
    await user.click(screen.getByRole('button', { name: /Create result set/i }));
    await user.keyboard('{Escape}');

    // Click Spring 2026 while published (nextAction='view_publication') -> navigates to Publication tab
    await user.click(screen.getByText('Spring 2026'));
    expect(await screen.findByTestId('mock-release-read-panel')).toBeInTheDocument();

    // Back to list keeps rsOrder=oldest (params.size > 0), clear publications so nextAction='preview'
    await user.click(screen.getByRole('button', { name: /Back to result sets/i }));
    mocks.listLciaResultPublications.mockResolvedValueOnce({ data: [], error: null });
    dirView.unmount();

    mocks.listLciaResultPublications.mockResolvedValue({ data: [], error: null });
    const prevActionView = renderPage('/data-processing');
    expect(await screen.findByText('Spring 2026')).toBeInTheDocument();
    await user.click(screen.getByText('Spring 2026'));
    expect(await screen.findByText('Solar Power')).toBeInTheDocument();
    prevActionView.unmount();

    // 2. Linked result set lookup found + missing fallback + refresh button in workspace error banner
    mocks.listLciaResultSets.mockResolvedValueOnce({ data: { items: [] }, error: null });
    mocks.getLciaResultSet.mockResolvedValueOnce({
      data: { resultSetId: 'rs-linked', name: 'Linked RS', createdAt: '2026-05-01T00:00:00Z' },
      error: null,
    });
    const linkedView = renderPage('/data-processing?resultSetId=rs-linked&tab=builds');
    expect(await screen.findByTestId('data-processing-result-set-rs-linked')).toHaveTextContent(
      'Linked RS',
    );
    linkedView.unmount();

    mocks.listLciaResultSets.mockResolvedValueOnce({ data: null, error: { message: 'ws rs err' } });
    const wsErrView = renderPage('/data-processing?resultSetId=rs-1&tab=builds');
    expect(await screen.findByText('ws rs err')).toBeInTheDocument();
    wsErrView.unmount();

    mocks.listLciaResultSets.mockResolvedValueOnce({ data: { items: [] }, error: null });
    mocks.getLciaResultSet.mockResolvedValueOnce({ data: null, error: null });
    const missingFallbackView = renderPage('/data-processing?resultSetId=rs-404&tab=builds');
    expect(await screen.findByText('The selected result set was not found.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Refresh$/i }));
    missingFallbackView.unmount();

    // 3. Closure polling + in-flight dedup via terminal closureTask + check history + artifact rerun errors + build validations
    const realSetTimeout = globalThis.setTimeout;
    const pollCallbacks: Array<() => void> = [];
    const timeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      fn: any,
      ms?: number,
      ...rest: any[]
    ) => {
      if (ms === 2000) {
        pollCallbacks.push(fn);
        return (900 + pollCallbacks.length) as any;
      }
      return realSetTimeout(fn, ms, ...rest);
    }) as any);

    mocks.tasks = [
      {
        schemaVersion: 'task-summary.v2',
        jobId: 'job-closure-run',
        jobKind: 'lcia.scope_closure_check',
        resultSetId: 'rs-1',
        closureCheckId: 'cc-run',
        workerStatus: 'running',
        runState: 'active',
        updatedAt: '2026-05-01T10:00:00Z',
        projectionUpdatedAt: '2026-05-01T10:00:00Z',
      },
      {
        schemaVersion: 'task-summary.v2',
        jobId: 'job-closure-hist',
        jobKind: 'lcia.scope_closure_check',
        resultSetId: 'rs-1',
        closureCheckId: 'cc-hist',
        workerStatus: 'completed',
        runState: 'terminal',
        updatedAt: '2026-05-01T09:00:00Z',
        projectionUpdatedAt: '2026-05-01T09:00:00Z',
      },
      {
        schemaVersion: 'task-summary.v2',
        jobId: 'job-b-run',
        jobKind: 'lcia_result.package_build',
        resultSetId: 'rs-1',
        title: '',
        workerStatus: 'running',
        runState: 'active',
        updatedAt: '2026-05-01T10:00:00Z',
        projectionUpdatedAt: '2026-05-01T10:00:00Z',
      },
      {
        schemaVersion: 'task-summary.v2',
        jobId: 'job-b-blk',
        jobKind: 'lcia_result.package_build',
        resultSetId: 'rs-1',
        title: 'Blocked Build',
        workerStatus: 'blocked',
        runState: 'terminal',
        updatedAt: '2026-05-01T10:00:00Z',
        projectionUpdatedAt: '2026-05-01T10:00:00Z',
      },
      {
        schemaVersion: 'task-summary.v2',
        jobId: 'job-b-q',
        jobKind: 'lcia_result.package_build',
        resultSetId: 'rs-1',
        title: 'Queued Build',
        workerStatus: 'queued',
        runState: 'active',
        updatedAt: '2026-05-01T10:00:00Z',
        projectionUpdatedAt: '2026-05-01T10:00:00Z',
      },
      {
        schemaVersion: 'task-summary.v2',
        jobId: 'job-b-none',
        jobKind: 'lcia_result.package_build',
        resultSetId: 'rs-1',
        title: 'No Status Build',
        workerStatus: undefined,
        runState: 'terminal',
        updatedAt: '2026-05-01T10:00:00Z',
        projectionUpdatedAt: '2026-05-01T10:00:00Z',
      },
      {
        schemaVersion: 'task-summary.v2',
        jobId: 'job-b-ready',
        jobKind: 'lcia_result.package_build',
        resultSetId: 'rs-1',
        resultPackageId: 'pkg-1',
        title: 'Ready Build',
        workerStatus: 'completed',
        runState: 'terminal',
        updatedAt: '2026-05-01T10:00:00Z',
        projectionUpdatedAt: '2026-05-01T10:00:00Z',
      },
    ];

    let resolveInFlight!: (v: any) => void;
    const inFlightPromise = new Promise((r) => {
      resolveInFlight = r;
    });
    mocks.getClosureCheck
      .mockResolvedValueOnce({
        data: {
          closureCheckId: 'cc-run',
          runStatus: 'running',
          certificateValidity: 'none',
          scanCompleteness: 'incomplete',
          workerJob: { jobId: 'job-closure-run' },
          artifacts: [{ artifactRole: 'closure_report_xlsx', artifactState: 'pending' }],
        },
        error: null,
      })
      .mockImplementationOnce(() => inFlightPromise as any);

    const pollView = renderPage(
      '/data-processing?resultSetId=rs-1&tab=builds&closureCheckId=cc-run',
    );
    expect(await screen.findByText(/The check is still running/i)).toBeInTheDocument();

    // Trigger poll #1 -> puts getClosureCheck in-flight
    await act(async () => {
      pollCallbacks.shift()?.();
    });
    // Transition closureTask to terminal while still in-flight -> hits both L587 AND L398 in-flight dedup!
    mocks.tasks = mocks.tasks.map((t) =>
      t.jobId === 'job-closure-run' ? { ...t, workerStatus: 'completed' } : t,
    );
    await act(async () => {
      mocks.listeners.forEach((cb) => cb());
    });
    // Resolve in-flight with still running (schedules second poll timer at L564!)
    await act(async () => {
      resolveInFlight({
        data: {
          closureCheckId: 'cc-run',
          runStatus: 'running',
          certificateValidity: 'none',
          scanCompleteness: 'incomplete',
          workerJob: { jobId: 'job-closure-run' },
          artifacts: [{ artifactRole: 'closure_report_xlsx', artifactState: 'pending' }],
        },
        error: null,
      });
    });
    // Fire the second scheduled poll callback (L564)
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-run',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        artifacts: [],
      },
      error: null,
    });
    await act(async () => {
      pollCallbacks.shift()?.();
    });

    // Switch Check history dropdown to cc-hist -> returns passed with empty issues & error issues
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-hist',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        requestedScopeHash: 'hash-scope',
        policyFingerprint: 'fp-1',
        blockerCodes: [],
        artifacts: [],
      },
      error: null,
    });
    mocks.listClosureCheckIssues.mockResolvedValueOnce({ data: null, error: null });
    await user.click(screen.getByLabelText('Check history'));
    await user.click(
      await screen.findByRole('option', {
        name: `${formatLocaleDateTime('2026-05-01T09:00:00Z', 'en-US')} · Completed`,
      }),
    );
    expect(await screen.findByText('Unable to load issues.')).toBeInTheDocument();

    // Trigger artifact rerun: closure_evidence_unavailable, non-Error throw, Error throw, null error fallback, summary error
    mocks.createClosureCheck.mockResolvedValueOnce({
      data: null,
      error: { code: 'closure_evidence_unavailable' },
    });
    await user.click(screen.getByText('Trigger Artifact Rerun'));
    expect(
      await screen.findByText(/current public release or snapshot is unavailable/i),
    ).toBeInTheDocument();

    mocks.createClosureCheck.mockRejectedValueOnce(new Error('boom-cmd'));
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    expect(await screen.findByText('boom-cmd')).toBeInTheDocument();

    mocks.createClosureCheck.mockRejectedValueOnce('raw-cmd');
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    expect(await screen.findByText('raw-cmd')).toBeInTheDocument();

    mocks.createClosureCheck.mockResolvedValueOnce({ data: null, error: {} });
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    expect(await screen.findByText('Command failed')).toBeInTheDocument();

    mocks.createClosureCheck.mockResolvedValueOnce({
      data: { closureCheckId: 'cc-sum-err' },
      error: null,
    });
    mocks.getClosureCheck.mockResolvedValueOnce({ data: null, error: null });
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    expect(await screen.findByText('Command failed')).toBeInTheDocument();

    // Refresh build jobs non-Error catch
    mocks.refreshDataProductTasks.mockRejectedValueOnce('raw-jobs-err');
    await user.click(screen.getByRole('button', { name: /Refresh jobs/i }));
    expect(await screen.findByText('raw-jobs-err')).toBeInTheDocument();

    // Click View results in existing-results Alert (L1419)
    await user.click(screen.getByRole('button', { name: /View results/i }));

    timeoutSpy.mockRestore();
    pollView.unmount();

    // 4. Standalone Builds without resultSetId: empty buildName error, typing buildName, invalid closure, missing catalog, empty issues, build without defaultImpactCategory
    mocks.tasks = [];
    mocks.getClosureCheck.mockResolvedValue({
      data: {
        closureCheckId: 'cc-standalone',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        requestedScopeHash: 'hash-scope',
        policyFingerprint: 'fp-1',
        blockerCodes: [],
        artifacts: [],
      },
      error: null,
    });
    mocks.listClosureCheckIssues.mockResolvedValue({ data: { issues: [] }, error: null });
    const standaloneView = renderPage('/data-processing?closureCheckId=cc-standalone&tab=builds');
    expect(await screen.findByText('No closure issues found.')).toBeInTheDocument();

    // Empty buildName validation
    await user.click(screen.getByRole('button', { name: /Generate result set/i }));
    expect(screen.getByText('Result set name is required')).toBeInTheDocument();

    // Type buildName & submit without defaultImpactCategory
    fireEvent.change(screen.getByLabelText('Result set name'), { target: { value: 'Manual Run' } });
    await user.click(screen.getByRole('button', { name: /Generate result set/i }));
    expect(await screen.findByText('Result generation request submitted')).toBeInTheDocument();

    // Run standalone closure check without resultSetId
    await user.click(screen.getByRole('button', { name: /Check data completeness/i }));
    standaloneView.unmount();

    // Build with missing requestedScopeHash (hits buildRequiresValidCertificate)
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-no-hash',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        blockerCodes: [],
        artifacts: [],
      },
      error: null,
    });
    const noHashView = renderPage('/data-processing?closureCheckId=cc-no-hash&tab=builds');
    expect(await screen.findByText('No closure issues found.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Result set name'), { target: { value: 'Manual Run' } });
    await user.click(screen.getByRole('button', { name: /Generate result set/i }));
    expect(
      screen.getByText(/Run a complete data check for the current selection/i),
    ).toBeInTheDocument();
    noHashView.unmount();

    // Build with unavailable method catalog
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    const noCatView = renderPage('/data-processing?closureCheckId=cc-standalone&tab=builds');
    expect(await screen.findByText('No closure issues found.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Result set name'), { target: { value: 'Manual Run' } });
    await user.click(screen.getByRole('button', { name: /Generate result set/i }));
    expect(
      screen.getByText('The reviewed LCIA method catalog is unavailable.'),
    ).toBeInTheDocument();
    noCatView.unmount();
  });

  it('covers Preview deep-link process sheet close, Previous page, process link nav, unready/error previews, and Publication edge cases', async () => {
    const user = userEvent.setup();

    // 1. Preview with deep-link processId/Version -> Sheet opens & closes; Export all; Previous page; process link nav
    mocks.previewLciaResultPackage.mockResolvedValueOnce({
      data: {
        ...samplePreview,
        detailPage: {
          ...samplePreview.detailPage,
          offset: 20,
          totalCount: 40,
          rows: [
            {
              rowNumber: 21,
              processId: 'pr-1',
              processVersion: '01.00.000',
              processName: 'Solar Power',
              value: 0.42,
            },
            { rowNumber: 22, processId: 'pr-only', value: 1 },
            { rowNumber: 23, value: '' },
          ],
        },
        impactOptions: [
          {
            impactCategoryId: 'm-1:01.00.000',
            impactName: 'Climate',
            impactVersion: '01.00.000',
            unit: 'kg CO2',
          },
          { impactCategoryId: 'm-nosuffix', impactName: 'Plain Impact' },
          {},
        ],
      },
      error: null,
    });
    const deepView = renderPage(
      '/data-processing?resultSetId=rs-1&tab=preview&packageId=pkg-1&processId=pr-1&processVersion=01.00.000',
    );
    expect(await screen.findByTestId('mock-bundle-results')).toBeInTheDocument();
    // Close sheet via Escape (L2465)
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByTestId('mock-bundle-results')).not.toBeInTheDocument(),
    );

    // Click Previous page (L2216)
    await user.click(screen.getByLabelText('Previous page'));
    expect(await screen.findByText('Solar Power')).toBeInTheDocument();

    // Click Export all results (L2040) -> switches to Exports tab -> switch back to Preview
    await user.click(screen.getByRole('button', { name: /Export all results/i }));
    expect(await screen.findByTestId('mock-bundle-exports')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Result Preview' }));

    // Preview error, null-data, missing-detailPage, & unready detailPage with inputManifest + snapshotSource
    mocks.previewLciaResultPackage.mockResolvedValueOnce({
      data: null,
      error: { message: 'preview boom' },
    });
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('preview boom')).toBeInTheDocument();

    mocks.previewLciaResultPackage.mockResolvedValueOnce({ data: null, error: null });
    await user.click(screen.getByRole('button', { name: /Load calculation version/i }));

    mocks.previewLciaResultPackage.mockResolvedValueOnce({
      data: { summary: { packageId: 'pkg-1' } },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Load calculation version/i }));
    expect(
      await screen.findByText('Calculation results are not available for this preview.'),
    ).toBeInTheDocument();

    mocks.previewLciaResultPackage.mockResolvedValueOnce({
      data: {
        summary: { packageId: 'pkg-1', status: 'partial' },
        inputManifest: { processes: [{ stateCode: 100 }] },
        artifactManifest: { snapshotSource: { snapshotId: 'snap-source-1' } },
        detailPage: {
          status: 'unavailable',
          reason: 'artifact_missing',
          impactCategoryId: 'm-fallback',
          rows: [],
        },
      },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Load calculation version/i }));
    expect(
      await screen.findByText('Calculation results are not available for this preview.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Technical evidence/i }));
    expect(screen.getByText('snap-source-1')).toBeInTheDocument();

    // Reload ready preview and click Solar Power link -> navigates to /mydata/processes
    mocks.previewLciaResultPackage.mockResolvedValueOnce({ data: samplePreview, error: null });
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    await user.click(await screen.findByRole('link', { name: 'Solar Power' }));
    expect(await screen.findByText('Process Route Target')).toBeInTheDocument();
    deepView.unmount();

    // 2. Initial preview effect error + catch + empty previewSelectPackageId validation
    mocks.previewLciaResultPackage.mockResolvedValueOnce({
      data: null,
      error: { message: 'init err' },
    });
    const initErrView = renderPage('/data-processing?resultSetId=rs-1&tab=preview&packageId=pkg-1');
    expect(await screen.findByText('init err')).toBeInTheDocument();
    initErrView.unmount();

    mocks.previewLciaResultPackage.mockRejectedValueOnce(new Error('init reject'));
    const initCatchView = renderPage(
      '/data-processing?resultSetId=rs-1&tab=preview&packageId=pkg-1',
    );
    expect(await screen.findByText(/init reject/)).toBeInTheDocument();
    initCatchView.unmount();

    const emptySelView = renderPage('/data-processing?resultSetId=rs-1&tab=preview');
    await user.click(await screen.findByRole('button', { name: /Load calculation version/i }));
    expect(screen.getByText('Result set is required')).toBeInTheDocument();
    emptySelView.unmount();

    // 3. Publication sorting tie-break, null data, missing publicationId/packageId, and publish without reason
    mocks.listLciaResultPublications.mockResolvedValueOnce({ data: null, error: null });
    const nullPubView = renderPage('/data-processing?closureCheckId=cc-1&tab=publication');
    expect(await screen.findByTestId('data-product-publications-empty')).toBeInTheDocument();
    nullPubView.unmount();

    mocks.listLciaResultPublications.mockResolvedValueOnce({
      data: [
        { status: 'queued', isCurrent: false },
        { status: 'published', isCurrent: false, publishedAt: '2026-05-03T00:00:00Z' },
        { status: 'unpublished', isCurrent: false, unpublishedAt: '2026-05-02T00:00:00Z' },
        { status: 'queued', isCurrent: false },
      ],
      error: null,
    });
    const pubEdgeView = renderPage('/data-processing?packageId=pkg-1&tab=publication');
    expect(await screen.findByTestId('data-product-publication-0')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Publish default impact category'));
    await user.click(await screen.findByRole('option', { name: /Climate change/ }));
    await user.click(screen.getByRole('button', { name: /Publish result set/i }));
    expect(await screen.findByText('Result set published')).toBeInTheDocument();
    pubEdgeView.unmount();
  });
  it('uses the canonical preview page capacity and resets the offset when capacity changes', async () => {
    const user = userEvent.setup();
    mocks.previewLciaResultPackage.mockImplementation(
      ({ rowOffset = 0, rowLimit = 50 }: { rowOffset?: number; rowLimit?: number }) =>
        Promise.resolve({
          data: {
            ...samplePreview,
            detailPage: {
              ...samplePreview.detailPage,
              totalCount: 120,
              limit: rowLimit,
              offset: rowOffset,
            },
          },
          error: null,
        }),
    );
    renderPage('/data-processing?resultSetId=rs-1&tab=preview&packageId=pkg-1');
    await screen.findByText('Solar Power');
    expect(mocks.previewLciaResultPackage).toHaveBeenCalledWith(
      expect.objectContaining({ rowOffset: 0, rowLimit: 50 }),
    );
    await user.click(screen.getByRole('button', { name: /^Next page$/ }));
    await waitFor(() =>
      expect(mocks.previewLciaResultPackage).toHaveBeenLastCalledWith(
        expect.objectContaining({ rowOffset: 50, rowLimit: 50 }),
      ),
    );
    await user.click(screen.getByRole('combobox', { name: 'Results per page' }));
    await user.click(await screen.findByRole('option', { name: '20 / page' }));
    await waitFor(() =>
      expect(mocks.previewLciaResultPackage).toHaveBeenLastCalledWith(
        expect.objectContaining({ rowOffset: 0, rowLimit: 20 }),
      ),
    );
    await user.click(screen.getByRole('button', { name: /^Next page$/ }));
    await waitFor(() =>
      expect(mocks.previewLciaResultPackage).toHaveBeenLastCalledWith(
        expect.objectContaining({ rowOffset: 20, rowLimit: 20 }),
      ),
    );
  });
  it('shows live worker phase/progress, refreshes feed transitions and polls beyond the old limit with visibility/focus recovery', async () => {
    mocks.tasks = [];
    const summary = {
      closureCheckId: 'cc-live',
      runStatus: 'queued',
      certificateValidity: 'unavailable',
      scanCompleteness: 'incomplete',
      workerJob: { jobId: 'job-live' },
      artifacts: [],
    };
    mocks.getClosureCheck.mockReset().mockResolvedValue({ data: summary, error: null });
    const view = renderPage('/data-processing?closureCheckId=cc-live&tab=builds');
    await screen.findByText('Pending');
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    try {
      act(() => {
        mocks.tasks = [
          {
            ...sampleTasks[0],
            jobId: 'job-live',
            closureCheckId: 'cc-live',
            domainStatus: 'queued',
            workerStatus: 'running',
            phase: 'validate_documents',
            progressFraction: 0.45,
          },
        ];
        mocks.listeners.forEach((fn) => fn());
      });
      await act(async () => {});
      expect(screen.getByText('Validating datasets')).toBeInTheDocument();
      expect(screen.getByRole('progressbar', { value: { now: 45 } })).toBeInTheDocument();
      expect(screen.getByText('45%')).toBeInTheDocument();
      const afterRunning = mocks.getClosureCheck.mock.calls.length;
      act(() => {
        mocks.tasks = mocks.tasks.map((t) => ({
          ...t,
          phase: 'validate_lcia_readiness',
          progressFraction: 0.6,
        }));
        mocks.listeners.forEach((fn) => fn());
      });
      await act(async () => {});
      expect(mocks.getClosureCheck.mock.calls.length).toBeGreaterThan(afterRunning);
      expect(screen.getByText('Checking calculation readiness')).toBeInTheDocument();
      for (let index = 0; index < 35; index++)
        await act(async () => {
          await vi.advanceTimersByTimeAsync(5000);
        });
      expect(mocks.getClosureCheck.mock.calls.length).toBeGreaterThan(30);
      visibility.mockReturnValue('hidden');
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      const hiddenCount = mocks.getClosureCheck.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60000);
      });
      act(() => window.dispatchEvent(new Event('focus')));
      expect(mocks.getClosureCheck).toHaveBeenCalledTimes(hiddenCount);
      visibility.mockReturnValue('visible');
      let finish!: (value: any) => void;
      mocks.getClosureCheck.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
      });
      expect(mocks.getClosureCheck).toHaveBeenCalledTimes(hiddenCount + 1);
      // Verify transient poll rejection does not stall subsequent polling, then resolve terminal state
      let rejectPoll!: (reason?: unknown) => void;
      mocks.getClosureCheck.mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectPoll = reject;
          }),
      );
      await act(async () => {
        finish({ data: summary, error: null });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      await act(async () => {
        rejectPoll(new Error('transient poll failure'));
      });
      mocks.getClosureCheck.mockResolvedValueOnce({
        data: { ...summary, workerJob: { status: 'failed' } },
        error: null,
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(screen.getByText('Data completeness check failed to run')).toBeInTheDocument();
      const terminalCount = mocks.getClosureCheck.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000);
      });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
      });
      expect(mocks.getClosureCheck).toHaveBeenCalledTimes(terminalCount);
    } finally {
      view.unmount();
      visibility.mockRestore();
      vi.useRealTimers();
    }
  });

  it('keeps diagnostic JSON in evidence, highlights blocked checks and provides dismissible command feedback', async () => {
    const user = userEvent.setup();
    mocks.tasks = [];
    mocks.getClosureCheck.mockResolvedValue({
      data: {
        closureCheckId: 'cc-polish',
        runStatus: 'blocked',
        certificateValidity: 'unavailable',
        scanCompleteness: 'complete',
        artifacts: [],
      },
      error: null,
    });
    mocks.listClosureCheckIssues.mockResolvedValue({
      data: {
        issues: [
          {
            issueId: 'evidence-1',
            code: 'reference_target_missing',
            title: 'Raw title',
            severity: 'info',
            summary: 'A referenced dataset is missing. Evidence: {"missing":2}',
            occurrenceCount: 2,
            affectedRootCount: 1,
          },
        ],
      },
      error: null,
    });
    const view = renderPage('/data-processing?closureCheckId=cc-polish&tab=builds');
    const issue = await screen.findByTestId('closure-issue-evidence-1');
    expect(issue).toHaveTextContent('Referenced dataset missing');
    expect(issue).toHaveTextContent('2 occurrences');
    expect(issue).toHaveTextContent('1 affected root');
    expect(issue).not.toHaveTextContent('"missing"');
    await user.click(screen.getByRole('button', { name: 'Technical evidence' }));
    expect(issue).toHaveTextContent('"missing": 2');
    await user.click(screen.getByRole('button', { name: 'Trigger Artifact Error' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('artifact err')).not.toBeInTheDocument();
    mocks.createClosureCheck.mockResolvedValueOnce({
      data: { closureCheckId: 'cc-polish-new', workerJobId: 'worker-polish-new' },
      error: null,
    });
    mocks.getClosureCheck.mockResolvedValue({
      data: {
        closureCheckId: 'cc-polish-new',
        runStatus: 'queued',
        certificateValidity: 'unavailable',
        scanCompleteness: 'incomplete',
        artifacts: [],
      },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: 'Check data completeness' }));
    expect(await screen.findByText('Data completeness check submitted')).toBeInTheDocument();
    const alert = screen.getByText('Data completeness check submitted').closest('[role="alert"]')!;
    expect(alert.querySelector('[data-slot="alert-title"]')).not.toHaveTextContent(
      'worker-polish-new',
    );
    expect(alert.querySelector('[data-slot="alert-description"]')).toHaveTextContent(
      'worker-polish-new',
    );
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-polish-new',
        runStatus: 'blocked',
        certificateValidity: 'unavailable',
        scanCompleteness: 'complete',
        artifacts: [],
      },
      error: null,
    });
    act(() => window.dispatchEvent(new Event('focus')));
    await waitFor(() =>
      expect(screen.queryByText('Data completeness check submitted')).not.toBeInTheDocument(),
    );
    view.unmount();
  });
});
