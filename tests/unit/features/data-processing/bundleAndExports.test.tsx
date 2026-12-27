import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '../../components/shared/deferred';

const mocks = vi.hoisted(() => ({
  getCalculationExport: vi.fn(),
  requestCalculationExport: vi.fn(),
  fetchFreshCalculationExportBlob: vi.fn(),
  getCalculationBundle: vi.fn(),
  fetchCalculationBundleRecords: vi.fn(),
  fetchCalculationBundleArtifactText: vi.fn(),
  fetchFreshCalculationBundleDownloadBlob: vi.fn(),
  readMetadata: vi.fn(),
  cachedFlowName: vi.fn(),
  resultMethodMetadata: vi.fn(),
}));

vi.mock('@/services/lcaReleases', () => ({
  getCalculationExport: (...args: unknown[]) => mocks.getCalculationExport(...args),
  requestCalculationExport: (...args: unknown[]) => mocks.requestCalculationExport(...args),
  fetchFreshCalculationExportBlob: (...args: unknown[]) =>
    mocks.fetchFreshCalculationExportBlob(...args),
  getCalculationBundle: (...args: unknown[]) => mocks.getCalculationBundle(...args),
  fetchCalculationBundleRecords: (...args: unknown[]) =>
    mocks.fetchCalculationBundleRecords(...args),
  fetchCalculationBundleArtifactText: (...args: unknown[]) =>
    mocks.fetchCalculationBundleArtifactText(...args),
  fetchFreshCalculationBundleDownloadBlob: (...args: unknown[]) =>
    mocks.fetchFreshCalculationBundleDownloadBlob(...args),
}));

vi.mock('@/services/lcaReleases/presentation', () => ({
  createResultMetadataReader: () => {
    const fn: any = (...args: unknown[]) => mocks.readMetadata(...args);
    fn.cachedFlowName = (...args: unknown[]) => mocks.cachedFlowName(...args);
    return fn;
  },
  resultReferenceKey: (ref: { id: string; version: string }) => `${ref.id}@${ref.version}`,
  resultMethodMetadata: (...args: unknown[]) => mocks.resultMethodMetadata(...args),
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { CalculationBundlePanel } from '@/features/data-processing/CalculationBundlePanel';
import { CalculationExportsPanel } from '@/features/data-processing/CalculationExportsPanel';

const sampleBundle = {
  calculationBundle: {
    artifactCount: 4,
    manifestSha256: 'sha-manifest',
    manifestDownload: {
      signedDownloadUrl: 'https://example.com/bundle.json',
      sha256: 'sha-manifest',
      byteSize: 100,
      mediaType: 'application/json',
    },
    manifest: {
      schemaVersion: '1.0',
      bundleContentHash: 'sha-content',
      scope: { selectionManifestHash: 'sha-sel', processCount: 2 },
      snapshot: { id: 'snap-1', sha256: 'sha-snap', impactCount: 3 },
      methodSet: { methodIdentityManifestSha256: 'sha-m', factorManifestSha256: 'sha-f' },
    },
    artifacts: [
      { kind: 'process_axis', byteSize: 100, firstProcessIndex: 0, lastProcessIndex: 1 },
      { kind: 'coverage', byteSize: 100 },
      { kind: 'lci', byteSize: 100, firstProcessIndex: 0, lastProcessIndex: 0 },
      { kind: 'lcia', byteSize: 100, firstProcessIndex: 0, lastProcessIndex: 0 },
    ],
    downloads: [
      {
        role: 'lci_parquet',
        group: 'results',
        fileName: 'lci.parquet',
        recordCount: 10,
        sha256: 'sha-r',
        byteSize: 1024,
        mediaType: 'application/octet-stream',
        signedDownloadUrl: 'https://example.com/lci.parquet',
      },
      {
        role: 'matrix_bin',
        group: 'advanced_data',
        fileName: 'matrix.bin',
        recordCount: 2,
        sha256: 'sha-a',
        byteSize: 2048,
        mediaType: 'application/octet-stream',
        signedDownloadUrl: 'https://example.com/matrix.bin',
      },
      {
        role: 'audit_json',
        group: 'audit_evidence',
        fileName: 'audit.json',
        recordCount: 1,
        sha256: 'sha-u',
        byteSize: 512,
        mediaType: 'application/json',
        signedDownloadUrl: 'https://example.com/audit.json',
      },
    ],
  },
};

const sampleProcesses = [
  {
    processIndex: 0,
    rootProcess: { id: 'p-1', version: '01.00.000' },
    quantitativeReference: {
      meanAmount: 1,
      referenceUnit: 'kg',
      flow: { id: 'f-ref', version: '01.00.000' },
    },
  },
  {
    processIndex: 1,
    rootProcess: { id: 'p-2', version: '01.00.000' },
    quantitativeReference: {
      meanAmount: 2,
      referenceUnit: 'kWh',
      flow: { id: 'f-ref2', version: '01.00.000' },
    },
  },
];

const sampleLciRows = Array.from({ length: 27 }, (_, idx) => ({
  processIndex: 0,
  flow: { id: `flow-${idx}`, version: '01.00.000' },
  direction: idx === 0 ? 'Input' : idx === 1 ? 'Output' : 'Custom',
  unit: 'kg',
  location: idx === 0 ? 'CN' : undefined,
  meanAmount: idx + 0.5,
}));

const sampleLciaRows = [
  { processIndex: 0, method: { id: 'm-1', version: '01.00.000' }, meanAmount: 1.5 },
  { processIndex: 0, method: { id: 'm-2', version: '01.00.000' }, meanAmount: 2.5 },
];

describe('Phase 6C CalculationExportsPanel & CalculationBundlePanel', () => {
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:dl');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCalculationExport.mockResolvedValue({
      data: { status: 'not_requested', progress: null },
      error: null,
    });
    mocks.requestCalculationExport.mockResolvedValue({
      data: { status: 'queued', progress: 0.4 },
      error: null,
    });
    mocks.fetchFreshCalculationExportBlob.mockResolvedValue(new Blob(['data']));
    mocks.getCalculationBundle.mockResolvedValue({ data: sampleBundle, error: null });
    mocks.fetchCalculationBundleArtifactText.mockResolvedValue(JSON.stringify({ complete: true }));
    mocks.fetchCalculationBundleRecords.mockImplementation((artifact: any) => {
      if (artifact.kind === 'process_axis') return Promise.resolve(sampleProcesses);
      if (artifact.kind === 'lci') return Promise.resolve(sampleLciRows);
      return Promise.resolve(sampleLciaRows);
    });
    mocks.fetchFreshCalculationBundleDownloadBlob.mockResolvedValue(new Blob(['zip']));
    mocks.readMetadata.mockResolvedValue({
      'p-1@01.00.000': { name: 'Electricity Process' },
      'f-ref@01.00.000': { name: 'Ref Flow' },
      'flow-0@01.00.000': { name: 'Coal' },
    });
    mocks.cachedFlowName.mockReturnValue('');
    mocks.resultMethodMetadata.mockImplementation((m: any) =>
      m.id === 'm-1' ? { name: 'Climate', unit: 'kg CO2' } : { name: '-', unit: 'MJ' },
    );
  });

  it('generates the matrix report only on request and saves the workbook and manifest separately', async () => {
    const user = userEvent.setup();
    render(
      <AppIntlProvider>
        <CalculationExportsPanel packageId='pkg-1' />
      </AppIntlProvider>,
    );

    const format = screen.getByLabelText('Export format');
    expect(format).toHaveTextContent('Parquet');
    expect(format).toHaveClass(
      'h-auto min-h-9 w-auto min-w-44 max-w-full text-left',
      '[&>span]:whitespace-normal [&>span]:wrap-anywhere',
    );
    expect(mocks.getCalculationExport).toHaveBeenCalledWith('pkg-1', 'parquet', 0);
    await user.click(format);
    const label = 'Matrix calculation report (XLSX)';
    await user.click(await screen.findByRole('option', { name: label }));
    expect(format).toHaveTextContent(label);
    expect(mocks.getCalculationExport).toHaveBeenLastCalledWith('pkg-1', 'matrix_report_xlsx', 0);
    expect(mocks.requestCalculationExport).not.toHaveBeenCalled();

    const workbook = { fileName: 'matrix-report.xlsx', recordCount: 2, byteSize: 1024 };
    const manifest = { fileName: 'export-manifest.json', recordCount: 1, byteSize: 256 };
    const completed = {
      packageId: 'pkg-1',
      format: 'matrix_report_xlsx',
      status: 'completed',
      result: { files: [workbook], manifest, totalFiles: 1, offset: 0, nextOffset: null },
    };
    mocks.getCalculationExport.mockResolvedValueOnce({ data: completed, error: null });
    await user.click(screen.getByRole('button', { name: 'Generate export' }));
    expect(mocks.requestCalculationExport).toHaveBeenCalledWith('pkg-1', 'matrix_report_xlsx');

    expect(await screen.findByText(/^1 file\./)).toBeInTheDocument();
    await user.click(await screen.findByLabelText('Download matrix-report.xlsx'));
    await user.click(screen.getByRole('button', { name: 'Download export manifest' }));
    expect(mocks.fetchFreshCalculationExportBlob.mock.calls).toEqual([
      [completed, workbook],
      [completed, manifest],
    ]);
    expect(clickSpy.mock.contexts).toMatchObject([
      { download: 'matrix-report.xlsx' },
      { download: 'export-manifest.json' },
    ]);
  });

  it.each([
    ['de-DE', 1, /^1 Datei\./],
    ['de-DE', 2, /^2 Dateien\./],
    ['fr-FR', 1, /^1 fichier\./],
    ['fr-FR', 2, /^2 fichiers\./],
    ['zh-CN', 1, /^共 1 个文件。/],
    ['zh-CN', 2, /^共 2 个文件，可逐个下载。/],
  ] as const)('renders the %s export file count for %i', async (locale, totalFiles, expected) => {
    mocks.getCalculationExport.mockResolvedValueOnce({
      data: { status: 'completed', result: { totalFiles, files: [], manifest: {} } },
      error: null,
    });
    render(
      <AppIntlProvider initialLocale={locale}>
        <CalculationExportsPanel packageId='pkg-1' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it('blocks refresh until the pending export request is acknowledged', async () => {
    const user = userEvent.setup();
    const queued = { data: { status: 'queued', progress: null }, error: null };
    const request = deferred<typeof queued>();
    mocks.requestCalculationExport.mockReturnValueOnce(request.promise);
    render(
      <AppIntlProvider>
        <CalculationExportsPanel packageId='pkg-1' />
      </AppIntlProvider>,
    );

    const generate = screen.getByRole('button', { name: 'Generate export' });
    const refresh = screen.getByRole('button', { name: 'Refresh export status' });
    await waitFor(() => expect(generate).toBeEnabled());
    expect(refresh).toBeEnabled();
    await user.click(generate);
    expect(refresh).toBeDisabled();
    await user.click(refresh);
    expect(mocks.getCalculationExport).toHaveBeenCalledTimes(1);

    mocks.getCalculationExport.mockResolvedValueOnce(queued);
    await act(async () => request.resolve(queued));
    expect(screen.getByText('Export in progress')).toBeInTheDocument();
    expect(mocks.getCalculationExport).toHaveBeenCalledTimes(2);
    expect(refresh).toBeEnabled();
    expect(generate).toBeDisabled();
  });

  it.each(['success', 'failure'])(
    'ignores late status, generation and download %s after switching packages',
    async (outcome) => {
      const user = userEvent.setup();
      const queued = { data: { status: 'queued', progress: null }, error: null };
      const read = deferred<typeof queued>();
      const request = deferred<typeof queued>();
      const download = deferred<Blob>();
      const result = { totalFiles: 1, files: [], manifest: { fileName: 'manifest.json' } };
      mocks.getCalculationExport
        .mockReturnValueOnce(read.promise)
        .mockResolvedValueOnce({ data: { status: 'not_requested' }, error: null })
        .mockResolvedValueOnce({ data: { status: 'completed', result }, error: null });
      mocks.requestCalculationExport.mockReturnValueOnce(request.promise);
      mocks.fetchFreshCalculationExportBlob.mockReturnValueOnce(download.promise);
      const panel = (packageId: string) => (
        <AppIntlProvider>
          <CalculationExportsPanel packageId={packageId} />
        </AppIntlProvider>
      );

      const { rerender } = render(panel('loading'));
      rerender(panel('generating'));
      const generate = screen.getByRole('button', { name: 'Generate export' });
      await waitFor(() => expect(generate).toBeEnabled());
      await user.click(generate);
      rerender(panel('downloading'));
      await user.click(await screen.findByRole('button', { name: 'Download export manifest' }));
      rerender(panel('current'));
      await waitFor(() => expect(generate).toBeEnabled());

      await act(async () => {
        if (outcome === 'success') {
          read.resolve(queued);
          request.resolve(queued);
          download.resolve(new Blob());
        } else {
          for (const pending of [read, request, download]) pending.reject(new Error('stale error'));
        }
      });
      expect(generate).toBeEnabled();
      expect(screen.queryByText('stale error')).not.toBeInTheDocument();
      expect(mocks.getCalculationExport).toHaveBeenCalledTimes(4);
      expect(clickSpy).not.toHaveBeenCalled();
    },
  );

  it('covers CalculationExportsPanel across not_requested, generate, polling, ready downloads, pagination, terminal, and errors', async () => {
    const user = userEvent.setup();
    const realSetTimeout = globalThis.setTimeout;
    let pollFn: (() => void) | undefined;
    const timeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      fn: any,
      ms?: number,
      ...rest: any[]
    ) => {
      if (ms === 4000) {
        pollFn = fn;
        return 777 as any;
      }
      return realSetTimeout(fn, ms, ...rest);
    }) as any);

    const onReview = vi.fn();
    render(
      <AppIntlProvider>
        <CalculationExportsPanel packageId='pkg-1' onReviewCalculation={onReview} />
      </AppIntlProvider>,
    );

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Generate export/i })).toBeEnabled(),
    );

    // Generate fails -> error alert (null error fallback + non-Error throw + Error message)
    mocks.requestCalculationExport.mockResolvedValueOnce({ data: null, error: null });
    await user.click(screen.getByRole('button', { name: /Generate export/i }));
    expect(await screen.findByText('Export request failed')).toBeInTheDocument();

    mocks.requestCalculationExport.mockRejectedValueOnce('raw-req-err');
    await user.click(screen.getByRole('button', { name: /Generate export/i }));
    expect(await screen.findByText('raw-req-err')).toBeInTheDocument();

    mocks.requestCalculationExport.mockResolvedValueOnce({
      data: null,
      error: { message: 'req fail' },
    });
    await user.click(screen.getByRole('button', { name: /Generate export/i }));
    expect(await screen.findByText('req fail')).toBeInTheDocument();

    // Generate succeeds -> triggers reload which returns running with null progress, then 50%
    mocks.requestCalculationExport.mockResolvedValueOnce({
      data: { status: 'queued', progress: null },
      error: null,
    });
    mocks.getCalculationExport.mockResolvedValueOnce({
      data: { status: 'running', progress: null },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Generate export/i }));
    expect(await screen.findByText(/^Export in progress$/i)).toBeInTheDocument();

    mocks.getCalculationExport.mockResolvedValueOnce({
      data: { status: 'running', progress: 0.5 },
      error: null,
    });
    pollFn?.();
    expect(await screen.findByText(/Export in progress 50%/i)).toBeInTheDocument();

    // Poll returns ready with 25 total files (pagination!)
    mocks.getCalculationExport.mockResolvedValueOnce({
      data: {
        status: 'ready',
        progress: null,
        result: {
          totalFiles: 25,
          manifest: { fileName: 'manifest.json', recordCount: 1, byteSize: 1024 },
          files: [{ fileName: 'part-0.parquet', recordCount: 100, byteSize: 1024 * 1024 }],
        },
      },
      error: null,
    });
    pollFn?.();
    expect(await screen.findByText('part-0.parquet')).toBeInTheDocument();
    expect(screen.getByText(/^25 files\./)).toBeInTheDocument();

    // Download manifest & file (success + error)
    await user.click(screen.getByRole('button', { name: /Download export manifest/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());

    mocks.fetchFreshCalculationExportBlob.mockRejectedValueOnce(new Error('dl fail'));
    await user.click(screen.getByLabelText('Download part-0.parquet'));
    expect(await screen.findByText('dl fail')).toBeInTheDocument();

    mocks.fetchFreshCalculationExportBlob.mockRejectedValueOnce('raw-dl-err');
    await user.click(screen.getByLabelText('Download part-0.parquet'));
    expect(await screen.findByText('raw-dl-err')).toBeInTheDocument();

    // Pagination Next & Prev
    mocks.getCalculationExport.mockResolvedValue({
      data: {
        status: 'ready',
        progress: null,
        result: {
          totalFiles: 25,
          manifest: { fileName: 'manifest.json', recordCount: 1, byteSize: 1024 },
          files: [{ fileName: 'part-1.parquet', recordCount: 50, byteSize: 512 }],
        },
      },
      error: null,
    });
    await user.click(screen.getByLabelText('Next page'));
    expect(await screen.findByText('part-1.parquet')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Previous page'));

    // Change format -> terminal frozen_method_axis_missing -> toggle evidence + click Review calculation
    mocks.getCalculationExport.mockResolvedValueOnce({
      data: {
        status: 'failed',
        progress: null,
        errorCode: 'frozen_method_axis_missing',
        workerJobId: 'wj-1',
        errorMessage: 'missing method',
      },
      error: null,
    });
    await user.click(screen.getByLabelText('Export format'));
    await user.click(await screen.findByRole('option', { name: 'CSV parts' }));
    expect(await screen.findByText(/lacks the frozen method data/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Technical evidence/i }));
    expect(screen.getByText(/frozen_method_axis_missing/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Review calculation/i }));
    expect(onReview).toHaveBeenCalled();

    // Refresh -> generic terminal failure + getCalculationExport error
    mocks.getCalculationExport.mockResolvedValueOnce({
      data: { status: 'blocked', progress: null },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Refresh export status/i }));
    expect(await screen.findByText(/Refreshing only checks status/i)).toBeInTheDocument();

    mocks.getCalculationExport.mockResolvedValueOnce({ data: null, error: null });
    await user.click(screen.getByRole('button', { name: /Refresh export status/i }));
    expect(await screen.findByText('Export status unavailable')).toBeInTheDocument();

    mocks.getCalculationExport.mockRejectedValueOnce('raw-load-err');
    await user.click(screen.getByRole('button', { name: /Refresh export status/i }));
    expect(await screen.findByText('raw-load-err')).toBeInTheDocument();

    timeoutSpy.mockRestore();
  });

  it('covers CalculationBundlePanel full, results, exports, errors, legacy, CSV/JSON export, LCI filter/paging, and downloads', async () => {
    const user = userEvent.setup();

    // 1. Legacy unavailable (empty state without Retry) + generic error with Retry
    mocks.getCalculationBundle.mockResolvedValueOnce({
      data: null,
      error: { code: 'calculation_bundle_not_available', message: 'legacy' },
    });
    const view1 = render(
      <AppIntlProvider>
        <CalculationBundlePanel packageId='pkg-1' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText(/Legacy LCIA-only result set/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Retry/i })).not.toBeInTheDocument();

    mocks.getCalculationBundle.mockResolvedValueOnce({
      data: null,
      error: null,
    });
    view1.rerender(
      <AppIntlProvider>
        <CalculationBundlePanel packageId='pkg-2' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Calculation Bundle is unavailable.')).toBeInTheDocument();

    mocks.getCalculationBundle.mockRejectedValueOnce('raw-bundle-err');
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('raw-bundle-err')).toBeInTheDocument();

    mocks.getCalculationBundle.mockRejectedValueOnce(new Error('bundle-err'));
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('bundle-err')).toBeInTheDocument();

    // Retry loads full bundle
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('Climate')).toBeInTheDocument();
    expect(screen.getByText('m-2')).toBeInTheDocument();

    // Metadata unavailable retry button appears because flow-1..26 aren't in metadata map
    await user.click(await screen.findByRole('button', { name: /^Retry$/i }));

    // Export LCIA CSV and JSON
    await user.click(screen.getByLabelText('Export LCIA'));
    await user.click(await screen.findByRole('menuitem', { name: 'Export CSV' }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Export LCIA'));
    await user.click(await screen.findByRole('menuitem', { name: 'Export JSON' }));

    // Switch to LCI tab -> filter by UUID, direction, paginate, export CSV & JSON
    await user.click(screen.getByRole('tab', { name: 'LCI' }));
    expect(await screen.findByText('Coal')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Next page'));
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Previous page'));

    await user.click(screen.getByLabelText('Export LCI'));
    await user.click(await screen.findByRole('menuitem', { name: 'Export CSV' }));
    await user.click(screen.getByLabelText('Export LCI'));
    await user.click(await screen.findByRole('menuitem', { name: 'Export JSON' }));

    fireEvent.change(screen.getByLabelText('Flow UUID'), { target: { value: 'flow-0' } });
    await user.click(screen.getByLabelText('Direction'));
    await user.click(await screen.findByRole('option', { name: 'Input' }));
    expect(screen.getByText('Coal')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Flow UUID'), { target: { value: 'no-match' } });
    expect(screen.getByText('No records found')).toBeInTheDocument();

    // Switch process to #1 (no LCI/LCIA artifact covers processIndex 1 -> warning alert!)
    await user.click(screen.getByLabelText('Process'));
    await user.click(await screen.findByRole('option', { name: /#1/ }));
    expect(
      await screen.findByText(/Calculation Bundle result chunks are incomplete/i),
    ).toBeInTheDocument();

    // Switch to Downloads tab -> download bundle manifest & product files (success + error + non-Error)
    await user.click(screen.getByRole('tab', { name: 'Downloads' }));
    const downloadBtns = await screen.findAllByRole('button', { name: /^Download$/i });
    await user.click(downloadBtns[0]);
    await waitFor(() => expect(mocks.fetchFreshCalculationBundleDownloadBlob).toHaveBeenCalled());
    // Download calculation-bundle.json (index 2)
    await user.click(downloadBtns[2]);
    await waitFor(() =>
      expect(mocks.fetchFreshCalculationBundleDownloadBlob).toHaveBeenCalledTimes(2),
    );

    mocks.fetchFreshCalculationBundleDownloadBlob.mockRejectedValueOnce(new Error('expired link'));
    await user.click(downloadBtns[downloadBtns.length - 1]);
    expect(await screen.findByText('expired link')).toBeInTheDocument();

    mocks.fetchFreshCalculationBundleDownloadBlob.mockRejectedValueOnce('raw-dl-err');
    await user.click(downloadBtns[downloadBtns.length - 1]);
    expect(await screen.findByText('raw-dl-err')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Refresh secure links/i }));

    // Technical evidence toggle
    await user.click(await screen.findByRole('button', { name: /Technical evidence/i }));
    expect(screen.getByText('sha-sel')).toBeInTheDocument();
    view1.unmount();

    // 2. Results view with matching initialProcessId/Version, plus missing processId, plus onOpenExports on record error
    const onOpenExports = vi.fn();
    const viewMatched = render(
      <AppIntlProvider>
        <CalculationBundlePanel
          packageId='pkg-1'
          view='results'
          initialProcessId='p-1'
          initialProcessVersion='01.00.000'
          onOpenExports={onOpenExports}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Climate')).toBeInTheDocument();
    viewMatched.unmount();

    const viewResults = render(
      <AppIntlProvider>
        <CalculationBundlePanel
          packageId='pkg-1'
          view='results'
          initialProcessId='missing-proc'
          initialProcessVersion='01.00.000'
          onOpenExports={onOpenExports}
        />
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText('This process version is not included in this calculation.'),
    ).toBeInTheDocument();
    viewResults.unmount();

    // 3. Full view with incomplete coverage, missing downloads, empty processes, and non-Error record rejection + onOpenExports
    mocks.getCalculationBundle.mockResolvedValueOnce({
      data: {
        calculationBundle: {
          ...sampleBundle.calculationBundle,
          downloads: undefined,
        },
      },
      error: null,
    });
    mocks.fetchCalculationBundleArtifactText.mockResolvedValueOnce(
      JSON.stringify({ complete: false }),
    );
    mocks.fetchCalculationBundleRecords.mockImplementation((artifact: any) => {
      if (artifact.kind === 'process_axis') return Promise.resolve([]);
      return Promise.reject('raw-chunk-err');
    });
    const viewIncomplete = render(
      <AppIntlProvider>
        <CalculationBundlePanel packageId='pkg-1' onOpenExports={onOpenExports} />
      </AppIntlProvider>,
    );
    await user.click(await screen.findByRole('button', { name: /Technical evidence/i }));
    expect(await screen.findByText('Incomplete / blocked')).toBeInTheDocument();
    viewIncomplete.unmount();

    mocks.fetchCalculationBundleRecords.mockImplementation((artifact: any) => {
      if (artifact.kind === 'process_axis') return Promise.resolve(sampleProcesses);
      return Promise.reject('raw-chunk-err');
    });
    const viewErr = render(
      <AppIntlProvider>
        <CalculationBundlePanel packageId='pkg-1' onOpenExports={onOpenExports} />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('raw-chunk-err')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Exports' }));
    expect(onOpenExports).toHaveBeenCalled();
    viewErr.unmount();

    const viewExports = render(
      <AppIntlProvider>
        <CalculationBundlePanel packageId='pkg-1' view='exports' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Exports')).toBeInTheDocument();
    viewExports.unmount();
  });
});
