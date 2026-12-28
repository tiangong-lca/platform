import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createClosureReportDownload: vi.fn(),
  getClosureCheck: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/dataProducts', () => ({
  createClosureReportDownload: (...args: unknown[]) => mocks.createClosureReportDownload(...args),
  getClosureCheck: (...args: unknown[]) => mocks.getClosureCheck(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mocks.toastError(...args),
  },
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  ClosureArtifactList,
  ClosureTaskDetail,
} from '@/features/data-processing/ClosureTaskDetail';
import {
  artifactForProcess,
  artifactInlineByteSize,
  assertInlineArtifact,
  buildImpactCategoryOptions,
  closureArtifactLifecycleState,
  closureCheckNeedsPolling,
  effectiveClosureRunStatus,
  effectiveClosureTaskStatus,
  effectiveClosureProgress,
  closureCheckPollDelayMs,
  commandSummaryRows,
  createSubmittedBuildTask,
  firstDisplayString,
  firstNumberText,
  firstString,
  formatArtifactByteSize,
  formatBundleNumber,
  formatClosureTimestamp,
  formatTimestamp,
  hashValue,
  isRecord,
  isTerminalTaskStatus,
  MAX_INLINE_ARTIFACT_BYTES,
  newIdempotencyToken,
  normalizeStatus,
  numberField,
  packageCountLabel,
  packageOptionFromTaskSummary,
  packageOptionsFromTaskSummaries,
  parseDataProcessingDeepLink,
  parseImpactCategoryOptionLabel,
  processDetailHref,
  processOptionLabel,
  recordArray,
  recordsToCsv,
  resolveLocalizedText,
  reviewedLciaMethodSet,
  saveBlobDownload,
  scopeSelectionKey,
  selectedImpactCategoryIdentity,
  stateCodeCountsFromProcesses,
  stateCodeCountsFromScope,
  stateCodeFromProcess,
  statusToneFromValue,
  stringifyCommandData,
  summarizeSnapshotCoverage,
  summarizeSnapshotMatrix,
  unknownArray,
} from '@/features/data-processing/dataProcessingHelpers';
import { ResultSetDirectory } from '@/features/data-processing/ResultSetDirectory';

describe('Phase 6C dataProcessingHelpers, ClosureTaskDetail & ResultSetDirectory', () => {
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClosureReportDownload.mockResolvedValue({
      status: 200,
      data: { signedDownloadUrl: 'https://example.com/report.xlsx', filename: 'report.xlsx' },
      error: null,
    });
    mocks.getClosureCheck.mockResolvedValue({
      data: {
        closureCheckId: 'cc-1',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        blockerCodes: [],
        workerJob: { jobId: 'job-1', phase: 'done', progressFraction: 1 },
        artifacts: [],
      },
      error: null,
    });
  });

  it('covers every pure helper in dataProcessingHelpers.ts', () => {
    expect(isTerminalTaskStatus('completed')).toBe(true);
    expect(isTerminalTaskStatus('running')).toBe(false);
    expect(isTerminalTaskStatus(undefined)).toBe(false);

    expect(newIdempotencyToken()).toBeTruthy();
    const origCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', undefined);
    expect(newIdempotencyToken()).toContain('closure-check-');
    vi.stubGlobal('crypto', origCrypto);

    const opts = [
      { value: 'm-1', version: '01.00.000', label: 'Climate (01.00.000 / kg CO2)' },
      { value: ' ', version: '01.00.000', label: 'Empty' },
    ];
    expect(selectedImpactCategoryIdentity(123, opts)).toBeNull();
    expect(selectedImpactCategoryIdentity('missing', opts)).toBeNull();
    expect(selectedImpactCategoryIdentity('m-1', opts)).toEqual({
      id: 'm-1',
      version: '01.00.000',
    });
    expect(reviewedLciaMethodSet(opts)).toEqual([{ id: 'm-1', version: '01.00.000' }]);
    expect(scopeSelectionKey({})).toContain('global_eligible');

    expect(parseDataProcessingDeepLink('')).toMatchObject({
      activeTabKey: 'builds',
      resultSetId: undefined,
    });
    expect(
      parseDataProcessingDeepLink(
        '?tab=preview&packageId=p1&processId=pr1&processVersion=01.00.000&closureCheckId=c1&resultBuildId=b1&resultSetId=rs1',
      ),
    ).toEqual({
      activeTabKey: 'preview',
      packageId: 'p1',
      processId: 'pr1',
      processVersion: '01.00.000',
      closureCheckId: 'c1',
      resultBuildId: 'b1',
      resultSetId: 'rs1',
    });

    expect(stringifyCommandData(null)).toBe('-');
    expect(stringifyCommandData('ok')).toBe('ok');
    expect(stringifyCommandData({ a: 1 })).toBe('{"a":1}');
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(firstString('', ' ', 'hi')).toBe('hi');
    expect(normalizeStatus(null)).toBe('');
    expect(statusToneFromValue('completed')).toBe('success');
    expect(statusToneFromValue('failed')).toBe('error');
    expect(statusToneFromValue('running')).toBe('processing');
    expect(statusToneFromValue('queued')).toBe('warning');
    expect(statusToneFromValue('other')).toBe('default');

    expect(firstNumberText(undefined, 42)).toBe('42');
    expect(firstNumberText('', '10')).toBe('10');
    expect(firstNumberText(NaN, '')).toBeUndefined();
    expect(firstDisplayString('-', 'unknown', 'kg')).toBe('kg');
    expect(unknownArray('x')).toEqual([]);
    expect(recordArray([{ a: 1 }, 'skip'])).toEqual([{ a: 1 }]);

    expect(
      packageCountLabel({ value: '1', label: '1', packageId: '1', includedInputCount: '3' }),
    ).toBe('3');
    expect(
      packageCountLabel({ value: '1', label: '1', packageId: '1', eligibleInputCount: '5' }),
    ).toBe('5');
    expect(packageCountLabel({ value: '1', label: '1', packageId: '1' })).toBeUndefined();
    expect(
      packageCountLabel({
        value: '1',
        label: '1',
        packageId: '1',
        includedInputCount: '3',
        eligibleInputCount: '5',
      }),
    ).toBe('3/5');

    expect(stateCodeFromProcess(null)).toBe('-');
    expect(
      stateCodeCountsFromProcesses([{ stateCode: 100 }, { state_code: 200 }, {}]),
    ).toHaveLength(3);
    expect(
      stateCodeCountsFromScope([
        { stateCode: 100, count: 2 },
        { state_code: 200, count: '3' },
        { count: 'bad' },
      ]),
    ).toEqual([
      { stateCode: '100', count: 2 },
      { stateCode: '200', count: 3 },
    ]);

    expect(formatArtifactByteSize('')).toBe('-');
    expect(formatArtifactByteSize(-1)).toBe('-');
    expect(formatArtifactByteSize(512)).toBe('512 B');
    expect(formatArtifactByteSize('2048')).toBe('2.0 KB');
    expect(formatArtifactByteSize(2 * 1024 * 1024)).toBe('2.00 MB');

    expect(formatTimestamp(undefined)).toBe('-');
    expect(formatTimestamp('2026-05-01T10:30:00Z')).toBe('2026-05-01 10:30');
    expect(formatTimestamp('custom-date')).toBe('custom-date');

    expect(numberField(5)).toBe(5);
    expect(numberField('7')).toBe(7);
    expect(numberField('bad')).toBe(0);
    expect(processDetailHref('p1', '01.00.000')).toContain('/mydata/processes?');

    expect(summarizeSnapshotMatrix(null)).toBeUndefined();
    expect(summarizeSnapshotMatrix('[matrix] process_count=10 flow_count=20 impact_count=5')).toBe(
      'process_count=10 flow_count=20 impact_count=5',
    );
    expect(summarizeSnapshotMatrix('[matrix] fallback')).toBe('fallback');
    expect(
      summarizeSnapshotCoverage('[coverage] unique_match=9 any_match=10 singular_risk=low'),
    ).toBe('unique_match=9 any_match=10 singular_risk=low');
    expect(summarizeSnapshotCoverage('[coverage] plain-summary')).toBe('plain-summary');

    expect(createSubmittedBuildTask(null)).toBeNull();
    expect(
      createSubmittedBuildTask({ workerJobId: 'j1', buildId: 'b1', name: 'Set A' }),
    ).toMatchObject({ jobId: 'j1', title: 'Set A' });
    expect(createSubmittedBuildTask({ worker_job_id: 'j2' })).toMatchObject({
      jobId: 'j2',
      title: 'Result set generation',
    });

    expect(packageOptionFromTaskSummary({ jobId: 'j1' } as any)).toBeNull();
    expect(
      packageOptionFromTaskSummary({ jobId: 'j1', resultPackageId: 'pkg-0', title: 'Zero' } as any),
    ).toMatchObject({ packageId: 'pkg-0', label: 'Zero' });
    expect(
      packageOptionsFromTaskSummaries([
        {
          jobId: 'j1',
          resultPackageId: 'pkg-1',
          title: '',
          progressCounters: { completed: 2, total: 3 },
        } as any,
        { jobId: 'j2' } as any,
      ]),
    ).toEqual([
      {
        value: 'pkg-1',
        label: 'pkg-1',
        packageId: 'pkg-1',
        packageName: '',
        status: undefined,
        includedInputCount: '2',
        eligibleInputCount: '3',
      },
    ]);

    expect(resolveLocalizedText('plain', 'en-US')).toBe('plain');
    expect(
      resolveLocalizedText(
        [null, { '@xml:lang': 'zh', '#text': '中文' }, { '@xml:lang': 'en', '#text': 'English' }],
        'en-US',
      ),
    ).toBe('English');
    expect(resolveLocalizedText([{ '@xml:lang': 'de', '#text': 'Deutsch' }], 'en-US')).toBe(
      'Deutsch',
    );
    expect(resolveLocalizedText([{ '#text': '' }, { '@xml:lang': 'en' }], 'en-US')).toBe('');
    expect(resolveLocalizedText({ '#text': 'Obj' }, 'en-US')).toBe('Obj');
    expect(resolveLocalizedText({}, 'en-US')).toBe('');
    expect(resolveLocalizedText(42, 'en-US')).toBe('');

    expect(
      buildImpactCategoryOptions(
        {
          files: [
            {
              id: 'm1',
              version: '01.00.000',
              description: 'Climate',
              referenceQuantity: { 'common:shortDescription': 'kg CO2' },
            },
            { id: 'm2', version: '01.00.000' },
            { id: '', version: 'bad' },
            { id: 123, version: null } as any,
          ],
        },
        'en-US',
      ),
    ).toHaveLength(2);
    expect(buildImpactCategoryOptions({}, 'en-US')).toEqual([]);

    expect(parseImpactCategoryOptionLabel(undefined)).toEqual({});
    expect(parseImpactCategoryOptionLabel('Plain')).toEqual({ name: 'Plain' });
    expect(parseImpactCategoryOptionLabel('Climate (01.00.000 / kg / eq)')).toEqual({
      name: 'Climate',
      version: '01.00.000',
      unit: 'kg / eq',
    });

    expect(closureCheckNeedsPolling(null)).toBe(false);
    expect(closureCheckNeedsPolling({ runStatus: 'queued' } as any)).toBe(true);
    expect(
      closureCheckNeedsPolling({
        runStatus: 'passed',
        artifacts: [{ artifactState: 'pending' }],
      } as any),
    ).toBe(true);

    const futureIso = new Date(Date.now() + 60_000).toISOString();
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    expect(closureArtifactLifecycleState(undefined, Date.now(), true)).toBe('expired');
    expect(closureArtifactLifecycleState(undefined, Date.now())).toBe('unavailable');
    expect(closureArtifactLifecycleState({ artifactState: 'pending' } as any, Date.now())).toBe(
      'preparing',
    );
    expect(
      closureArtifactLifecycleState(
        { artifactState: 'ready', artifactExpiresAt: futureIso } as any,
        Date.now(),
      ),
    ).toBe('available');
    expect(
      closureArtifactLifecycleState(
        { artifactState: 'ready', artifactExpiresAt: pastIso } as any,
        Date.now(),
      ),
    ).toBe('expired');
    expect(closureArtifactLifecycleState({ artifactState: 'expired' } as any, Date.now())).toBe(
      'expired',
    );
    expect(closureArtifactLifecycleState({ artifactState: 'failed' } as any, Date.now())).toBe(
      'failed',
    );
    expect(closureArtifactLifecycleState({ artifactState: 'other' } as any, Date.now())).toBe(
      'unavailable',
    );

    expect(formatClosureTimestamp('')).toBe('-');
    expect(formatClosureTimestamp('not-a-date')).toBe('not-a-date');
    expect(formatClosureTimestamp('2026-05-01T12:00:00Z')).toBe('2026-05-01 12:00');

    expect(
      artifactForProcess(
        [
          { kind: 'lci' } as any,
          { kind: 'lci', firstProcessIndex: 0 } as any,
          { kind: 'lci', firstProcessIndex: 0, lastProcessIndex: 5 } as any,
        ],
        'lci',
        3,
      ),
    ).toBeDefined();
    expect(artifactInlineByteSize({ byteSize: 100, uncompressedByteSize: 200 } as any)).toBe(200);
    expect(artifactInlineByteSize({ byteSize: 100 } as any)).toBe(100);
    expect(() => assertInlineArtifact({ byteSize: MAX_INLINE_ARTIFACT_BYTES + 1 } as any)).toThrow(
      /too large/,
    );
    expect(formatBundleNumber(NaN)).toBe('-');
    expect(formatBundleNumber(0)).toBe('0');
    expect(formatBundleNumber(1e7)).toContain('e+');
    expect(formatBundleNumber(12.34)).toContain('12.34');
    expect(
      processOptionLabel({
        processIndex: 2,
        rootProcess: { id: 'p-1', version: '01.00.000' },
      } as any),
    ).toBe('p-1 · 01.00.000 · #2');
    expect(recordsToCsv(['a', 'b'], [[null, 'x,"y"']])).toBe('a,b\n,"x,""y"""\n');

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    saveBlobDownload('test.csv', new Blob(['a']));
    expect(clickSpy).toHaveBeenCalled();
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();

    expect(hashValue('')).toBe('-');
    expect(hashValue('abc')).toBe('abc');

    const t = (_id: string, d: string) => d;
    expect(commandSummaryRows('createResultSet', { resultSetId: 'rs-1' }, t)).toHaveLength(1);
    expect(
      commandSummaryRows(
        'createClosureCheck',
        { closureCheckId: 'cc-1', workerJob: { jobId: 'j1' } },
        t,
      ),
    ).toHaveLength(2);
    expect(
      commandSummaryRows('createBuild', { buildId: 'b1', workerJob: { id: 'j1' } }, t),
    ).toHaveLength(2);
    expect(
      commandSummaryRows(
        'publishPackage',
        { publicationId: 'p1', packageId: 'pk1', status: 'published' },
        t,
      ),
    ).toHaveLength(3);
    expect(commandSummaryRows('unpublishPublication', 'unpublished', t)).toHaveLength(1);
    expect(commandSummaryRows('unpublishPublication', { status: 'unpublished' }, t)).toHaveLength(
      1,
    );
  });

  it('covers ClosureArtifactList and ClosureTaskDetail across lifecycle states, polling, download, and errors', async () => {
    const user = userEvent.setup();
    const futureIso = new Date(Date.now() + 60_000).toISOString();
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const onDownloadError = vi.fn();
    const onRerun = vi.fn();

    // ClosureArtifactList: available + failed + expiry + 410 + network error + generic error
    const { rerender } = render(
      <AppIntlProvider>
        <ClosureArtifactList
          canDownloadReport
          onDownloadError={onDownloadError}
          onRerun={onRerun}
          closureCheck={
            {
              closureCheckId: 'cc-1',
              runStatus: 'passed',
              certificateValidity: 'valid',
              scanCompleteness: 'complete',
              artifacts: [
                {
                  artifactRole: 'closure_report_xlsx',
                  artifactState: 'ready',
                  artifactExpiresAt: futureIso,
                  filename: 'issues.xlsx',
                  format: 'xlsx',
                  mediaType: 'application/vnd.ms-excel',
                  size: 1024,
                  checksumSha256: 'sha-1',
                },
                {
                  artifactRole: 'closure_issue_manifest',
                  artifactState: 'failed',
                  artifactExpiresAt: pastIso,
                },
              ],
            } as any
          }
        />
      </AppIntlProvider>,
    );

    await user.click(screen.getByRole('button', { name: /Download issue report/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: /Run check again/i }));
    expect(onRerun).toHaveBeenCalled();

    // Download generic failure & thrown failure & 410 expired
    mocks.createClosureReportDownload.mockResolvedValueOnce({
      status: 500,
      data: null,
      error: { code: 'err' },
    });
    await user.click(screen.getByRole('button', { name: /Download issue report/i }));
    await waitFor(() => expect(onDownloadError).toHaveBeenCalled());

    mocks.createClosureReportDownload.mockRejectedValueOnce(new Error('net'));
    await user.click(screen.getByRole('button', { name: /Download issue report/i }));
    await waitFor(() => expect(onDownloadError).toHaveBeenCalledTimes(2));

    mocks.createClosureReportDownload.mockResolvedValueOnce({
      status: 410,
      data: null,
      error: { code: 'closure_report_expired' },
    });
    await user.click(screen.getByRole('button', { name: /Download issue report/i }));
    await waitFor(() => expect(onDownloadError).toHaveBeenCalledTimes(3));

    // Pending + ready manifest without onDownloadError (uses toast.error), plus expiry timer sort/fire & undefined artifacts
    const realWinSetTimeout = window.setTimeout;
    let expiryFn: (() => void) | undefined;
    const winTimeoutSpy = vi.spyOn(window, 'setTimeout').mockImplementation(((
      fn: any,
      ms?: number,
      ...rest: any[]
    ) => {
      if (typeof ms === 'number' && ms > 10_000) {
        expiryFn = fn;
        return 4321 as any;
      }
      return realWinSetTimeout(fn, ms, ...rest);
    }) as any);
    rerender(
      <AppIntlProvider>
        <ClosureArtifactList
          canDownloadReport
          closureCheck={
            {
              closureCheckId: 'cc-2',
              runStatus: 'running',
              certificateValidity: 'none',
              scanCompleteness: 'incomplete',
              artifacts: [
                { artifactRole: 'closure_report_xlsx', artifactState: 'pending' },
                {
                  artifactRole: 'closure_report_xlsx',
                  artifactState: 'ready',
                  artifactExpiresAt: new Date(Date.now() + 120_000).toISOString(),
                },
                {
                  artifactRole: 'closure_issue_manifest',
                  artifactState: 'ready',
                  artifactExpiresAt: futureIso,
                },
                {
                  artifactRole: 'closure_report_xlsx',
                  artifactState: 'ready',
                  artifactExpiresAt: pastIso,
                },
              ],
            } as any
          }
        />
      </AppIntlProvider>,
    );
    act(() => {
      expiryFn?.();
    });
    winTimeoutSpy.mockRestore();

    mocks.createClosureReportDownload.mockResolvedValueOnce({
      status: 500,
      data: null,
      error: { code: 'err' },
    });
    await user.click(screen.getByRole('button', { name: /Download machine result manifest/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());

    rerender(
      <AppIntlProvider>
        <ClosureArtifactList
          canDownloadReport
          closureCheck={
            {
              closureCheckId: 'cc-empty',
              runStatus: 'passed',
              certificateValidity: 'valid',
              scanCompleteness: 'complete',
            } as any
          }
        />
      </AppIntlProvider>,
    );

    // ClosureTaskDetail: initial error + retry -> polling running -> failed -> cancelled -> passed with blockers
    const realSetTimeout = globalThis.setTimeout;
    let pollFn: (() => void) | undefined;
    const timeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      fn: any,
      ms?: number,
      ...rest: any[]
    ) => {
      if (ms === 2000) {
        pollFn = fn;
        return 1234 as any;
      }
      return realSetTimeout(fn, ms, ...rest);
    }) as any);

    mocks.getClosureCheck.mockRejectedValueOnce('raw-reject');
    const detailView = render(
      <AppIntlProvider>
        <ClosureTaskDetail closureCheckId='cc-10' canDownloadReport />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Task details are currently unavailable.')).toBeInTheDocument();

    mocks.getClosureCheck.mockRejectedValueOnce(new Error('fetch err'));
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(await screen.findByText('fetch err')).toBeInTheDocument();

    mocks.getClosureCheck.mockResolvedValueOnce({ data: null, error: null });
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(await screen.findByText('Task details are currently unavailable.')).toBeInTheDocument();

    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-10',
        runStatus: 'running',
        certificateValidity: 'none',
        scanCompleteness: 'incomplete',
        blockerCodes: ['b1'],
        workerJob: { jobId: 'j-10', phase: 'scan', progressFraction: 0.5 },
        artifacts: [],
      },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(await screen.findByText(/scan · 50%/)).toBeInTheDocument();
    expect(screen.getByText('b1')).toBeInTheDocument();

    // Poll returns error while keeping previous closureCheck (shows warning banner)
    mocks.getClosureCheck.mockResolvedValueOnce({ data: null, error: { message: 'poll fail' } });
    pollFn?.();
    expect(await screen.findByText('poll fail')).toBeInTheDocument();

    // Rerender with failed & cancelled
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-11',
        runStatus: 'failed',
        certificateValidity: 'none',
        scanCompleteness: 'incomplete',
        workerJob: { phase: 'fail' },
        artifacts: [],
      },
      error: null,
    });
    detailView.rerender(
      <AppIntlProvider>
        <ClosureTaskDetail closureCheckId='cc-11' canDownloadReport />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Data completeness check failed to run')).toBeInTheDocument();

    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-12',
        runStatus: 'cancelled',
        certificateValidity: 'none',
        scanCompleteness: 'incomplete',
        artifacts: [],
      },
      error: null,
    });
    detailView.rerender(
      <AppIntlProvider>
        <ClosureTaskDetail closureCheckId='cc-12' canDownloadReport />
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText(
        'Data completeness check was cancelled. Run a new check to continue.',
      ),
    ).toBeInTheDocument();

    // Rerender with passed (terminal ok -> null alert)
    mocks.getClosureCheck.mockResolvedValueOnce({
      data: {
        closureCheckId: 'cc-13',
        runStatus: 'passed',
        certificateValidity: 'valid',
        scanCompleteness: 'complete',
        blockerCodes: [],
        artifacts: [],
      },
      error: null,
    });
    detailView.rerender(
      <AppIntlProvider>
        <ClosureTaskDetail closureCheckId='cc-13' canDownloadReport />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('0 blocking issues')).toBeInTheDocument();

    timeoutSpy.mockRestore();
    detailView.unmount();
  });

  it('covers ResultSetDirectory search, clear, status filter, sort, pagination, loading, empty, and error states', async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    const onOpen = vi.fn();
    const onCreate = vi.fn();
    const onRefresh = vi.fn();

    const resultSets = Array.from({ length: 22 }, (_, i) => ({
      resultSetId: `rs-${String(i + 1).padStart(2, '0')}`,
      name: `Result Set ${i + 1}`,
      createdAt:
        i === 20
          ? '2026-05-22T00:00:00Z'
          : `2026-05-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`,
    })) as any[];

    const { rerender } = render(
      <AppIntlProvider>
        <ResultSetDirectory
          resultSets={resultSets}
          tasks={[]}
          publications={[]}
          loading={false}
          error='Load warning'
          search='?rsSize=20&rsPage=1'
          onQueryChange={onQueryChange}
          onOpen={onOpen}
          onCreate={onCreate}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );

    expect(screen.getByText('Load warning')).toBeInTheDocument();
    expect(screen.getByText('Result Set 22')).toBeInTheDocument();

    await user.click(screen.getByText('Result Set 22'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    await user.click(screen.getAllByRole('button', { name: /Start check/i })[0]);
    expect(onOpen).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: /Create result set/i }));
    expect(onCreate).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(onRefresh).toHaveBeenCalled();

    // Pagination next & size change & search & status filter & order
    await user.click(screen.getByLabelText('Next page'));
    expect(onQueryChange).toHaveBeenCalledWith(expect.stringContaining('rsPage=2'));

    fireEvent.change(screen.getByLabelText(/Search loaded names/i), { target: { value: 'Set 2' } });
    expect(onQueryChange).toHaveBeenCalledWith(expect.stringContaining('rsQuery=Set+2'));

    await user.click(screen.getByLabelText('Calculation'));
    await user.click(await screen.findByRole('option', { name: /Status unavailable/i }));
    await user.click(screen.getByLabelText('Creation order'));
    await user.click(await screen.findByRole('option', { name: /Oldest first/i }));
    await user.click(screen.getByLabelText('Results per page'));
    await user.click(await screen.findByRole('option', { name: '50 / page' }));

    // Rerender with query + oldest + page 2 -> clear query & prev page
    rerender(
      <AppIntlProvider>
        <ResultSetDirectory
          resultSets={resultSets}
          tasks={[]}
          publications={[]}
          loading={false}
          error={null}
          search='?rsQuery=Result&rsOrder=oldest&rsSize=20&rsPage=2'
          onQueryChange={onQueryChange}
          onOpen={onOpen}
          onCreate={onCreate}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByLabelText('Clear'));
    await user.click(screen.getByLabelText('Previous page'));

    // Non-empty with status filter active + empty states
    rerender(
      <AppIntlProvider>
        <ResultSetDirectory
          resultSets={resultSets}
          tasks={[]}
          publications={[]}
          loading={false}
          error={null}
          search='?rsStatus=unknown'
          onQueryChange={onQueryChange}
          onOpen={onOpen}
          onCreate={onCreate}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('Result Set 22')).toBeInTheDocument();

    // Loading & empty states
    rerender(
      <AppIntlProvider>
        <ResultSetDirectory
          resultSets={[]}
          tasks={[]}
          publications={[]}
          loading={true}
          error={null}
          search=''
          onQueryChange={onQueryChange}
          onOpen={onOpen}
          onCreate={onCreate}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    rerender(
      <AppIntlProvider>
        <ResultSetDirectory
          resultSets={[]}
          tasks={[]}
          publications={[]}
          loading={false}
          error={null}
          search='?rsStatus=ready'
          onQueryChange={onQueryChange}
          onOpen={onOpen}
          onCreate={onCreate}
          onRefresh={onRefresh}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();
  });
});

describe('closure worker status and adaptive polling', () => {
  it('prioritizes terminal domain state, worker failures, and observable progress', () => {
    for (const runStatus of ['passed', 'blocked', 'failed', 'cancelled'] as const) {
      expect(
        effectiveClosureRunStatus({ runStatus, workerJob: { status: 'running' } as any }),
      ).toBe(runStatus);
      expect(effectiveClosureTaskStatus({ domainStatus: runStatus, workerStatus: 'running' })).toBe(
        runStatus,
      );
    }
    for (const workerStatus of ['running', 'waiting', 'failed', 'cancelled'] as const) {
      const expected = workerStatus === 'waiting' ? 'running' : workerStatus;
      expect(
        effectiveClosureRunStatus({
          runStatus: 'queued',
          workerJob: { status: workerStatus } as any,
        }),
      ).toBe(expected);
      expect(effectiveClosureRunStatus({ runStatus: 'queued' }, { workerStatus })).toBe(expected);
    }
    expect(
      effectiveClosureRunStatus(
        { runStatus: 'queued', workerJob: { status: 'cancelled' } as any },
        { workerStatus: 'failed' },
      ),
    ).toBe('failed');
    expect(effectiveClosureRunStatus({ runStatus: 'running' })).toBe('running');
    expect(
      effectiveClosureRunStatus({
        runStatus: 'queued',
        workerJob: { progressFraction: 0.1 } as any,
      }),
    ).toBe('running');
    expect(
      effectiveClosureRunStatus(
        { runStatus: 'queued' },
        { workerStatus: 'queued', progressFraction: 0.2 },
      ),
    ).toBe('running');
    expect(
      effectiveClosureRunStatus(
        { runStatus: 'queued', workerJob: { progressFraction: 0 } as any },
        { workerStatus: 'queued', progressFraction: 0.5 },
      ),
    ).toBe('queued');
    expect(effectiveClosureRunStatus({ runStatus: 'queued' })).toBe('queued');
    expect(effectiveClosureTaskStatus({ domainStatus: 'queued', workerStatus: 'running' })).toBe(
      'running',
    );
    expect(effectiveClosureTaskStatus({ workerStatus: 'waiting' })).toBe('waiting');
    expect(effectiveClosureProgress({})).toEqual({ phase: undefined, percent: undefined });
    expect(effectiveClosureProgress({}, { phase: 'load_scope', progressFraction: 0.456 })).toEqual({
      phase: 'load_scope',
      percent: 46,
    });
    for (const [fraction, percent] of [
      [-1, 0],
      [0, 0],
      [0.5, 50],
      [2, 100],
    ]) {
      expect(
        effectiveClosureProgress(
          { workerJob: { phase: 'validate_documents', progressFraction: fraction } as any },
          { phase: 'load_scope', progressFraction: 0.1 },
        ),
      ).toEqual({ phase: 'validate_documents', percent });
    }
    expect(
      closureCheckNeedsPolling({ runStatus: 'queued', workerJob: { status: 'failed' } } as any),
    ).toBe(false);
    expect(
      closureCheckNeedsPolling({
        runStatus: 'queued',
        workerJob: { status: 'cancelled' },
        artifacts: [{ artifactState: 'pending' }],
      } as any),
    ).toBe(true);
    expect(
      closureCheckNeedsPolling({ runStatus: 'queued' } as any, { workerStatus: 'cancelled' }),
    ).toBe(false);
    expect(closureCheckPollDelayMs(0)).toBe(2000);
    expect(closureCheckPollDelayMs(14)).toBe(2000);
    expect(closureCheckPollDelayMs(15)).toBe(5000);
    expect(closureCheckPollDelayMs(1000)).toBe(5000);
  });

  it('keeps a queued worker running beyond 30 reads, pauses hidden timers, resumes immediately and deduplicates focus', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const summary = {
      closureCheckId: 'cc-long',
      runStatus: 'queued',
      certificateValidity: 'unavailable',
      scanCompleteness: 'incomplete',
      workerJob: { status: 'running', phase: 'validate_documents', progressFraction: 0.5 },
      artifacts: [],
    };
    mocks.getClosureCheck.mockReset().mockResolvedValue({ data: summary, error: null });
    const view = render(
      <AppIntlProvider initialLocale='en-US'>
        <ClosureTaskDetail closureCheckId='cc-long' canDownloadReport />
      </AppIntlProvider>,
    );
    try {
      await act(async () => {});
      expect(screen.getByText('Running')).toBeInTheDocument();
      expect(screen.getByText('Pending')).toBeInTheDocument();
      expect(screen.getByText(/Validating datasets/)).toBeInTheDocument();
      for (let index = 0; index < 35; index++)
        await act(async () => {
          await vi.advanceTimersByTimeAsync(index < 14 ? 2000 : 5000);
        });
      expect(mocks.getClosureCheck.mock.calls.length).toBeGreaterThan(30);
      const beforeSignal = mocks.getClosureCheck.mock.calls.length;
      view.rerender(
        <AppIntlProvider initialLocale='en-US'>
          <ClosureTaskDetail
            closureCheckId='cc-long'
            canDownloadReport
            refreshSignal='running:new'
          />
        </AppIntlProvider>,
      );
      await act(async () => {});
      expect(mocks.getClosureCheck).toHaveBeenCalledTimes(beforeSignal + 1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(mocks.getClosureCheck).toHaveBeenCalledTimes(beforeSignal + 1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(mocks.getClosureCheck).toHaveBeenCalledTimes(beforeSignal + 2);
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
      await act(async () => {
        finish({ data: { ...summary, workerJob: { status: 'failed' } }, error: null });
      });
      expect(screen.getByText('Data completeness check failed to run')).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000);
      });
      act(() => window.dispatchEvent(new Event('focus')));
      expect(mocks.getClosureCheck).toHaveBeenCalledTimes(hiddenCount + 1);
      mocks.getClosureCheck.mockResolvedValueOnce({
        data: { ...summary, workerJob: { jobId: 'j-long' } },
        error: null,
      });
      view.rerender(
        <AppIntlProvider initialLocale='en-US'>
          <ClosureTaskDetail
            closureCheckId='cc-long'
            canDownloadReport
            closureTask={{
              workerStatus: 'running',
              phase: 'discover_reference_graph',
              progressFraction: 0.42,
            }}
            refreshSignal='running:task-fallback'
          />
        </AppIntlProvider>,
      );
      await act(async () => {});
      expect(screen.getByText('Running')).toBeInTheDocument();
      expect(screen.getByText(/Discovering references · 42%/)).toBeInTheDocument();
      view.rerender(
        <AppIntlProvider initialLocale='en-US'>
          <ClosureTaskDetail
            closureCheckId='cc-long'
            canDownloadReport
            closureTask={{ workerStatus: 'cancelled' }}
            refreshSignal='cancelled:task-fallback'
          />
        </AppIntlProvider>,
      );
      await act(async () => {});
      expect(screen.getByText(/Data completeness check was cancelled/)).toBeInTheDocument();
    } finally {
      view.unmount();
      visibility.mockRestore();
      vi.useRealTimers();
    }
  });

  it('waits until visible on mount and ignores success and rejection after switching or unmounting', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    mocks.getClosureCheck.mockReset();
    const view = render(
      <AppIntlProvider>
        <ClosureTaskDetail closureCheckId='old' canDownloadReport />
      </AppIntlProvider>,
    );
    expect(mocks.getClosureCheck).not.toHaveBeenCalled();
    let resolveOld!: (value: any) => void;
    mocks.getClosureCheck.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    );
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    let rejectNew!: (value: any) => void;
    mocks.getClosureCheck.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectNew = reject;
        }),
    );
    view.rerender(
      <AppIntlProvider>
        <ClosureTaskDetail closureCheckId='new' canDownloadReport />
      </AppIntlProvider>,
    );
    await act(async () => {
      resolveOld({ data: { closureCheckId: 'old', runStatus: 'running' }, error: null });
    });
    expect(screen.queryByTestId('closure-task-detail-old')).not.toBeInTheDocument();
    view.unmount();
    await act(async () => rejectNew(new Error('stale')));
    visibility.mockRestore();
  });
});
