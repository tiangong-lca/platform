import { deferred } from '../../components/shared/deferred';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  LcaCalculationEvidenceBanner,
  LciaResultsTable,
  LcaProfileSummaryCard,
  ProcessLciaResultsTab,
} from '@/features/datasets/processes/ProcessLciaResultsTab';
import { ProcessPickerDialog } from '@/features/datasets/processes/ProcessPickerDialog';
import {
  ProcessComplianceFormSection,
  ProcessComplianceViewSection,
  ReviewReportDownloadButton,
  ValidationReviewFormSection,
  ValidationReviewViewSection,
} from '@/features/datasets/processes/ProcessReviewComplianceTabs';
import {
  buildLcaImpactCompareModel,
  buildLcaProfileModel,
  toRechartsSankeyData,
} from '@/features/datasets/processes/processOptions';
import { LcaFunctionInvokeError } from '@/services/lca';
import type { LCIAResultTable, LciaStaticCalculationReport } from '@/services/lciaMethods/data';
import {
  STATIC_LCIA_CACHE_MANIFEST,
  serializeStaticLciaReport,
} from '@/services/lciaMethods/evidence';

const mocks = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  getProcessTableAll: vi.fn(),
  getProcessTablePgroongaSearch: vi.fn(),
  process_hybrid_search: vi.fn(),
  getProcessTableUuidMentionSearch: vi.fn(),
  getProcessDetail: vi.fn(),
  refreshReferenceToLatest: vi.fn(),
  createReviewReportDownloads: vi.fn(),
  triggerReviewReportDownloads: vi.fn(),
  queryPublishedLciaResults: vi.fn(),
  queryLcaResults: vi.fn(),
  getReferenceQuantityFromMethod: vi.fn(),
  getLcaMethodMetaMap: vi.fn(),
  resolveServiceLciaStatus: vi.fn(),
  parseStaticLciaReport: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => mocks.toastSuccess(...a),
    error: (...a: unknown[]) => mocks.toastError(...a),
  },
}));

vi.mock('@/services/processes/api', () => ({
  getProcessTableAll: (...a: unknown[]) => mocks.getProcessTableAll(...a),
  getProcessTablePgroongaSearch: (...a: unknown[]) => mocks.getProcessTablePgroongaSearch(...a),
  process_hybrid_search: (...a: unknown[]) => mocks.process_hybrid_search(...a),
  getProcessTableUuidMentionSearch: (...a: unknown[]) =>
    mocks.getProcessTableUuidMentionSearch(...a),
  getProcessDetail: (...a: unknown[]) => mocks.getProcessDetail(...a),
}));

vi.mock('@/services/reviews/reportDownload', () => ({
  createReviewReportDownloads: (...a: unknown[]) => mocks.createReviewReportDownloads(...a),
  triggerReviewReportDownloads: (...a: unknown[]) => mocks.triggerReviewReportDownloads(...a),
}));

vi.mock('@/services/dataProducts', () => ({
  queryPublishedLciaResults: (...a: unknown[]) => mocks.queryPublishedLciaResults(...a),
}));

vi.mock('@/services/lca', async (orig) => {
  const actual = await orig<typeof import('@/services/lca')>();
  return {
    ...actual,
    queryLcaResults: (...a: unknown[]) => mocks.queryLcaResults(...a),
  };
});

vi.mock('@/services/lciaMethods/util', () => ({
  getReferenceQuantityFromMethod: (...a: unknown[]) => mocks.getReferenceQuantityFromMethod(...a),
}));

vi.mock('@/pages/Processes/Components/lcaAnalysisShared', async (orig) => {
  const actual = await orig<typeof import('@/pages/Processes/Components/lcaAnalysisShared')>();
  return {
    ...actual,
    getLcaMethodMetaMap: (...a: unknown[]) => mocks.getLcaMethodMetaMap(...a),
  };
});

vi.mock('@/services/lciaMethods/evidence', async (orig) => {
  const actual = await orig<typeof import('@/services/lciaMethods/evidence')>();
  return {
    ...actual,
    resolveServiceLciaStatus: (...a: unknown[]) => mocks.resolveServiceLciaStatus(...a),
    parseStaticLciaReport: (...a: unknown[]) => mocks.parseStaticLciaReport(...a),
  };
});

vi.mock('@/features/datasets/shared/datasetOptions', async (orig) => {
  const actual = await orig<typeof import('@/features/datasets/shared/datasetOptions')>();
  return {
    ...actual,
    refreshReferenceToLatest: (...a: unknown[]) => mocks.refreshReferenceToLatest(...a),
  };
});

vi.mock('@/features/datasets/contacts/ContactPickerDialog', () => ({
  ContactPickerDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({
            '@refObjectId': 'contact-1',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Reviewer Alice' }],
          });
          onClose();
        }}
      >
        Pick Mock Contact
      </button>
    ) : null,
}));

vi.mock('@/features/datasets/sources/SourcePickerDialog', () => ({
  SourcePickerDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({
            '@refObjectId': 'source-1',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'ISO Report' }],
          });
          onClose();
        }}
      >
        Pick Mock Source
      </button>
    ) : null,
}));

function wrap(ui: React.ReactElement) {
  return render(<AppIntlProvider>{ui}</AppIntlProvider>);
}

const sampleLciaRow = (
  id: string,
  title: string,
  amount: number | string,
  unit = 'kg CO2 eq',
): LCIAResultTable => ({
  key: id,
  referenceToLCIAMethodDataSet: {
    '@refObjectId': id,
    '@type': 'lCIA method data set',
    '@uri': `../lciamethods/${id}.xml`,
    '@version': '01.00.000',
    'common:shortDescription': [{ '@xml:lang': 'en', '#text': title }],
  },
  meanAmount: amount,
  referenceQuantityDesc: unit,
});

describe('processOptions pure models', () => {
  it('counts finite nonzero values independently of any display or solver tolerance', () => {
    const rows = [0, -0, 4.683e-14, -7.5667e-14, 1e-12, -1e-12, '', 'unknown'].map((v, i) =>
      sampleLciaRow(String(i), 'impact', v),
    );
    const result = buildLcaProfileModel(rows, 'en');
    expect(result.nonZeroCount).toBe(4);
    expect(result.topPositiveItem?.value).toBe(1e-12);
    expect(result.topNegativeItem?.value).toBe(-1e-12);
    expect(result.topItems[0].normalizedValue).toBe(1);
  });

  it('builds LCIA profile model across positive, negative, neutral, tie-break, and empty rows', () => {
    const empty = buildLcaProfileModel([], 'en');
    expect(empty.totalCount).toBe(0);
    expect(empty.topItems).toEqual([]);

    const rows: LCIAResultTable[] = [
      sampleLciaRow('m1', 'Beta Impact', 10),
      sampleLciaRow('m2', 'Alpha Impact', -10),
      sampleLciaRow('m3', 'Zero Impact', 0),
      {
        key: '',
        referenceToLCIAMethodDataSet: {
          '@refObjectId': '',
          '@type': 'lCIA method data set',
          '@uri': '',
          '@version': '',
          'common:shortDescription': [{ '@xml:lang': 'en', '#text': '' }],
        },
        meanAmount: 0,
      },
    ];
    const model = buildLcaProfileModel(rows, 'en', 2);
    expect(model.totalCount).toBe(4);
    expect(model.nonZeroCount).toBe(2);
    expect(model.topPositiveItem?.key).toBe('m1@01.00.000');
    expect(model.topNegativeItem?.key).toBe('m2@01.00.000');
    expect(model.items[0].title).toBe('Alpha Impact');
    expect(model.items[1].title).toBe('Beta Impact');
    expect(model.items[0].normalizedValue).toBe(1);
    expect(model.items[2].title).toBe('-');
    expect(model.items[3].title).toBe('Zero Impact');
    expect(model.items[2].direction).toBe('neutral');

    // All-zero rows + missing referenceToLCIAMethodDataSet / key
    const prior = sampleLciaRow('m1', 'Historical', 2);
    prior.referenceToLCIAMethodDataSet['@version'] = '00.00.001';
    expect(buildLcaProfileModel([rows[0], prior], 'en').items.map((item) => item.key)).toEqual([
      'm1@01.00.000',
      'm1@00.00.001',
    ]);

    const zeroOnly = buildLcaProfileModel(
      [{ key: undefined as any, referenceToLCIAMethodDataSet: undefined as any, meanAmount: 0 }],
      'en',
    );
    expect(zeroOnly.items[0].normalizedValue).toBe(0);
    expect(zeroOnly.items[0].key).toBe('-');
  });

  it('builds impact comparison model across positive, negative, ties, and zero totals', () => {
    const emptyCompare = buildLcaImpactCompareModel([], {});
    expect(emptyCompare.items).toEqual([]);
    expect(emptyCompare.totalAbsoluteValue).toBe(0);
    const procs = [
      {
        selectionKey: 'p1:1',
        value: 'p1:1',
        processId: 'p1',
        name: 'Zulu',
        version: '1',
        label: 'Z',
      },
      {
        selectionKey: 'p2:1',
        value: 'p2',
        processId: 'p2',
        name: 'Alpha',
        version: '1',
        label: 'A',
      },
      { selectionKey: 'p3:1', value: 'p3', processId: 'p3', name: 'Mid', version: '1', label: 'M' },
    ];
    const model = buildLcaImpactCompareModel(procs, { p1: 5, p2: -5, p3: 0 });
    expect(model.items[0].processId).toBe('p2');
    expect(model.items[0].rank).toBe(1);
    expect(model.items[1].processId).toBe('p1');
    expect(model.topPositiveItem?.processId).toBe('p1');
    expect(model.topNegativeItem?.processId).toBe('p2');
    expect(model.items[2].direction).toBe('neutral');
    expect(model.totalAbsoluteValue).toBe(10);

    const zeroModel = buildLcaImpactCompareModel(procs.slice(0, 1), { p1: 0 });
    expect(zeroModel.items[0].normalizedValue).toBe(0);
    expect(zeroModel.items[0].share).toBe(0);
  });

  it('converts contribution path sankey data and filters degenerate edges', () => {
    const res = toRechartsSankeyData({
      nodes: [
        { key: 'n0', processId: 'p0', label: 'Root', depth: 0 },
        { key: 'n1', processId: 'p1', label: 'Child', depth: 1 },
      ],
      links: [
        {
          key: 'l1',
          source: 'n0',
          target: 'n1',
          sourceProcessId: 'p0',
          targetProcessId: 'p1',
          sourceLabel: 'Root',
          targetLabel: 'Child',
          sourceDepth: 0,
          targetDepth: 1,
          value: -12.5,
          directImpact: -12.5,
          shareOfTotal: 0.5,
          cycleCut: false,
          direction: 'negative',
        },
        {
          key: 'l-self',
          source: 'n0',
          target: 'n0',
          sourceProcessId: 'p0',
          targetProcessId: 'p0',
          sourceLabel: 'Root',
          targetLabel: 'Root',
          sourceDepth: 0,
          targetDepth: 0,
          value: 5,
          directImpact: 5,
          shareOfTotal: 0.2,
          cycleCut: true,
          direction: 'positive',
        },
        {
          key: 'l-missing',
          source: 'n0',
          target: 'missing',
          sourceProcessId: 'p0',
          targetProcessId: 'px',
          sourceLabel: 'Root',
          targetLabel: 'X',
          sourceDepth: 0,
          targetDepth: 1,
          value: 2,
          directImpact: 2,
          shareOfTotal: 0.1,
          cycleCut: false,
          direction: 'positive',
        },
        {
          key: 'l-zero',
          source: 'n0',
          target: 'n1',
          sourceProcessId: 'p0',
          targetProcessId: 'p1',
          sourceLabel: 'Root',
          targetLabel: 'Child',
          sourceDepth: 0,
          targetDepth: 1,
          value: 0,
          directImpact: 0,
          shareOfTotal: 0,
          cycleCut: false,
          direction: 'neutral',
        },
      ],
      repeatedNodeCount: 0,
      cycleCutLinkCount: 1,
      selfLoopLinkCount: 1,
    });
    expect(res.nodes).toHaveLength(2);
    expect(res.links).toHaveLength(1);
    expect(res.links[0]).toMatchObject({ source: 0, target: 1, value: 12.5 });
  });
});

describe('ProcessPickerDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getProcessTableAll.mockResolvedValue({
      data: [
        {
          key: 'p1:01.00.000',
          id: '11111111-1111-4111-8111-111111111111',
          version: '01.00.000',
          name: 'Steel Production',
          classification: 'Metals',
          location: 'CN',
          referenceYear: '2024',
          lang: 'en',
          generalComment: '',
          modelId: '',
          typeOfDataSet: 'Unit process, single operation',
          modifiedAt: new Date(),
        },
      ],
      total: 1,
      success: true,
    });
    mocks.getProcessTablePgroongaSearch.mockResolvedValue({ data: [], total: 0, success: true });
    mocks.process_hybrid_search.mockResolvedValue({ data: [], total: 0, success: true });
    mocks.getProcessTableUuidMentionSearch.mockResolvedValue({
      data: [],
      total: 0,
      success: true,
    });
  });

  it('loads processes, dispatches search modes, and confirms selection with and without detail', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onClose = vi.fn();

    mocks.getProcessDetail.mockResolvedValueOnce({
      data: {
        json: {
          processDataSet: {
            processInformation: {
              dataSetInformation: {
                name: { baseName: { '@xml:lang': 'en', '#text': 'Steel Detailed' } },
              },
            },
          },
        },
      },
      success: true,
    });

    wrap(<ProcessPickerDialog open onClose={onClose} onSelect={onSelect} />);

    await waitFor(() => expect(screen.getByText('Steel Production')).toBeInTheDocument());
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));

    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
    expect(onSelect.mock.calls[0][0]['@refObjectId']).toBe('11111111-1111-4111-8111-111111111111');
    expect(onClose).toHaveBeenCalled();

    // Fallback when getProcessDetail returns empty and row name is empty
    mocks.getProcessTableAll.mockResolvedValueOnce({
      data: [
        {
          key: 'p2:01.00.000',
          id: '22222222-2222-4222-8222-222222222222',
          version: '01.00.000',
          name: '',
          classification: '',
          location: '',
          referenceYear: '',
          lang: 'en',
          generalComment: '',
          modelId: '',
          typeOfDataSet: '',
          modifiedAt: new Date(),
        },
      ],
      total: 1,
      success: true,
    });
    mocks.getProcessDetail.mockResolvedValueOnce({ data: null, success: true });

    const { unmount } = wrap(<ProcessPickerDialog open onClose={onClose} onSelect={onSelect} />);
    await waitFor(() => expect(screen.getAllByText('01.00.000').length).toBeGreaterThan(0));
    const checkboxes = screen.getAllByRole('checkbox');
    await user.click(checkboxes[checkboxes.length - 1]);
    const confirmBtns = screen.getAllByRole('button', { name: /Confirm/i });
    await user.click(confirmBtns[confirmBtns.length - 1]);
    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(2));

    // Exercise keyword/pgroonga search mode
    const searchInputs = screen.getAllByPlaceholderText(/Search/i);
    fireEvent.change(searchInputs[searchInputs.length - 1], { target: { value: 'steel' } });
    fireEvent.keyDown(searchInputs[searchInputs.length - 1], { key: 'Enter' });
    await waitFor(() => expect(mocks.getProcessTablePgroongaSearch).toHaveBeenCalled());

    unmount();
  });

  it('dispatches hybrid and uuid mention searches via mode select', async () => {
    const user = userEvent.setup();
    wrap(<ProcessPickerDialog open onClose={vi.fn()} onSelect={vi.fn()} />);
    await waitFor(() => expect(mocks.getProcessTableAll).toHaveBeenCalled());

    const trigger = screen.getAllByRole('combobox')[0];
    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: /AI Recommendation/i }));
    const searchInput = screen.getByPlaceholderText(/Search/i);
    await user.type(searchInput, 'cement{Enter}');
    await waitFor(() => expect(mocks.process_hybrid_search).toHaveBeenCalled());

    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: /Reference/i }));
    await user.clear(searchInput);
    await user.type(searchInput, '11111111-1111-4111-8111-111111111111{Enter}');
    await waitFor(() => expect(mocks.getProcessTableUuidMentionSearch).toHaveBeenCalled());
  });
});

describe('ProcessReviewComplianceTabs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('supports adding, editing, updating references, and removing validation reviews', async () => {
    const user = userEvent.setup();
    let currentReviews: any[] = [];
    const onChange = vi.fn((next) => {
      currentReviews = next;
    });

    const { rerender } = wrap(
      <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />,
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();

    // Add 2 reviews so map non-matching index branches execute too
    await user.click(screen.getByRole('button', { name: /Add/i }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );
    await user.click(screen.getAllByRole('button', { name: /Add/i })[0]);
    expect(onChange).toHaveBeenCalledTimes(2);

    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );

    // Change review type to empty & non-empty
    const typeSelect = screen.getAllByRole('combobox')[0];
    await user.click(typeSelect);
    await user.click(await screen.findByRole('option', { name: '-' }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );

    // Add 2 scopes and 2 DQIs on review #1
    await user.click(screen.getAllByRole('button', { name: /Add/i })[1]);
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );
    await user.click(screen.getAllByRole('button', { name: /Add/i })[1]);
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );
    await user.click(screen.getAllByRole('button', { name: /Add/i })[2]);
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );
    await user.click(screen.getAllByRole('button', { name: /Add/i })[2]);
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );

    // Edit scope name, method name, DQI name, DQI value
    const combos = screen.getAllByRole('combobox');
    await user.click(combos[1]); // scope 1 name
    await user.click(await screen.findByRole('option', { name: /Raw data/i }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );
    await user.click(screen.getAllByRole('combobox')[2]); // scope 1 method name
    await user.click(await screen.findByRole('option', { name: /Mass balance/i }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );
    await user.click(screen.getAllByRole('combobox')[5]); // dqi 1 name
    await user.click(await screen.findByRole('option', { name: /Completeness/i }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );
    await user.click(screen.getAllByRole('combobox')[6]); // dqi 1 value
    await user.click(await screen.findByRole('option', { name: /Very good/i }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );

    // Array method fallback branch
    currentReviews[0]['common:scope'] = [
      { '@name': 'Raw data', 'common:method': [{ '@name': 'Mass balance' }] },
    ];
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );

    // Edit review details & other review details
    const textareas = screen.getAllByRole('textbox');
    fireEvent.change(textareas[0], { target: { value: 'Looks solid' } });
    fireEvent.change(textareas[1], { target: { value: 'Extra note' } });

    // Pick reviewer contact & complete review report source, then update latest & clear
    const selectBtns = screen.getAllByRole('button', { name: /Select/i });
    await user.click(selectBtns[0]);
    await user.click(screen.getByRole('button', { name: 'Pick Mock Contact' }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );

    await user.click(screen.getAllByRole('button', { name: /^Select$/i })[0]);
    await user.click(screen.getByRole('button', { name: 'Pick Mock Source' }));
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection reviews={currentReviews} onChange={onChange} />
      </AppIntlProvider>,
    );

    mocks.refreshReferenceToLatest.mockResolvedValueOnce({
      '@refObjectId': 'contact-1',
      '@version': '02.00.000',
    });
    mocks.refreshReferenceToLatest.mockResolvedValueOnce({
      '@refObjectId': 'source-1',
      '@version': '02.00.000',
    });
    const updateBtns = screen.getAllByRole('button', { name: /Update Reference/i });
    await user.click(updateBtns[0]);
    await user.click(updateBtns[1]);
    await waitFor(() => expect(mocks.refreshReferenceToLatest).toHaveBeenCalledTimes(2));

    // Also test refresh returning null
    mocks.refreshReferenceToLatest.mockResolvedValue(null);
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[1]);

    // Clear references
    const clearBtns = screen.getAllByRole('button', { name: /Clear/i });
    await user.click(clearBtns[0]);
    await user.click(clearBtns[1]);

    // Remove scope, DQI, and review
    await user.click(screen.getByRole('button', { name: 'Delete Scope 1' }));
    await user.click(screen.getByRole('button', { name: 'Delete Data quality indicators 1' }));
    await user.click(screen.getByRole('button', { name: 'Delete Review 1' }));

    // Disabled render (with missing nested review fields to cover ?? '' defaults)
    rerender(
      <AppIntlProvider>
        <ValidationReviewFormSection
          reviews={[
            {
              'common:scope': [{}],
              'common:dataQualityIndicators': { 'common:dataQualityIndicator': [{}] },
            },
          ]}
          onChange={onChange}
          disabled
        />
      </AppIntlProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Delete Review 1' })).not.toBeInTheDocument();
  });

  it('handles review report downloads and view sections', async () => {
    const user = userEvent.setup();
    mocks.createReviewReportDownloads
      .mockResolvedValueOnce({
        data: [
          {
            filename: 'r.pdf',
            signedDownloadUrl: 'https://example.com/r.pdf',
            signedUrlExpiresAt: '2030-01-01T00:00:00Z',
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'REVIEW_REPORT_NO_ATTACHMENTS', message: 'none' },
      })
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'OTHER', message: 'boom' },
      })
      .mockRejectedValueOnce(new Error('network'));

    wrap(
      <ReviewReportDownloadButton
        processId='p1'
        processVersion='01.00.000'
        sourceId='s1'
        sourceVersion='01.00.000'
      />,
    );

    const btn = screen.getByRole('button', { name: /Download report/i });
    await user.click(btn);
    await waitFor(() => expect(mocks.triggerReviewReportDownloads).toHaveBeenCalledTimes(1));

    await user.click(btn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(1));

    await user.click(btn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(2));

    await user.click(btn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(3));

    // View sections: empty + populated (including array refs, unknown option fallback, download button)
    const { rerender } = wrap(<ValidationReviewViewSection reviews={undefined} lang='en' />);
    expect(screen.getByText('No records found')).toBeInTheDocument();

    rerender(
      <AppIntlProvider>
        <ValidationReviewViewSection
          lang='en'
          processId='p1'
          processVersion='01.00.000'
          reviews={[
            {
              '@type': 'Custom Review',
              'common:scope': [
                { '@name': 'Raw data', 'common:method': [{ '@name': 'Mass balance' }] },
                { '@name': undefined, 'common:method': { '@name': 'Documentation' } },
              ],
              'common:dataQualityIndicators': {
                'common:dataQualityIndicator': [{ '@name': 'Completeness', '@value': 'Good' }],
              },
              'common:reviewDetails': [{ '@xml:lang': 'en', '#text': 'Detailed check' }],
              'common:referenceToNameOfReviewerAndInstitution': [
                { '@refObjectId': 'c1', '@version': '01.00.000' },
              ],
              'common:otherReviewDetails': [{ '@xml:lang': 'en', '#text': 'Other' }],
              'common:referenceToCompleteReviewReport': {
                '@refObjectId': 's1',
                '@version': '01.00.000',
              },
            },
            {
              '@type': 'Not reviewed',
            },
          ]}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('Custom Review')).toBeInTheDocument();
    expect(screen.getByText('Detailed check')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Download report/i }).length).toBeGreaterThan(0);
  });

  it('supports compliance form and view sections', async () => {
    const user = userEvent.setup();
    let compliances: any[] = [];
    const onChange = vi.fn((next) => {
      compliances = next;
    });

    const { rerender } = wrap(
      <ProcessComplianceFormSection compliances={compliances} onChange={onChange} />,
    );
    await user.click(screen.getByRole('button', { name: /Add/i }));
    rerender(
      <AppIntlProvider>
        <ProcessComplianceFormSection compliances={[...compliances, {}]} onChange={onChange} />
      </AppIntlProvider>,
    );
    compliances = [...compliances, {}];

    // Select compliance system source + updateLatest + clear
    await user.click(screen.getAllByRole('button', { name: /^Select$/i })[0]);
    await user.click(screen.getByRole('button', { name: 'Pick Mock Source' }));
    rerender(
      <AppIntlProvider>
        <ProcessComplianceFormSection compliances={compliances} onChange={onChange} />
      </AppIntlProvider>,
    );

    mocks.refreshReferenceToLatest.mockResolvedValueOnce({
      '@refObjectId': 'source-1',
      '@version': '02.00.000',
    });
    await user.click(screen.getByRole('button', { name: /Update Reference/i }));
    await waitFor(() => expect(mocks.refreshReferenceToLatest).toHaveBeenCalledTimes(1));

    mocks.refreshReferenceToLatest.mockResolvedValueOnce(null);
    await user.click(screen.getByRole('button', { name: /Update Reference/i }));

    // Change all 6 compliance dropdowns
    const combos = screen.getAllByRole('combobox');
    for (let i = 0; i < 6; i += 1) {
      await user.click(combos[i]);
      await user.click(await screen.findByRole('option', { name: /Not compliant/i }));
    }

    await user.click(screen.getByRole('button', { name: /Clear/i }));
    await user.click(screen.getByRole('button', { name: 'Delete Compliance 1' }));

    // Disabled render
    rerender(
      <AppIntlProvider>
        <ProcessComplianceFormSection
          compliances={[{ 'common:approvalOfOverallCompliance': 'Fully compliant' }]}
          onChange={onChange}
          disabled
        />
      </AppIntlProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Delete Compliance 1' })).not.toBeInTheDocument();

    // Compliance view section: empty + populated
    const view = wrap(<ProcessComplianceViewSection compliances={undefined} />);
    expect(view.getAllByText('No records found').length).toBeGreaterThan(0);
    view.rerender(
      <AppIntlProvider>
        <ProcessComplianceViewSection
          compliances={[
            {
              'common:referenceToComplianceSystem': {
                '@refObjectId': 's1',
                '@version': '01.00.000',
              },
              'common:approvalOfOverallCompliance': 'Fully compliant',
              'common:nomenclatureCompliance': 'Not compliant',
              'common:methodologicalCompliance': 'Not defined',
              'common:reviewCompliance': 'Fully compliant',
              'common:documentationCompliance': 'Fully compliant',
              'common:qualityCompliance': 'Fully compliant',
            },
          ]}
        />
      </AppIntlProvider>,
    );
    expect(view.getByText('Not compliant')).toBeInTheDocument();
  });
});

describe('ProcessLciaResultsTab and Evidence Banner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getReferenceQuantityFromMethod.mockResolvedValue(undefined);
    mocks.getLcaMethodMetaMap.mockResolvedValue(new Map());
    mocks.parseStaticLciaReport.mockReturnValue(null);
  });

  it('renders evidence banner for static complete/incomplete and service evidence with downloads', async () => {
    const user = userEvent.setup();
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const staticReport: LciaStaticCalculationReport = {
      schema_version: 'lcia.frontend_calculation_report.v1',
      calculation_status: 'incomplete_coverage',
      source: {
        schema_version: 'lcia.method_factor_source.static_cache_bundle.v1',
        source_kind: 'static_cache_bundle',
        bundle_version: STATIC_LCIA_CACHE_MANIFEST.bundle_version,
        source_snapshot_sha256: STATIC_LCIA_CACHE_MANIFEST.source_snapshot_sha256,
        method_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.method_manifest_sha256,
        method_identity_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.method_identity_manifest_sha256,
        factor_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.factor_manifest_sha256,
        observed_list_sha256: STATIC_LCIA_CACHE_MANIFEST.files.list.sha256,
        observed_factor_sha256: STATIC_LCIA_CACHE_MANIFEST.files.factors.sha256,
      },
      method_factor_coverage: {
        schema_version: 'lcia.method_factor_coverage.matrix.v1',
        source_snapshot_sha256: STATIC_LCIA_CACHE_MANIFEST.source_snapshot_sha256,
        method_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.method_manifest_sha256,
        method_identity_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.method_identity_manifest_sha256,
        factor_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.factor_manifest_sha256,
        count_unit: 'exchange_method_pair',
        key_dimensions: ['method_id', 'method_version', 'flow_uuid', 'direction'],
        coverage_status: 'incomplete_coverage',
        missing_factor_semantics: 'incomplete_coverage_not_zero',
        counts: { matched: 5, unmatched: 2, invalid: 1, unsupported_direction: 0 },
        by_method: [
          {
            method_id: 'm1',
            method_version: '01.00.000',
            artifact_locator_id: 'm1',
            counts: { matched: 5, unmatched: 2, invalid: 1, unsupported_direction: 0 },
          },
        ],
        uncharacterized_evidence: null,
        uncharacterized_exchanges: [
          {
            method_id: 'm1',
            method_version: '01.00.000',
            artifact_locator_id: 'm1',
            flow_uuid: 'f1',
            flow_version: '01.00.000',
            direction: 'OUTPUT',
            exchange_id: '1',
            amount: '1',
            amount_source: 'meanAmount',
            resulting_amount: '1',
            reason: 'missing_factor',
          },
        ],
      },
      failure_reason: null,
    };

    const { rerender, container } = wrap(<LcaCalculationEvidenceBanner />);
    expect(container).toBeEmptyDOMElement();

    rerender(
      <AppIntlProvider>
        <LcaCalculationEvidenceBanner staticEvidence={staticReport} />
      </AppIntlProvider>,
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/missing characterization factors/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Review evidence/i }));
    expect(screen.getByText('m1 (01.00.000)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Download evidence JSON/i }));
    await user.click(screen.getByRole('button', { name: /Download 1 gap record/i }));
    expect(clickSpy).toHaveBeenCalledTimes(2);

    // Service evidence status = complete
    mocks.resolveServiceLciaStatus.mockReturnValue({
      status: 'complete',
      evidence: null,
      matrix: null,
      reason: null,
    });
    rerender(
      <AppIntlProvider>
        <LcaCalculationEvidenceBanner calculationEvidence={{ ok: true }} />
      </AppIntlProvider>,
    );
    expect(screen.getByText(/coverage is complete/i)).toBeInTheDocument();
    mocks.resolveServiceLciaStatus.mockReturnValue({ status: 'method_source_drift', matrix: null });
    rerender(
      <AppIntlProvider>
        <LcaCalculationEvidenceBanner calculationEvidence={{ ok: false }} />
      </AppIntlProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/method source could not be verified/i);

    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    clickSpy.mockRestore();
  });

  it('ignores a saved method lookup that resolves after switching versions', async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    mocks.getReferenceQuantityFromMethod.mockReturnValueOnce(pending);
    const { rerender } = wrap(
      <ProcessLciaResultsTab lciaResults={[]} lang='en' processVersion='01.00.000' />,
    );
    rerender(
      <AppIntlProvider>
        <ProcessLciaResultsTab lciaResults={[]} lang='en' processVersion='02.00.000' />
      </AppIntlProvider>,
    );
    await act(async () => {
      finish();
      await pending;
    });
    expect(screen.getByText(/No LCIA results available/i)).toBeInTheDocument();
  });

  it('copies the unrounded measurement and the exact method identifier and handles missing numbers', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    const raw = '-7.566725768241495e-14';
    const missing = sampleLciaRow('fallback', 'No measurement', '');
    missing.referenceToLCIAMethodDataSet['@refObjectId'] = '';
    const rows = [
      sampleLciaRow('exact-id', 'Climate', raw),
      missing,
      sampleLciaRow('other', 'Invalid', 'NaN'),
    ];
    wrap(<LciaResultsTable rows={rows} lang='en' />);
    expect(screen.getAllByRole('button', { name: /Copy exact value/ })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /Copy exact value/ }));
    expect(write).toHaveBeenCalledWith(raw);
    const copies = screen.getAllByRole('button', { name: /Copy ID/i });
    await user.click(copies[0]);
    expect(write).toHaveBeenLastCalledWith('exact-id');
    expect(mocks.toastSuccess).toHaveBeenCalled();
    write.mockRejectedValueOnce(new Error('Denied'));
    await user.click(copies[1]);
    expect(write).toHaveBeenLastCalledWith('fallback');
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    write.mockRestore();
  });
  it('renders profile summary card and refreshes published & solver LCIA results', async () => {
    const user = userEvent.setup();
    const onRecalc = vi.fn().mockResolvedValue(undefined);

    wrap(<LcaProfileSummaryCard rows={[]} lang='en' />);
    expect(screen.getByText(/No LCIA results available/i)).toBeInTheDocument();

    // Open data -> published query path (success + error)
    mocks.queryPublishedLciaResults
      .mockResolvedValueOnce({
        data: {
          process: { processId: 'p1', processVersion: '01.00.000' },
          rowCount: 1,
          values: [
            { impact_id: 'imp-1', impact_name: 'GWP100', unit: 'kg CO2 eq', value: 42.123456789 },
          ],
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: { message: 'pub unavailable' } });

    const { rerender } = wrap(
      <ProcessLciaResultsTab
        lciaResults={[
          sampleLciaRow('imp-1', 'Climate change', 12),
          {
            key: 'fallback-key',
            referenceToLCIAMethodDataSet: {
              '@refObjectId': undefined as any,
              '@type': 'lCIA method data set',
              '@uri': '',
              '@version': '',
              'common:shortDescription': [{ '@xml:lang': 'en', '#text': '' }],
            },
            meanAmount: 0,
            referenceQuantityDesc: '',
          },
        ]}
        lciaOther={serializeStaticLciaReport({} as any)}
        lang='en'
        processId='p1'
        processVersion='01.00.000'
        dataScope='open_data'
        onRecalculateStatic={onRecalc}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Run Calculation/i }));
    expect(onRecalc).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Refresh latest calculated results/i }));
    expect(await screen.findByRole('row', { name: /GWP100/ })).toHaveTextContent('42.123456789');

    await user.click(screen.getByRole('button', { name: /Refresh latest calculated results/i }));
    expect(await screen.findByText(/Published results could not be loaded/)).toBeInTheDocument();
    expect(screen.queryByText(/pub unavailable/i)).not.toBeInTheDocument();
    expect(screen.queryByText('GWP100')).not.toBeInTheDocument();

    mocks.queryPublishedLciaResults.mockResolvedValueOnce({
      data: { process: { processId: 'p1', processVersion: '01.00.000' }, rowCount: 0, values: [] },
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /Refresh latest calculated results/i }));
    expect(
      await screen.findByText(/No result for this version in the current publication/),
    ).toBeInTheDocument();

    // Solver query path: success, LcaFunctionInvokeError, Error, string throw
    mocks.resolveServiceLciaStatus.mockReturnValue({
      status: 'complete',
      evidence: null,
      matrix: null,
      reason: null,
    });
    mocks.queryLcaResults
      .mockResolvedValueOnce({
        data: {
          values: [
            { impact_id: 'imp-2', impact_name: 'Acidification', unit: 'mol H+', value: 3.5 },
          ],
        },
        meta: { calculation_evidence: { v: 2 } },
      })
      .mockResolvedValueOnce({ data: {}, meta: {} })
      .mockRejectedValueOnce(new LcaFunctionInvokeError('solver invoke boom'))
      .mockRejectedValueOnce(new Error('generic err'))
      .mockRejectedValueOnce('raw string err');

    rerender(
      <AppIntlProvider>
        <ProcessLciaResultsTab
          lciaResults={[]}
          lang='en'
          processId='p1'
          processVersion='01.00.000'
          dataScope='public_plus_owner_draft'
        />
      </AppIntlProvider>,
    );

    const reloadBtn = screen.getByRole('button', { name: /Refresh latest calculated results/i });
    await user.click(reloadBtn);
    await waitFor(() => expect(mocks.queryLcaResults).toHaveBeenCalledTimes(1));

    await user.click(reloadBtn);
    await waitFor(() => expect(mocks.queryLcaResults).toHaveBeenCalledTimes(2));

    await user.click(reloadBtn);
    await waitFor(() => expect(screen.getByText(/solver invoke boom/i)).toBeInTheDocument());

    await user.click(reloadBtn);
    await waitFor(() => expect(screen.getByText(/generic err/i)).toBeInTheDocument());

    await user.click(reloadBtn);
    await waitFor(() => expect(screen.getByText(/raw string err/i)).toBeInTheDocument());
  });
  it.each(['published', 'solver', 'failure'])(
    'discards late %s results after changing versions',
    async (kind) => {
      let finish!: (value: unknown) => void;
      const pending = new Promise((resolve) => {
        finish = resolve;
      });
      const query = kind === 'solver' ? mocks.queryLcaResults : mocks.queryPublishedLciaResults;
      query.mockReturnValueOnce(pending);
      const renderVersion = (version: string) => (
        <ProcessLciaResultsTab
          lciaResults={[]}
          lang='en'
          processId='process'
          processVersion={version}
          dataScope={kind === 'solver' ? 'public_plus_owner_draft' : 'open_data'}
        />
      );
      const { rerender } = wrap(renderVersion('01.00.000'));
      await userEvent.click(
        screen.getByRole('button', { name: /Refresh latest calculated results/i }),
      );
      rerender(<AppIntlProvider>{renderVersion('02.00.000')}</AppIntlProvider>);
      await act(async () => {
        finish({
          error: kind === 'failure' ? {} : null,
          data: {
            process: { processId: 'process', processVersion: '01.00.000' },
            rowCount: 1,
            values: [{ impact_id: 'm', impact_name: 'Stale method', unit: 'kg', value: 23 }],
          },
        });
        await pending;
      });
      expect(screen.queryByText(/Stale method/)).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Refresh latest calculated results/i }),
      ).toBeEnabled();
    },
  );

  it('keeps every published method revision and its frozen metadata independent of the live catalog', async () => {
    mocks.getLcaMethodMetaMap.mockResolvedValue(
      new Map([
        [
          'method',
          {
            version: '01.00.000',
            description: [{ '@xml:lang': 'en', '#text': 'Live catalog name' }],
            referenceQuantityDesc: 'live unit',
          },
        ],
      ]),
    );
    mocks.queryPublishedLciaResults.mockResolvedValue({
      error: null,
      data: {
        process: { processId: 'process', processVersion: '01.00.000' },
        rowCount: 4,
        values: [
          {
            impact_id: 'method',
            impact_version: '00.00.001',
            impact_name: 'Frozen older revision',
            unit: 'frozen kg',
            value: 17.5,
          },
          {
            impact_id: 'method',
            impact_name: 'Historical category without revision',
            unit: 'legacy kg',
            value: -2,
          },
          {
            impact_id: 'method',
            impact_version: '01.00.000',
            impact_name: 'Frozen current revision category',
            unit: 'frozen current kg',
            value: 0,
          },
          { impact_id: 'unlabelled-method', impact_name: '', unit: '', value: 0 },
        ],
      },
    });
    wrap(
      <ProcessLciaResultsTab
        lciaResults={[]}
        lang='en'
        processId='process'
        processVersion='01.00.000'
        dataScope='open_data'
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Refresh latest calculated results' }),
    );
    await screen.findByText('Frozen current revision category');
    expect(screen.getByRole('row', { name: /Frozen older revision/ })).toHaveAttribute(
      'data-row-key',
      'method@00.00.001',
    );
    expect(
      screen.getByRole('row', { name: /Historical category without revision/ }),
    ).toHaveAttribute('data-row-key', 'method@');
    expect(screen.getByRole('row', { name: /Frozen current revision category/ })).toHaveAttribute(
      'data-row-key',
      'method@01.00.000',
    );
    expect(screen.getByRole('row', { name: /Frozen current revision category/ })).toHaveTextContent(
      'frozen current kg',
    );
    expect(screen.queryByText('Live catalog name')).not.toBeInTheDocument();
    expect(mocks.getLcaMethodMetaMap).not.toHaveBeenCalled();
  });
});

it.each([true, false])(
  'keeps LCIA headers and delays refresh placeholders with saved results %s',
  async (saved) => {
    vi.useFakeTimers();
    const pending = deferred<unknown>();
    mocks.getReferenceQuantityFromMethod.mockResolvedValue(undefined);
    mocks.queryPublishedLciaResults.mockReturnValueOnce(pending.promise);
    const { container } = wrap(
      <ProcessLciaResultsTab
        lciaResults={saved ? [sampleLciaRow('old', 'Saved impact', 2)] : []}
        lang='en'
        processId='p1'
        processVersion='01.00.000'
        dataScope='open_data'
      />,
    );
    const table = screen.getByRole('table');
    const header = table.querySelector('thead');
    const card = container.querySelector('[data-slot="card"]');
    const button = screen.getByRole('button', { name: /Refresh latest calculated results/i });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button.querySelector('svg')).toHaveClass('motion-safe:animate-spin');
    expect(table.closest('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText('No records found')).toBeNull();
    expect(screen.queryByText('Saved impact') !== null).toBe(saved);
    expect(table.closest('[aria-busy]')?.classList.contains('opacity-60')).toBe(saved);
    expect(container.querySelector('[data-slot="card"]') === card).toBe(saved);
    expect(table.querySelectorAll('tbody tr.invisible')).toHaveLength(saved ? 0 : 6);
    act(() => vi.advanceTimersByTime(299));
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(table.querySelector('thead')).toBe(header);
    expect(table.querySelectorAll('th')).toHaveLength(4);
    expect(table.querySelectorAll('tbody [data-slot="skeleton"]')).toHaveLength(24);
    expect(
      container.querySelector('[data-slot="card-header"] [data-slot="skeleton"]'),
    ).toBeInTheDocument();
    await act(async () =>
      pending.resolve({
        data: {
          process: { processId: 'p1', processVersion: '01.00.000' },
          rowCount: 1,
          values: [{ impact_id: 'new', impact_name: 'Latest impact', value: 5, unit: 'kg' }],
        },
        error: null,
      }),
    );
    expect(screen.getByText('Latest impact').closest('.surface-reveal')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBe(table);
    expect(button).toBeEnabled();
  },
);
