import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '../../components/shared/deferred';

const mocks = vi.hoisted(() => ({
  queryFinalResult: vi.fn(),
  sourceFinalResults: vi.fn(),
  exportFinalResultJson: vi.fn(),
  currentFinalPublication: vi.fn(),
  finalPublicationHistory: vi.fn(),
  finalResultDownload: vi.fn(),
  getCurrentLcaRelease: vi.fn(),
  getLcaRelease: vi.fn(),
  getCurrentLcaReleaseForProcess: vi.fn(),
  createLcaReleaseArtifactDownload: vi.fn(),
  getSystemUserRoleApi: vi.fn(),
  submitTidasPackageExportTask: vi.fn(),
  submitTidasPackageImportTask: vi.fn(),
  getTidasPackageTaskGeneration: vi.fn(() => 1),
  getTidasPackageTaskOwnerId: vi.fn(() => 'owner-1'),
  getTidasPackageJobApi: vi.fn(),
  fetchPackageReport: vi.fn(),
  buildDownloadableImportReport: vi.fn((r: unknown) => r),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
}));

vi.mock('@/services/lcaReleases/finalResults', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/lcaReleases/finalResults')>();
  return {
    ...actual,
    queryFinalResult: (...args: unknown[]) => mocks.queryFinalResult(...args),
    sourceFinalResults: (...args: unknown[]) => mocks.sourceFinalResults(...args),
    currentFinalPublication: (...args: unknown[]) => mocks.currentFinalPublication(...args),
    finalPublicationHistory: (...args: unknown[]) => mocks.finalPublicationHistory(...args),
    finalResultDownload: (...args: unknown[]) => mocks.finalResultDownload(...args),
  };
});

vi.mock('@/services/lcaReleases/exportFinalResult', () => ({
  exportFinalResultJson: (...args: unknown[]) => mocks.exportFinalResultJson(...args),
}));

vi.mock('@/services/lcaReleases', () => ({
  getCurrentLcaRelease: (...args: unknown[]) => mocks.getCurrentLcaRelease(...args),
  getLcaRelease: (...args: unknown[]) => mocks.getLcaRelease(...args),
  getCurrentLcaReleaseForProcess: (...args: unknown[]) =>
    mocks.getCurrentLcaReleaseForProcess(...args),
  createLcaReleaseArtifactDownload: (...args: unknown[]) =>
    mocks.createLcaReleaseArtifactDownload(...args),
}));

vi.mock('@/services/roles/api', () => ({
  getSystemUserRoleApi: (...args: unknown[]) => mocks.getSystemUserRoleApi(...args),
}));

vi.mock('@/services/tidasPackage/taskCenter', () => ({
  submitTidasPackageExportTask: (...args: unknown[]) => mocks.submitTidasPackageExportTask(...args),
  submitTidasPackageImportTask: (...args: unknown[]) => mocks.submitTidasPackageImportTask(...args),
  getTidasPackageTaskGeneration: () => mocks.getTidasPackageTaskGeneration(),
  getTidasPackageTaskOwnerId: () => mocks.getTidasPackageTaskOwnerId(),
}));

vi.mock('@/services/general/api', () => ({
  getTidasPackageJobApi: (...args: unknown[]) => mocks.getTidasPackageJobApi(...args),
  fetchPackageReport: (...args: unknown[]) => mocks.fetchPackageReport(...args),
}));

vi.mock('@/components/ImportTidasPackage/reportContent', () => ({
  buildDownloadableImportReport: (report: any) => mocks.buildDownloadableImportReport(report),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
    warning: (...args: unknown[]) => mocks.toastWarning(...args),
  },
}));

import { APP_LOCALE_MESSAGES, AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { LOCALE_REGISTRY } from '@/services/general/localeRegistry';
import {
  DataTransferPage,
  TidasImportPanel,
  TidasImportReportButton,
} from '@/features/display/DataTransferPage';
import {
  datasetForRole,
  FinalSourceResults,
  LcaReleaseReadPanel,
  PublishedResultsPage,
  releaseArtifactFilename,
  releaseProfileLabel,
} from '@/features/display/PublishedResultsPage';

const sampleOverview = {
  publicationId: 'pub-1',
  releaseVersion: '2026.05',
  runtimeRevision: 'rev-1',
  data: {
    lciaAvailable: true,
    result: {
      relationKind: 'derived',
      quantitativeReference: {
        value: 1,
        flowName: 'Electricity',
        flowVersion: '01.00.000',
        unit: {
          name: 'kWh',
          flowPropertyId: 'fp-1',
          flowPropertyVersion: '01.00.000',
          unitGroupId: 'ug-1',
          unitGroupVersion: '01.00.000',
          internalId: '0',
        },
      },
    },
  },
};

const sampleLcia = {
  publicationId: 'pub-1',
  releaseVersion: '2026.05',
  runtimeRevision: 'rev-1',
  data: {
    impacts: [
      {
        method: { id: 'm-1', version: '01.00.000', name: 'Climate change', unit: 'kg CO2 eq' },
        amount: 0.72,
      },
    ],
  },
};

const sampleLciPage1 = {
  publicationId: 'pub-1',
  releaseVersion: '2026.05',
  runtimeRevision: 'rev-1',
  data: {
    items: [
      {
        name: 'Carbon dioxide',
        amount: 0.5,
        key: {
          flowVersion: '01.00.000',
          direction: 'Output',
          location: 'CN',
          functionType: 'Elementary',
          unit: {
            name: 'kg',
            flowPropertyId: 'fp-2',
            flowPropertyVersion: '01.00.000',
            unitGroupId: 'ug-2',
            unitGroupVersion: '01.00.000',
            internalId: '0',
          },
        },
      },
      {
        name: 'Coal input',
        amount: 0.2,
        key: {
          flowVersion: '01.00.000',
          direction: 'Input',
          unit: {
            name: 'kg',
            flowPropertyId: 'fp-2',
            flowPropertyVersion: '01.00.000',
            unitGroupId: 'ug-2',
            unitGroupVersion: '01.00.000',
            internalId: '0',
          },
        },
      },
    ],
    nextCursor: 'cursor-2',
  },
};

const sampleLciPage2 = {
  publicationId: 'pub-1',
  releaseVersion: '2026.05',
  runtimeRevision: 'rev-1',
  data: {
    items: [],
    nextCursor: null,
  },
};

const sampleReleaseProjection = {
  releaseRunId: 'run-1',
  releaseVersion: '2026.05',
  status: 'published',
  readbackVerifiedAt: '2026-05-01T00:00:00Z',
  releaseManifestHash: 'sha-manifest',
  artifactSetHash: 'sha-artifacts',
  blockers: ['check-x'],
  datasetCounts: { unit_process: 10 },
  datasets: [
    { role: 'unit_process', uuid: 'u-1', version: '01.00.000' },
    { role: 'lifecycle_model', uuid: 'm-1', version: '01.00.000' },
  ],
  validation: { schema: 'passed', completeness: 'warning', extra: undefined },
  artifacts: [
    {
      artifactId: 'art-1',
      profileId: 'unit-process-full-closure.v1',
      format: 'tidas',
      byteSize: 2 * 1024 * 1024,
      sha256: 'abc123',
    },
    {
      artifactId: 'art-2',
      profileId: 'standalone-lifecyclemodel-result-full-closure.v1',
      format: 'ilcd',
      byteSize: 1024 * 1024,
      sha256: 'def456',
    },
  ],
};

const sampleFinalPublication = {
  publicationId: '22222222-2222-4222-8222-222222222222',
  releaseVersion: '2026.12.1',
  format: 'final-result-pair.v2',
};
const sampleFinalPage = {
  publication: sampleFinalPublication,
  results: [
    { uuid: '11111111-1111-4111-8111-111111111111', version: '01.00.000' },
    { uuid: '11111111-1111-4111-8111-111111111111', version: '02.00.000' },
  ],
  nextResultKey: null,
};

describe('Phase 6B PublishedResultsPage, FinalSourceResults, LcaReleaseReadPanel & DataTransferPage', () => {
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTidasPackageTaskGeneration.mockReturnValue(1);
    mocks.getTidasPackageTaskOwnerId.mockReturnValue('owner-1');
    mocks.queryFinalResult.mockImplementation((_id, q) => {
      if (q.kind === 'overview')
        return Promise.resolve({ status: 'ready', result: sampleOverview });
      if (q.kind === 'lcia') return Promise.resolve({ status: 'ready', result: sampleLcia });
      return Promise.resolve({
        status: 'ready',
        result: q.cursor ? sampleLciPage2 : sampleLciPage1,
      });
    });
    mocks.sourceFinalResults.mockResolvedValue({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-1', format: 'final-v2' },
        results: [
          { uuid: 'r-1', version: '01.00.000' },
          { uuid: 'r-2', version: '01.00.000' },
        ],
        nextResultKey: 'after-2',
      },
    });
    mocks.exportFinalResultJson.mockImplementation(async (_ov, _sig, _src, onProgress) => {
      onProgress?.(1, 2);
    });
    mocks.getCurrentLcaRelease.mockResolvedValue({ data: sampleReleaseProjection, error: null });
    mocks.getLcaRelease.mockResolvedValue({ data: sampleReleaseProjection, error: null });
    mocks.getCurrentLcaReleaseForProcess.mockResolvedValue({
      data: sampleReleaseProjection,
      error: null,
    });
    mocks.createLcaReleaseArtifactDownload.mockResolvedValue({
      data: { signedDownloadUrl: 'https://example.com/a.zip' },
      error: null,
    });
    mocks.getSystemUserRoleApi.mockResolvedValue({ user_id: 'u-1', role: 'admin' });
    mocks.currentFinalPublication.mockResolvedValue({
      status: 'ready',
      publication: {
        publicationId: 'pub-1',
        releaseVersion: '2026.05',
        format: 'final-result-pair.v2',
      },
    });
    mocks.finalPublicationHistory.mockResolvedValue({
      status: 'ready',
      page: {
        publications: [
          {
            publicationId: 'pub-0',
            releaseVersion: '2026.04',
            publishedAt: '2026-04-01T00:00:00Z',
            formats: ['tidas'],
          },
          {
            publicationId: 'pub-empty',
            releaseVersion: '2026.03',
            publishedAt: '2026-03-01T00:00:00Z',
            formats: [],
          },
        ],
        nextCursor: { publishedAt: '2026-03-01T00:00:00Z', publicationId: 'pub-empty' },
      },
    });
    mocks.finalResultDownload.mockResolvedValue({
      status: 'ready',
      download: { url: 'https://example.com/archive.7z', file: { name: 'archive.7z' } },
    });
    mocks.getTidasPackageJobApi.mockResolvedValue({
      data: {
        ok: true,
        artifacts_by_kind: {
          import_report: { signed_download_url: 'https://example.com/report.json' },
        },
      },
      error: null,
    });
    mocks.fetchPackageReport.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('covers helper utilities and PublishedResultsPage (invalid link, LCIA, LCI search/paging, popover, export, errors, preparing)', async () => {
    expect(releaseProfileLabel('unit-process-full-closure.v1')).toBe('Unit Process');
    expect(releaseProfileLabel('standalone-lifecyclemodel-result-full-closure.v1')).toBe(
      'LifecycleModel + Result',
    );
    expect(releaseProfileLabel('custom')).toBe('custom');
    expect(
      releaseArtifactFilename('2026.05', {
        profileId: 'unit-process-full-closure.v1',
        format: 'tidas',
      }),
    ).toContain('unit-process.tidas.zip');
    expect(releaseArtifactFilename('2026.05', { profileId: 'other', format: 'ilcd' })).toContain(
      'model-result.ilcd.zip',
    );
    expect(datasetForRole(undefined, 'unit_process')).toBeUndefined();

    const user = userEvent.setup();

    // Invalid link
    const invalidView = render(
      <AppIntlProvider>
        <MemoryRouter initialEntries={['/published-results']}>
          <Routes>
            <Route path='/published-results' element={<PublishedResultsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(screen.getByText('This result link is incomplete or invalid.')).toBeInTheDocument();
    invalidView.unmount();

    // Valid link
    const validView = render(
      <AppIntlProvider>
        <MemoryRouter
          initialEntries={[
            '/published-results?resultId=11111111-1111-4111-8111-111111111111&resultVersion=01.00.000&publicationId=22222222-2222-4222-8222-222222222222',
          ]}
        >
          <Routes>
            <Route path='/published-results' element={<PublishedResultsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );

    expect(await screen.findByText('Climate change')).toBeInTheDocument();

    // Open Result information popover
    await user.click(screen.getByLabelText('Result information'));
    expect(await screen.findByText('Derived result')).toBeInTheDocument();

    // Export JSON success then error
    await user.click(screen.getByLabelText('Export current calculation result as JSON'));
    await waitFor(() => expect(mocks.exportFinalResultJson).toHaveBeenCalledTimes(1));

    mocks.exportFinalResultJson.mockRejectedValueOnce(new Error('export fail'));
    await user.click(screen.getByLabelText('Export current calculation result as JSON'));
    expect(
      await screen.findByText('The complete result could not be exported. Please retry.'),
    ).toBeInTheDocument();

    // Switch to LCI tab -> search (Enter + button) -> paginate next & prev & revisit cached cursor
    await user.click(screen.getByRole('tab', { name: /LCI results/i }));
    expect(await screen.findByText('Carbon dioxide')).toBeInTheDocument();
    expect(screen.getByText('Coal input')).toBeInTheDocument();

    const searchBox = screen.getByLabelText('Search inventory');
    fireEvent.change(searchBox, { target: { value: 'CO2' } });
    fireEvent.keyDown(searchBox, { key: 'Enter' });
    await user.click(screen.getByRole('button', { name: 'Search inventory' }));

    // Next page -> Previous page -> Next page (uses cached cursor)
    await user.click(screen.getByLabelText('Next page'));
    await waitFor(() => expect(screen.getByText('2')).toBeInTheDocument());
    await user.click(screen.getByLabelText('Previous page'));
    await waitFor(() => expect(screen.getByText('1')).toBeInTheDocument());
    await user.click(screen.getByLabelText('Next page'));
    await waitFor(() => expect(screen.getByText('2')).toBeInTheDocument());

    // Restart button
    await user.click(screen.getByLabelText('Refresh results'));
    expect(await screen.findByText('Climate change')).toBeInTheDocument();
    validView.unmount();

    // Direct relation + lciaAvailable: false + status branches (preparing + timer retry, changed, unavailable, error)
    const realSetTimeout = globalThis.setTimeout;
    let capturedPoll: (() => void) | undefined;
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      fn: any,
      ms?: number,
      ...args: any[]
    ) => {
      if (ms === 2000) {
        capturedPoll = fn;
        return 999 as any;
      }
      return realSetTimeout(fn, ms, ...args);
    }) as any);
    mocks.queryFinalResult.mockResolvedValueOnce({
      status: 'preparing',
      pins: { publicationId: 'pub-1' },
    });
    const prepView = render(
      <AppIntlProvider>
        <MemoryRouter
          initialEntries={[
            '/published-results?resultId=11111111-1111-4111-8111-111111111111&resultVersion=01.00.000&publicationId=22222222-2222-4222-8222-222222222222',
          ]}
        >
          <Routes>
            <Route path='/published-results' element={<PublishedResultsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText('Preparing published results. Please retry shortly.'),
    ).toBeInTheDocument();
    // Execute scheduled poll callback once
    mocks.queryFinalResult.mockResolvedValueOnce({ status: 'changed' });
    capturedPoll?.();
    setTimeoutSpy.mockRestore();
    expect(
      await screen.findByText(
        'The publication or result reader changed. Reload the result selection.',
      ),
    ).toBeInTheDocument();
    mocks.queryFinalResult.mockRejectedValueOnce(new Error('boom'));
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText('Published results could not be loaded. Please retry.'),
    ).toBeInTheDocument();

    // No LCIA fallback + direct relation
    mocks.queryFinalResult
      .mockResolvedValueOnce({
        status: 'ready',
        result: {
          ...sampleOverview,
          data: {
            lciaAvailable: false,
            result: { relationKind: 'direct' },
          },
        },
      })
      .mockResolvedValueOnce({ status: 'ready', result: sampleLciPage1 });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('This result has no LCIA data.')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Result information'));
    expect(await screen.findByText('Direct result')).toBeInTheDocument();
    prepView.unmount();
  });

  it('covers FinalSourceResults multi-result selection, pagination, legacy, unavailable, and errors', async () => {
    const user = userEvent.setup();

    const view1 = render(
      <AppIntlProvider>
        <FinalSourceResults id='src-1' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Climate change')).toBeInTheDocument();

    // Load more results appends to page
    mocks.sourceFinalResults.mockResolvedValueOnce({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-1', format: 'final-v2' },
        results: [{ uuid: 'r-3', version: '01.00.000' }],
        nextResultKey: null,
      },
    });
    await user.click(screen.getByRole('button', { name: /Load more results/i }));
    await waitFor(() => expect(mocks.sourceFinalResults).toHaveBeenCalledTimes(2));
    view1.unmount();

    // Single result without nextResultKey hides selector bar
    mocks.sourceFinalResults.mockResolvedValueOnce({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-1', format: 'final-v2' },
        results: [{ uuid: 'r-only', version: '01.00.000' }],
        nextResultKey: null,
      },
    });
    const viewSingle = render(
      <AppIntlProvider>
        <FinalSourceResults id='src-1' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Climate change')).toBeInTheDocument();
    viewSingle.unmount();

    // Legacy publication with and without legacy renderer
    mocks.sourceFinalResults.mockResolvedValueOnce({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-legacy', format: 'legacy-four-zip.v1' },
        results: [],
      },
    });
    const viewLegacy = render(
      <AppIntlProvider>
        <FinalSourceResults
          id='src-1'
          version='01.00.000'
          legacy={(pubId) => <div>Legacy:{pubId}</div>}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Legacy:pub-legacy')).toBeInTheDocument();
    viewLegacy.unmount();

    mocks.sourceFinalResults.mockResolvedValueOnce({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-legacy', format: 'legacy-four-zip.v1' },
        results: [],
      },
    });
    const viewLegacyNoProp = render(
      <AppIntlProvider>
        <FinalSourceResults id='src-1' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText('No published results are available for this exact version.'),
    ).toBeInTheDocument();
    viewLegacyNoProp.unmount();

    // Empty results -> unavailable (empty state without Retry), status !== ready -> error with Retry
    mocks.sourceFinalResults.mockResolvedValueOnce({
      status: 'ready',
      page: { publication: { publicationId: 'pub-1', format: 'final-v2' }, results: [] },
    });
    const viewEmpty = render(
      <AppIntlProvider>
        <FinalSourceResults id='src-1' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText('No published results are available for this exact version.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

    mocks.sourceFinalResults.mockResolvedValueOnce({ status: 'unavailable' });
    viewEmpty.rerender(
      <AppIntlProvider>
        <FinalSourceResults id='src-2' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText('No published results are available for this exact version.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

    mocks.sourceFinalResults.mockRejectedValueOnce(new Error('net'));
    viewEmpty.rerender(
      <AppIntlProvider>
        <FinalSourceResults id='src-3' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText('Published results could not be loaded. Please retry.'),
    ).toBeInTheDocument();
    mocks.sourceFinalResults.mockResolvedValueOnce({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-1', format: 'final-v2' },
        results: [{ uuid: 'r-retry', version: '01.00.000' }],
      },
    });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Climate change')).toBeInTheDocument();
    viewEmpty.unmount();
  });

  it('covers LcaReleaseReadPanel global, process, releaseRunId, compact, error/empty, and artifact downloads', async () => {
    const user = userEvent.setup();
    mocks.currentFinalPublication.mockResolvedValue({ status: 'ready', publication: null });
    mocks.sourceFinalResults.mockResolvedValue({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-legacy', format: 'legacy-four-zip.v1' },
        results: [],
      },
    });

    // Global release
    const globalView = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Model / Result Release')).toBeInTheDocument();
    expect(screen.getByText('unit_process: 10')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText(/Blockers: check-x/)).toBeInTheDocument();

    // Download artifact success & error (with and without message)
    await user.click(screen.getAllByRole('button', { name: /Download ZIP/i })[0]);
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());

    mocks.createLcaReleaseArtifactDownload.mockResolvedValueOnce({
      data: null,
      error: { message: 'Link expired' },
    });
    await user.click(screen.getAllByRole('button', { name: /Download ZIP/i })[0]);
    expect(await screen.findByText('Link expired')).toBeInTheDocument();

    mocks.createLcaReleaseArtifactDownload.mockResolvedValueOnce({ data: {}, error: null });
    await user.click(screen.getAllByRole('button', { name: /Download ZIP/i })[1]);
    expect(
      await screen.findByText('The secure download link could not be refreshed. Please retry.'),
    ).toBeInTheDocument();

    // Refresh
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    globalView.unmount();

    // Non-compact with null releaseManifestHash & undefined datasetCounts
    mocks.getCurrentLcaRelease.mockResolvedValueOnce({
      data: {
        ...sampleReleaseProjection,
        releaseManifestHash: null,
        datasetCounts: undefined,
      },
      error: null,
    });
    const nullMetaView = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Model / Result Release')).toBeInTheDocument();
    nullMetaView.unmount();

    // Process release (compact + pending readback + null manifestHash)
    mocks.getCurrentLcaReleaseForProcess.mockResolvedValueOnce({
      data: {
        ...sampleReleaseProjection,
        readbackVerifiedAt: null,
        releaseManifestHash: null,
        blockers: [],
      },
      error: null,
    });
    const procView = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel processId='p-1' processVersion='01.00.000' compact />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Process release')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    procView.unmount();

    // releaseRunId -> publication_not_found empty state (without Retry) -> generic error with Retry
    mocks.getLcaRelease.mockResolvedValueOnce({
      data: null,
      error: { code: 'publication_not_found', message: 'not found' },
    });
    const runView = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='run-x' />
      </AppIntlProvider>,
    );
    expect(
      await screen.findByText(/No canonical Model \/ Result Release is available/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Retry/i })).not.toBeInTheDocument();

    mocks.getLcaRelease.mockResolvedValueOnce({ data: null, error: null });
    runView.rerender(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='run-y' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Release metadata is unavailable.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('Model / Result Release')).toBeInTheDocument();
    runView.unmount();
  });

  it.each([false, true])(
    'renders the current final release (compact=%s) and refreshes it',
    async (compact) => {
      const user = userEvent.setup();
      mocks.currentFinalPublication.mockResolvedValue({
        status: 'ready',
        publication: sampleFinalPublication,
      });
      render(
        <AppIntlProvider>
          <LcaReleaseReadPanel compact={compact} />
        </AppIntlProvider>,
      );

      expect(await screen.findByText(sampleFinalPublication.releaseVersion)).toHaveClass(
        'tabular-nums',
        'wrap-anywhere',
      );
      expect(screen.getByText('Current')).toBeInTheDocument();
      expect(screen.getByText('Release format')).toBeInTheDocument();
      expect(screen.getByText('final-result-pair.v2')).toHaveClass('wrap-anywhere');
      expect(screen.queryByText('Publication ID') !== null).toBe(!compact);
      expect(document.querySelector('dd.tabular-nums.break-all')?.textContent ?? null).toBe(
        compact ? null : sampleFinalPublication.publicationId,
      );
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
      expect(mocks.getCurrentLcaRelease).not.toHaveBeenCalled();
      expect(mocks.sourceFinalResults).not.toHaveBeenCalled();

      const request = deferred<unknown>();
      mocks.currentFinalPublication.mockReturnValueOnce(request.promise);
      const signal = mocks.currentFinalPublication.mock.calls[0][0] as AbortSignal;
      await user.click(screen.getByRole('button', { name: 'Refresh' }));
      expect(signal.aborted).toBe(true);
      const card = screen.getByText('Model / Result Release').closest('[data-slot="card"]');
      expect(card).toHaveAttribute('aria-busy', 'true');
      expect(card).toHaveClass('opacity-60');
      expect(screen.getByText(sampleFinalPublication.releaseVersion)).toBeInTheDocument();
      await act(async () =>
        request.resolve({
          status: 'ready',
          publication: { ...sampleFinalPublication, releaseVersion: '2026.12.2' },
        }),
      );
      expect(screen.getByText('2026.12.2')).toBeInTheDocument();
      expect(card).not.toHaveAttribute('aria-busy');
      expect(card).not.toHaveClass('opacity-60');
    },
  );

  it('downloads both final archives and recovers from non-ready replies and rejected downloads', async () => {
    const user = userEvent.setup();
    mocks.currentFinalPublication.mockResolvedValue({
      status: 'ready',
      publication: sampleFinalPublication,
    });
    render(
      <AppIntlProvider>
        <LcaReleaseReadPanel />
      </AppIntlProvider>,
    );
    await screen.findByText(sampleFinalPublication.releaseVersion);

    for (const format of ['tidas', 'ilcd']) {
      const url = `https://example.com/result.${format}.7z`;
      const filename = `result.${format}.7z`;
      mocks.finalResultDownload.mockResolvedValueOnce({
        status: 'ready',
        download: { url, file: { name: filename } },
      });
      await user.click(screen.getByRole('button', { name: `${format.toUpperCase()} 7z` }));
      expect(mocks.finalResultDownload).toHaveBeenLastCalledWith(
        sampleFinalPublication.publicationId,
        format,
        expect.any(AbortSignal),
      );
      const link = clickSpy.mock.contexts.at(-1) as HTMLAnchorElement;
      expect(link.href).toBe(url);
      expect(link.download).toBe(filename);
      expect(link.rel).toBe('noopener noreferrer');
      expect(link.isConnected).toBe(false);
    }

    for (const failure of ['error', 'unavailable', 'changed', 'reject']) {
      if (failure === 'reject')
        mocks.finalResultDownload.mockRejectedValueOnce(new Error('backend English'));
      else mocks.finalResultDownload.mockResolvedValueOnce({ status: failure });
      clickSpy.mockClear();
      await user.click(screen.getByRole('button', { name: 'TIDAS 7z' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The secure download link could not be refreshed. Please retry.',
      );
      expect(screen.queryByText('backend English')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'TIDAS 7z' })).toBeEnabled();
      expect(clickSpy).not.toHaveBeenCalled();
    }
    await user.click(screen.getByRole('button', { name: 'TIDAS 7z' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it('renders exact final result links for a Process without reading legacy endpoints', async () => {
    mocks.sourceFinalResults.mockResolvedValue({ status: 'ready', page: sampleFinalPage });
    render(
      <AppIntlProvider>
        <LcaReleaseReadPanel processId='p-1' processVersion='01.00.000' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Published results')).toBeInTheDocument();
    expect(screen.getByText('Process release')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    for (const result of sampleFinalPage.results) {
      const link = screen.getByRole('link', { name: `${result.uuid} · ${result.version}` });
      expect(link).toHaveAttribute(
        'href',
        `#/published-results?resultId=${result.uuid}&resultVersion=${result.version}&publicationId=${sampleFinalPublication.publicationId}`,
      );
      expect(link).toHaveClass('tabular-nums');
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      expect(link.closest('button')).toBeNull();
    }
    expect(mocks.sourceFinalResults).toHaveBeenCalledWith(
      { id: 'p-1', version: '01.00.000' },
      expect.any(AbortSignal),
    );
    expect(mocks.getCurrentLcaReleaseForProcess).not.toHaveBeenCalled();
    expect(mocks.currentFinalPublication).not.toHaveBeenCalled();
  });

  it.each([sampleFinalPublication, null])(
    'shows an empty Process release for no results (publication=%s)',
    async (publication) => {
      mocks.sourceFinalResults.mockResolvedValueOnce({
        status: 'ready',
        page: { publication, results: [] },
      });
      render(
        <AppIntlProvider>
          <LcaReleaseReadPanel processId='p-1' processVersion='01.00.000' />
        </AppIntlProvider>,
      );
      expect(
        await screen.findByText(/No canonical Model \/ Result Release is available/),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
      expect(mocks.getCurrentLcaReleaseForProcess).not.toHaveBeenCalled();
    },
  );

  it.each(['global', 'process'])(
    'falls back to the legacy %s endpoint only when V2 is unavailable',
    async (mode) => {
      const query = mode === 'global' ? mocks.currentFinalPublication : mocks.sourceFinalResults;
      query.mockResolvedValueOnce({ status: 'unavailable' });
      render(
        <AppIntlProvider>
          <LcaReleaseReadPanel
            {...(mode === 'process' ? { processId: 'p-1', processVersion: '01.00.000' } : {})}
          />
        </AppIntlProvider>,
      );
      expect(await screen.findByText('2026.05')).toBeInTheDocument();
      const legacyQuery =
        mode === 'process' ? mocks.getCurrentLcaReleaseForProcess : mocks.getCurrentLcaRelease;
      expect(legacyQuery).toHaveBeenCalledWith(...(mode === 'process' ? ['p-1', '01.00.000'] : []));
    },
  );

  it.each([
    ['global', 'error'],
    ['global', 'changed'],
    ['global', 'reject'],
    ['process', 'error'],
    ['process', 'changed'],
    ['process', 'reject'],
  ])('retries a %s final query after %s without using a legacy endpoint', async (mode, failure) => {
    const user = userEvent.setup();
    mocks.currentFinalPublication.mockResolvedValue({
      status: 'ready',
      publication: sampleFinalPublication,
    });
    mocks.sourceFinalResults.mockResolvedValue({ status: 'ready', page: sampleFinalPage });
    const query = mode === 'global' ? mocks.currentFinalPublication : mocks.sourceFinalResults;
    if (failure === 'reject') query.mockRejectedValueOnce(new Error('backend English'));
    else query.mockResolvedValueOnce({ status: failure });
    render(
      <AppIntlProvider>
        <LcaReleaseReadPanel
          {...(mode === 'process' ? { processId: 'p-1', processVersion: '01.00.000' } : {})}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Release metadata is unavailable.');
    expect(screen.queryByText('backend English')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(sampleFinalPublication.releaseVersion)).toBeInTheDocument();
    expect(mocks.getCurrentLcaRelease).not.toHaveBeenCalled();
    expect(mocks.getCurrentLcaReleaseForProcess).not.toHaveBeenCalled();
  });

  it.each(['run', 'global', 'process'])(
    'localizes the explicit V2 API error returned by the legacy %s endpoint',
    async (mode) => {
      mocks.currentFinalPublication.mockResolvedValue({ status: 'ready', publication: null });
      mocks.sourceFinalResults.mockResolvedValue({ status: 'unavailable' });
      const query =
        mode === 'run'
          ? mocks.getLcaRelease
          : mode === 'global'
            ? mocks.getCurrentLcaRelease
            : mocks.getCurrentLcaReleaseForProcess;
      query.mockResolvedValueOnce({
        data: null,
        error: {
          code: 'final_result_versioned_api_required',
          message: 'Use the explicit final Result release API',
        },
      });
      render(
        <AppIntlProvider>
          <LcaReleaseReadPanel
            {...(mode === 'run'
              ? { releaseRunId: 'run-v2' }
              : mode === 'process'
                ? { processId: 'p-1', processVersion: '01.00.000' }
                : {})}
          />
        </AppIntlProvider>,
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This publication uses the final Result format. Open the current release to view it.',
      );
      expect(
        screen.queryByText('Use the explicit final Result release API'),
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
      expect(mocks.getLcaRelease).toHaveBeenCalledTimes(mode === 'run' ? 1 : 0);
      expect(mocks.currentFinalPublication).toHaveBeenCalledTimes(mode === 'global' ? 1 : 0);
      expect(mocks.sourceFinalResults).toHaveBeenCalledTimes(mode === 'process' ? 1 : 0);
    },
  );

  it('recovers from legacy query and download rejections and preserves optional backend error messages', async () => {
    const user = userEvent.setup();
    mocks.getLcaRelease.mockRejectedValueOnce(new Error('backend English'));
    render(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='run-x' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Release metadata is unavailable.')).toBeInTheDocument();
    mocks.getLcaRelease.mockResolvedValueOnce({
      data: null,
      error: { code: 'release_unavailable', message: 'Please try later' },
    });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Please try later')).toBeInTheDocument();
    mocks.getLcaRelease.mockResolvedValueOnce({
      data: null,
      error: { code: 'release_unavailable' },
    });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Release metadata is unavailable.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText('Model / Result Release');
    mocks.createLcaReleaseArtifactDownload.mockRejectedValueOnce(new Error('backend English'));
    await user.click(screen.getAllByRole('button', { name: 'Download ZIP' })[0]);
    expect(
      await screen.findByText('The secure download link could not be refreshed. Please retry.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Download ZIP' })[0]).toBeEnabled();
  });

  it.each(['global', 'process', 'run'])(
    'ignores stale %s loads after a target switch and unmount',
    async (mode) => {
      const pending = deferred<unknown>();
      const query =
        mode === 'global'
          ? mocks.currentFinalPublication
          : mode === 'process'
            ? mocks.sourceFinalResults
            : mocks.getLcaRelease;
      query.mockReturnValueOnce(pending.promise);
      mocks.sourceFinalResults.mockResolvedValue({ status: 'ready', page: sampleFinalPage });
      const view = render(
        <AppIntlProvider>
          <LcaReleaseReadPanel
            {...(mode === 'run'
              ? { releaseRunId: 'old-run' }
              : mode === 'process'
                ? { processId: 'old-process', processVersion: '01.00.000' }
                : {})}
          />
        </AppIntlProvider>,
      );
      const oldSignal =
        mode === 'run'
          ? undefined
          : (query.mock.calls[0][mode === 'global' ? 0 : 1] as AbortSignal);
      view.rerender(
        <AppIntlProvider>
          <LcaReleaseReadPanel processId='new-process' processVersion='02.00.000' />
        </AppIntlProvider>,
      );
      expect(await screen.findByText(sampleFinalPublication.releaseVersion)).toBeInTheDocument();
      expect(oldSignal?.aborted ?? true).toBe(true);
      await act(async () =>
        pending.resolve(
          mode === 'run'
            ? { data: sampleReleaseProjection, error: null }
            : mode === 'global'
              ? { status: 'unavailable' }
              : { status: 'ready', page: { publication: null, results: [] } },
        ),
      );
      expect(screen.getByText(sampleFinalPublication.releaseVersion)).toBeInTheDocument();
      expect(mocks.getCurrentLcaRelease).not.toHaveBeenCalled();
      expect(mocks.getCurrentLcaReleaseForProcess).not.toHaveBeenCalled();

      const unmounted = deferred<unknown>();
      mocks.sourceFinalResults.mockReturnValueOnce(unmounted.promise);
      view.rerender(
        <AppIntlProvider>
          <LcaReleaseReadPanel processId='unmounted' processVersion='01.00.000' />
        </AppIntlProvider>,
      );
      const signal = mocks.sourceFinalResults.mock.calls.at(-1)![1] as AbortSignal;
      view.unmount();
      expect(signal.aborted).toBe(true);
      await act(async () => unmounted.reject(new Error('aborted request')));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('resets a prior issue on target switch and uses global mode for an incomplete Process identity', async () => {
    mocks.getLcaRelease.mockResolvedValueOnce({
      data: null,
      error: { code: 'failed', message: 'Old issue' },
    });
    const view = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='failed-run' />
      </AppIntlProvider>,
    );
    await screen.findByText('Old issue');
    const pending = deferred<unknown>();
    mocks.currentFinalPublication.mockReturnValueOnce(pending.promise);
    view.rerender(
      <AppIntlProvider>
        <LcaReleaseReadPanel processId='incomplete-process' />
      </AppIntlProvider>,
    );
    expect(screen.queryByText('Old issue')).not.toBeInTheDocument();
    expect(mocks.sourceFinalResults).not.toHaveBeenCalled();
    await act(async () =>
      pending.resolve({ status: 'ready', publication: sampleFinalPublication }),
    );
    expect(screen.getByText(sampleFinalPublication.releaseVersion)).toBeInTheDocument();
  });

  it('aborts replaced final downloads and ignores their completion without clearing a newer download', async () => {
    mocks.currentFinalPublication.mockResolvedValue({
      status: 'ready',
      publication: sampleFinalPublication,
    });
    const view = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel />
      </AppIntlProvider>,
    );
    await screen.findByText(sampleFinalPublication.releaseVersion);
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    mocks.finalResultDownload
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    fireEvent.click(screen.getByRole('button', { name: 'TIDAS 7z' }));
    expect(screen.getByRole('button', { name: 'TIDAS 7z' })).toBeDisabled();
    const firstSignal = mocks.finalResultDownload.mock.calls[0][2] as AbortSignal;
    fireEvent.click(screen.getByRole('button', { name: 'ILCD 7z' }));
    expect(firstSignal.aborted).toBe(true);
    await act(async () =>
      first.resolve({
        status: 'ready',
        download: { url: 'https://example.com/stale.7z', file: { name: 'stale.7z' } },
      }),
    );
    expect(clickSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'ILCD 7z' })).toBeDisabled();
    await act(async () =>
      second.resolve({
        status: 'ready',
        download: { url: 'https://example.com/current.7z', file: { name: 'result.ilcd.7z' } },
      }),
    );
    expect(clickSpy).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'ILCD 7z' })).toBeEnabled();

    for (const action of ['refresh', 'target', 'unmount']) {
      const pending = deferred<unknown>();
      mocks.finalResultDownload.mockReturnValueOnce(pending.promise);
      fireEvent.click(screen.getByRole('button', { name: 'TIDAS 7z' }));
      const signal = mocks.finalResultDownload.mock.calls.at(-1)![2] as AbortSignal;
      if (action === 'refresh') {
        fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
      } else if (action === 'target') {
        // Incomplete Process identity still resolves the global publication, but resets the target.
        view.rerender(
          <AppIntlProvider>
            <LcaReleaseReadPanel processVersion='02.00.000' />
          </AppIntlProvider>,
        );
        await screen.findByText(sampleFinalPublication.releaseVersion);
      } else view.unmount();
      await waitFor(() =>
        expect(
          Boolean(
            (screen.queryByRole('button', { name: 'TIDAS 7z' }) as HTMLButtonElement | null)
              ?.disabled,
          ),
        ).toBe(false),
      );
      expect(signal.aborted).toBe(true);
      await act(async () => pending.reject(new Error('aborted download')));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(clickSpy).toHaveBeenCalledOnce();
    }
  });

  it('ignores a legacy archive resolved after a release target switch', async () => {
    const view = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='old-run' />
      </AppIntlProvider>,
    );
    await screen.findByText('Model / Result Release');
    const pending = deferred<unknown>();
    mocks.createLcaReleaseArtifactDownload.mockReturnValueOnce(pending.promise);
    fireEvent.click(screen.getAllByRole('button', { name: 'Download ZIP' })[0]);
    view.rerender(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='new-run' />
      </AppIntlProvider>,
    );
    await screen.findByText('Model / Result Release');
    await act(async () =>
      pending.resolve({
        data: { signedDownloadUrl: 'https://example.com/stale.zip' },
        error: null,
      }),
    );
    expect(clickSpy).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button', { name: 'Download ZIP' })[0]).toBeEnabled();
  });

  it('reveals final cards after slow initial loads and refreshes without replaying fast-load animations', async () => {
    vi.useFakeTimers();
    const first = deferred<unknown>();
    mocks.currentFinalPublication.mockReturnValueOnce(first.promise);
    render(
      <AppIntlProvider>
        <LcaReleaseReadPanel />
      </AppIntlProvider>,
    );
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    await act(async () => first.resolve({ status: 'ready', publication: sampleFinalPublication }));
    expect(screen.getByText('Model / Result Release').closest('[data-slot="card"]')).toHaveClass(
      'surface-reveal',
    );
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    expect(
      screen.getByText('Model / Result Release').closest('[data-slot="card"]'),
    ).not.toHaveClass('surface-reveal');
    const refresh = deferred<unknown>();
    mocks.currentFinalPublication.mockReturnValueOnce(refresh.promise);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(
      screen.getByText('Model / Result Release').closest('[data-slot="card"]'),
    ).toHaveAttribute('aria-busy', 'true');
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByText(sampleFinalPublication.releaseVersion)).not.toBeInTheDocument();
    await act(async () =>
      refresh.resolve({ status: 'ready', publication: sampleFinalPublication }),
    );
    expect(screen.getByText('Model / Result Release').closest('[data-slot="card"]')).toHaveClass(
      'surface-reveal',
    );
  });

  it('covers DataTransferPage, TidasImportPanel, PublicationHistoryPanel, and TidasImportReportButton', async () => {
    const user = userEvent.setup();
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    render(
      <AppIntlProvider>
        <DataTransferPage />
      </AppIntlProvider>,
    );

    expect(await screen.findByText('2026.05')).toBeInTheDocument();
    expect(screen.getByText('Public datasets')).toBeInTheDocument();

    // Export current_user & open_data (success + thrown error)
    const exportBtns = screen.getAllByRole('button', { name: /Export TIDAS ZIP/i });
    await user.click(exportBtns[0]);
    expect(mocks.submitTidasPackageExportTask).toHaveBeenCalledWith({ scope: 'current_user' });
    await user.click(exportBtns[1]);
    expect(mocks.submitTidasPackageExportTask).toHaveBeenCalledWith({ scope: 'open_data' });

    mocks.submitTidasPackageExportTask.mockImplementationOnce(() => {
      throw new Error('fail');
    });
    await user.click(exportBtns[0]);
    expect(mocks.toastError).toHaveBeenCalledWith('Could not read or download. Please retry.');

    // Current release archive download (success + unavailable error)
    await user.click(screen.getByRole('button', { name: /TIDAS 7z/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());

    mocks.finalResultDownload.mockResolvedValueOnce({ status: 'unavailable' });
    await user.click(screen.getByRole('button', { name: /ILCD 7z/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Could not read or download. Please retry.'),
    );

    // Expand Previous releases -> Load more (deduplicating) -> error + retry -> empty
    await user.click(screen.getByRole('button', { name: /Previous releases/i }));
    expect(await screen.findByText('2026.04')).toBeInTheDocument();
    expect(screen.getByText('No download available')).toBeInTheDocument();

    const historyDownloadBtns = screen.getAllByRole('button', { name: /TIDAS 7z/i });
    await user.click(historyDownloadBtns[historyDownloadBtns.length - 1]);

    mocks.finalPublicationHistory.mockResolvedValueOnce({
      status: 'ready',
      page: {
        publications: [
          {
            publicationId: 'pub-0',
            releaseVersion: '2026.04',
            publishedAt: '2026-04-01T00:00:00Z',
            formats: ['tidas'],
          },
          {
            publicationId: 'pub-older',
            releaseVersion: '2026.02',
            publishedAt: '2026-02-01T00:00:00Z',
            formats: ['ilcd'],
          },
        ],
        nextCursor: null,
      },
    });
    await user.click(screen.getByRole('button', { name: /Load more/i }));
    expect(await screen.findByText('2026.02')).toBeInTheDocument();

    // Refresh release -> null release, then rejected release + rejected role
    mocks.currentFinalPublication.mockResolvedValueOnce({ status: 'ready', publication: null });
    mocks.finalPublicationHistory.mockResolvedValueOnce({ status: 'error' });
    await user.click(screen.getByLabelText('Refresh release'));
    expect(
      await screen.findByText('No published result library is available.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Could not load previous releases')).toBeInTheDocument();
    mocks.finalPublicationHistory.mockResolvedValueOnce({
      status: 'ready',
      page: { publications: [], nextCursor: null },
    });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No previous releases')).toBeInTheDocument();

    mocks.currentFinalPublication.mockResolvedValueOnce({ status: 'error' });
    mocks.getSystemUserRoleApi.mockResolvedValueOnce({ user_id: 'u-1', role: 'owner' });
    await user.click(screen.getByLabelText('Refresh release'));
    expect(
      await screen.findByText('Could not read or download. Please retry.'),
    ).toBeInTheDocument();

    mocks.currentFinalPublication.mockRejectedValueOnce(new Error('net'));
    mocks.getSystemUserRoleApi.mockRejectedValueOnce(new Error('role err'));
    await user.click(screen.getByLabelText('Refresh release'));
    expect(
      await screen.findByText('Could not read or download. Please retry.'),
    ).toBeInTheDocument();

    // Switch to Import tab
    await user.click(screen.getByRole('tab', { name: /^Import$/i }));
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    // Empty file change ignored
    fireEvent.change(fileInput, { target: { files: [] } });
    // Non-zip rejected
    fireEvent.change(fileInput, {
      target: { files: [new File(['x'], 'bad.txt', { type: 'text/plain' })] },
    });
    expect(mocks.toastError).toHaveBeenCalledWith('Only ZIP packages are supported');

    // Drag-and-drop zip, remove, re-select via button, fail import, stale generation, succeed import
    const dropZone = screen.getByText(/Click or drag a ZIP package/i).parentElement!;
    fireEvent.dragOver(dropZone);
    const zipFile = new File(['zip'], 'pkg.zip', { type: 'application/zip' });
    fireEvent.drop(dropZone, { dataTransfer: { files: [zipFile] } });
    expect(screen.getByText('pkg.zip')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Delete'));
    expect(screen.queryByText('pkg.zip')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Upload/i }));
    fireEvent.change(fileInput, { target: { files: [zipFile] } });

    mocks.submitTidasPackageImportTask.mockRejectedValueOnce(new Error('imp fail'));
    await user.click(screen.getByRole('button', { name: /^Import$/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to import TIDAS package'),
    );

    // Stale generation skips toast on resolve & reject
    mocks.submitTidasPackageImportTask.mockImplementationOnce(async () => {
      mocks.getTidasPackageTaskGeneration.mockReturnValueOnce(2);
    });
    await user.click(screen.getByRole('button', { name: /^Import$/i }));
    mocks.submitTidasPackageImportTask.mockImplementationOnce(async () => {
      mocks.getTidasPackageTaskGeneration.mockReturnValueOnce(3);
      throw new Error('stale');
    });
    await user.click(screen.getByRole('button', { name: /^Import$/i }));

    mocks.submitTidasPackageImportTask.mockResolvedValueOnce(undefined);
    await user.click(screen.getByRole('button', { name: /^Import$/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'Import submitted. View progress and results in Task Center.',
      ),
    );

    // TidasImportReportButton: success, missing artifact warning, unmount mid-flight
    const reportView = render(
      <AppIntlProvider>
        <TidasImportReportButton jobId='job/1' />
      </AppIntlProvider>,
    );
    await user.click(screen.getByLabelText('Download report'));
    await waitFor(() => expect(createUrlSpy).toHaveBeenCalled());
    expect(revokeUrlSpy).toHaveBeenCalled();

    mocks.getTidasPackageJobApi.mockResolvedValueOnce({ data: { ok: false }, error: null });
    await user.click(screen.getByLabelText('Download report'));
    await waitFor(() =>
      expect(mocks.toastWarning).toHaveBeenCalledWith(
        'Unable to load the latest result. This does not mean the import failed.',
      ),
    );
    reportView.unmount();

    // Direct TidasImportPanel smoke
    const panelView = render(
      <AppIntlProvider>
        <TidasImportPanel onImported={vi.fn()} />
      </AppIntlProvider>,
    );
    panelView.unmount();

    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
  });

  it('delays skeletons, preserves tabs and rows across refreshes, reveals settled rows, and resets on target switch', async () => {
    vi.useFakeTimers();

    // 1. FinalSourceResults slow initial load -> delayed StatusMessage skeleton -> LCIA skeleton -> reveal
    const sourceReq1 = deferred<unknown>();
    const lciaReq1 = deferred<unknown>();
    mocks.sourceFinalResults.mockReturnValueOnce(sourceReq1.promise);
    mocks.queryFinalResult.mockImplementation((_id, q) => {
      if (q.kind === 'overview')
        return Promise.resolve({ status: 'ready', result: sampleOverview });
      if (q.kind === 'lcia') return lciaReq1.promise;
      return Promise.resolve({ status: 'ready', result: sampleLciPage1 });
    });

    const sourceView = render(
      <AppIntlProvider>
        <FinalSourceResults id='src-1' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);

    await act(async () => {
      sourceReq1.resolve({
        status: 'ready',
        page: {
          publication: { publicationId: 'pub-1', format: 'final-v2' },
          results: [{ uuid: 'r-1', version: '01.00.000' }],
        },
      });
    });
    expect(screen.getByRole('tab', { name: /LCIA results/i })).toBeInTheDocument();
    expect(screen.getByText('Impact category')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);

    await act(async () => {
      lciaReq1.resolve({ status: 'ready', result: sampleLcia });
    });
    const lciaRow = screen.getByText('Climate change').closest('tr');
    expect(lciaRow).toHaveClass('surface-reveal');
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    expect(lciaRow).not.toHaveClass('surface-reveal');

    // 2. Refresh keeps static tabs + table header + previous row dimmed for <300ms
    const sourceRefresh = deferred<unknown>();
    const lciaRefresh = deferred<unknown>();
    mocks.sourceFinalResults.mockReturnValueOnce(sourceRefresh.promise);
    mocks.queryFinalResult.mockImplementation((_id, q) => {
      if (q.kind === 'overview')
        return Promise.resolve({ status: 'ready', result: sampleOverview });
      if (q.kind === 'lcia') return lciaRefresh.promise;
      return Promise.resolve({ status: 'ready', result: sampleLciPage1 });
    });
    fireEvent.click(screen.getByLabelText('Refresh results'));
    expect(screen.getByRole('tab', { name: /LCIA results/i })).toBeInTheDocument();
    expect(screen.getByText('Impact category')).toBeInTheDocument();
    expect(screen.getByText('Climate change').closest('tr')).toHaveClass('opacity-60');
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);

    await act(async () => {
      sourceRefresh.resolve({
        status: 'ready',
        page: {
          publication: { publicationId: 'pub-1', format: 'final-v2' },
          results: [{ uuid: 'r-1', version: '01.00.000' }],
        },
      });
    });
    await act(async () => {
      lciaRefresh.resolve({ status: 'ready', result: sampleLcia });
    });
    expect(screen.getByText('Climate change')).toBeInTheDocument();

    // 3. Switch to LCI tab (slow >=300ms -> 7-col skeleton -> reveal)
    const lciReq = deferred<unknown>();
    mocks.queryFinalResult.mockImplementation((_id, q) => {
      if (q.kind === 'lci') return lciReq.promise;
      return Promise.resolve({ status: 'ready', result: sampleOverview });
    });
    fireEvent.mouseDown(screen.getByRole('tab', { name: /LCI results/i }));
    fireEvent.click(screen.getByRole('tab', { name: /LCI results/i }));
    expect(screen.getByText('Flow')).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
    await act(async () => {
      lciReq.resolve({ status: 'ready', result: sampleLciPage1 });
    });
    expect(screen.getByText('Carbon dioxide').closest('tr')).toHaveClass('surface-reveal');

    // 4. Switching FinalSourceResults id resets prior source immediately
    const sourceReq2 = deferred<unknown>();
    mocks.sourceFinalResults.mockReturnValueOnce(sourceReq2.promise);
    sourceView.rerender(
      <AppIntlProvider>
        <FinalSourceResults id='src-2' version='01.00.000' />
      </AppIntlProvider>,
    );
    expect(screen.queryByText('Carbon dioxide')).not.toBeInTheDocument();
    sourceView.unmount();

    // 5. LcaReleaseReadPanel delayed skeleton, reveal, refresh retain, and target switch reset
    const releaseReq1 = deferred<unknown>();
    mocks.getLcaRelease.mockReturnValueOnce(releaseReq1.promise);
    const releaseView = render(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='run-1' />
      </AppIntlProvider>,
    );
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);

    await act(async () => {
      releaseReq1.resolve({ data: sampleReleaseProjection, error: null });
    });
    expect(screen.getByText('Model / Result Release').closest('[data-slot="card"]')).toHaveClass(
      'surface-reveal',
    );
    await act(async () => {
      vi.advanceTimersByTime(160);
    });

    const releaseRefresh = deferred<unknown>();
    mocks.getLcaRelease.mockReturnValueOnce(releaseRefresh.promise);
    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(screen.getByText('Model / Result Release').closest('[data-slot="card"]')).toHaveClass(
      'opacity-60',
    );
    await act(async () => {
      releaseRefresh.resolve({ data: sampleReleaseProjection, error: null });
    });

    const releaseReq2 = deferred<unknown>();
    mocks.getLcaRelease.mockReturnValueOnce(releaseReq2.promise);
    releaseView.rerender(
      <AppIntlProvider>
        <LcaReleaseReadPanel releaseRunId='run-2' />
      </AppIntlProvider>,
    );
    expect(screen.queryByText('Model / Result Release')).not.toBeInTheDocument();
    releaseView.unmount();
  });

  it('withholds LCIA tabs and headers until overview resolves for LCI-only results', async () => {
    vi.useFakeTimers();
    const overviewReq = deferred<unknown>();
    const lciReq = deferred<unknown>();
    mocks.sourceFinalResults.mockResolvedValueOnce({
      status: 'ready',
      page: {
        publication: { publicationId: 'pub-1', format: 'final-v2' },
        results: [{ uuid: 'r-lci-only', version: '01.00.000' }],
      },
    });
    mocks.queryFinalResult.mockImplementation((_id, q) => {
      if (q.kind === 'overview') return overviewReq.promise;
      return lciReq.promise;
    });
    const view = render(
      <AppIntlProvider>
        <FinalSourceResults id='src-lci' version='01.00.000' />
      </AppIntlProvider>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    // While overview is pending, do not flash premature LCIA tab or 4-col header
    expect(screen.queryByRole('tab', { name: /LCIA results/i })).toBeNull();
    expect(screen.queryByText('Impact category')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);

    // Resolve overview as LCI-only -> lands directly on LCI tab with LCIA disabled and 7-col header
    await act(async () => {
      overviewReq.resolve({
        status: 'ready',
        result: {
          ...sampleOverview,
          data: { lciaAvailable: false, result: { relationKind: 'direct' } },
        },
      });
    });
    expect(screen.getByRole('tab', { name: /LCIA results/i })).toBeDisabled();
    expect(screen.getByRole('tab', { name: /LCI results/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByText('Impact category')).toBeNull();
    expect(screen.getByText('Flow')).toBeInTheDocument();

    await act(async () => {
      lciReq.resolve({ status: 'ready', result: sampleLciPage1 });
    });
    expect(screen.getByText('Carbon dioxide')).toBeInTheDocument();
    view.unmount();
  });

  it.each(LOCALE_REGISTRY)(
    'links the TIDAS API import guide to the localized docs route for $canonicalLocale',
    (definition) => {
      const messages = APP_LOCALE_MESSAGES[definition.canonicalLocale];
      const view = render(
        <AppIntlProvider initialLocale={definition.canonicalLocale}>
          <TidasImportPanel />
        </AppIntlProvider>,
      );

      expect(
        screen.getByText(messages['component.tidasPackage.import.apiGuide.summary']),
      ).toBeInTheDocument();
      const link = screen.getByRole('link', {
        name: messages['component.tidasPackage.import.apiGuide.docs'],
      });
      expect(link).toHaveAttribute(
        'href',
        `${definition.fallbacks.documentationUrl}/docs/openapi/tidas-package-import/`,
      );
      expect(link).toHaveAttribute('target', '_blank');
      view.unmount();
    },
  );
});
