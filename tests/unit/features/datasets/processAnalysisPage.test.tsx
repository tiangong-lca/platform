import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { serviceEvidence } from '../../services/lciaMethods/evidenceFixture';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import * as exactQueries from '@/features/datasets/processes/queryExactImpactValues';
import { ProcessAnalysisPage } from '@/features/datasets/processes/ProcessAnalysisPage';
import { LcaFunctionInvokeError, subscribeLcaTaskCenterOpenRequests } from '@/services/lca';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  copied: vi.fn(),
  copyError: vi.fn(),
  listProcessesForLcaAnalysis: vi.fn(),
  loadImpactOptions: vi.fn(),
  getLcaMethodMetaMap: vi.fn(),
  getTeams: vi.fn(),
  loadClassificationTaxonomy: vi.fn(),
  queryPublishedLciaResults: vi.fn(),
  queryExactPublishedLciaResults: vi.fn(),
  queryLcaResults: vi.fn(),
  submitLcaContributionPath: vi.fn(),
  pollLcaJobUntilTerminal: vi.fn(),
  getLcaContributionPathResult: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: mocks.copied, error: mocks.copyError } }));

vi.mock('react-router', async (orig) => {
  const actual = await orig<typeof import('react-router')>();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => (
    <div data-testid='recharts-container'>{children}</div>
  ),
  Tooltip: () => null,
  Sankey: ({ data, children }: any) => (
    <div
      data-testid='mock-sankey'
      data-nodes={data?.nodes?.length ?? 0}
      data-links={data?.links?.length ?? 0}
    >
      {children}
    </div>
  ),
}));

vi.mock('@/services/processes/api', () => ({
  listProcessesForLcaAnalysis: (...a: unknown[]) => mocks.listProcessesForLcaAnalysis(...a),
}));

vi.mock('@/features/datasets/shared/datasetOptions', async (orig) => ({
  ...(await orig<typeof import('@/features/datasets/shared/datasetOptions')>()),
  loadClassificationTaxonomy: (...a: unknown[]) => mocks.loadClassificationTaxonomy(...a),
}));

vi.mock('@/services/teams/api', () => ({
  getTeams: (...a: unknown[]) => mocks.getTeams(...a),
}));

vi.mock('@/services/dataProducts', () => ({
  queryPublishedLciaResults: (...a: unknown[]) => mocks.queryPublishedLciaResults(...a),
  queryExactPublishedLciaResults: (...a: unknown[]) => mocks.queryExactPublishedLciaResults(...a),
}));

vi.mock('@/services/lca', async (orig) => {
  const actual = await orig<typeof import('@/services/lca')>();
  return {
    ...actual,
    queryLcaResults: (...a: unknown[]) => mocks.queryLcaResults(...a),
    submitLcaContributionPath: (...a: unknown[]) => mocks.submitLcaContributionPath(...a),
    pollLcaJobUntilTerminal: (...a: unknown[]) => mocks.pollLcaJobUntilTerminal(...a),
    getLcaContributionPathResult: (...a: unknown[]) => mocks.getLcaContributionPathResult(...a),
  };
});

vi.mock('@/pages/Processes/Components/lcaAnalysisShared', async (orig) => {
  const actual = await orig<typeof import('@/pages/Processes/Components/lcaAnalysisShared')>();
  return {
    ...actual,
    loadImpactOptions: (...a: unknown[]) => mocks.loadImpactOptions(...a),
    getLcaMethodMetaMap: (...a: unknown[]) => mocks.getLcaMethodMetaMap(...a),
  };
});

function wrap() {
  return render(
    <MemoryRouter initialEntries={['/mydata/processes/analysis']}>
      <AppIntlProvider>
        <ProcessAnalysisPage />
      </AppIntlProvider>
    </MemoryRouter>,
  );
}

const sampleProcesses = [
  {
    key: 'p1:01.00.000',
    id: 'p1',
    version: '01.00.000',
    name: 'Electricity Generation Very Long Process Name Exceeding Limit',
    classification: 'Energy',
    location: 'CN',
    referenceYear: '2024',
    typeOfDataSet: 'Unit process, single operation',
    teamId: 'team-1',
    modelId: '',
    lang: 'en',
    generalComment: '',
    modifiedAt: new Date(),
  },
  {
    key: 'p2:01.00.000',
    id: 'p2',
    version: '01.00.000',
    name: 'Steel Rolling',
    classification: 'Metals',
    location: '',
    referenceYear: '2024',
    typeOfDataSet: 'LCI result',
    teamId: '',
    modelId: '',
    lang: 'en',
    generalComment: '',
    modifiedAt: new Date(),
  },
];

const sampleContributionPayload = {
  version: 1,
  format: 'contribution-path:v1',
  snapshot_id: 'snap-1',
  job_id: 'job-1',
  process_id: 'p1',
  impact_id: 'imp-1',
  amount: 1,
  options: { max_depth: 4, top_k_children: 5, cutoff_share: 0.01, max_nodes: 80 },
  summary: {
    total_impact: 100,
    unit: 'kg CO2 eq',
    coverage_ratio: 0.92,
    expanded_node_count: 2,
    truncated_node_count: 0,
    computed_at: '2026-01-01T00:00:00Z',
  },
  root: { process_id: 'p1', label: 'Electricity' },
  impact: { impact_id: 'imp-1', label: 'Climate change', unit: 'kg CO2 eq' },
  meta: { source: 'solver', snapshot_index_version: 1 },
  process_contributions: [
    {
      process_id: 'p1',
      process_index: 0,
      label: 'Electricity',
      direct_impact: 60,
      share_of_total: 0.6,
      is_root: true,
      depth_min: 0,
    },
    {
      process_id: 'p2',
      process_index: 1,
      label: 'Steel',
      direct_impact: 40,
      share_of_total: 0.4,
      is_root: false,
      depth_min: 1,
    },
  ],
  branches: [
    {
      rank: 1,
      path_process_ids: ['p1', 'p2'],
      path_labels: ['Electricity', 'Steel'],
      path_score: 40,
      terminal_reason: 'leaf',
    },
  ],
  links: [
    {
      source_process_id: 'p1',
      target_process_id: 'p2',
      source_label: 'Electricity',
      target_label: 'Steel',
      depth_from_root: 1,
      cycle_cut: false,
      direct_impact: 40,
      share_of_total: 0.4,
    },
  ],
};

function exactImpactResponse(
  processId: string,
  value = 12,
  impactId = 'imp-1',
  snapshotId = 'snapshot',
  resultId = 'result',
) {
  return {
    mode: 'process_all_impacts',
    source: 'all_unit',
    snapshot_id: snapshotId,
    result_id: resultId,
    data: {
      process_id: processId,
      values: [{ impact_id: impactId, impact_version: '01.00.000', unit: 'kg CO2 eq', value }],
    },
    meta: { computed_at: '2026-12-12', calculation_evidence: serviceEvidence },
  };
}
function mockExactQueries(impactId = 'imp-1', snapshotId = 'snapshot', resultId = 'result') {
  mocks.queryLcaResults.mockImplementation(async (request: any) =>
    exactImpactResponse(
      request.process_id,
      request.process_id === 'p1' ? 12 : 3,
      impactId,
      snapshotId,
      resultId,
    ),
  );
}

describe('ProcessAnalysisPage (pure React Recharts)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.loadClassificationTaxonomy.mockResolvedValue([
      { id: 'A', value: 'A', label: 'Agriculture' },
    ]);
    mocks.listProcessesForLcaAnalysis.mockResolvedValue({
      data: sampleProcesses,
      total: 140,
      success: true,
    });
    mocks.loadImpactOptions.mockResolvedValue([
      { value: 'imp-1', label: 'Climate change', unit: 'kg CO2 eq' },
      { value: 'imp-no-unit', label: 'No Unit Impact', unit: '' },
    ]);
    mocks.getLcaMethodMetaMap.mockResolvedValue(new Map());
    mocks.getTeams.mockResolvedValue({
      data: [
        { id: 'team-1', json: { title: [{ '@xml:lang': 'en', '#text': 'Grid Team' }] } },
        { id: 'team-2', json: {} },
        { json: {} },
      ],
    });
  });

  it('shows source drift after a numerical solver response omits its evidence', async () => {
    const user = userEvent.setup();
    mocks.queryLcaResults.mockResolvedValueOnce({
      data: {
        values: [
          { impact_id: 'imp-1', impact_name: 'Climate change', unit: 'kg CO2 eq', value: 0 },
        ],
      },
    });
    wrap();
    await screen.findByRole('checkbox', { name: /Select Electricity/ });
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /method source could not be verified/i,
    );
    expect(screen.getByRole('button', { name: 'Download evidence JSON' })).toBeInTheDocument();
  });

  it('runs Profile, Compare, Grouped, and Contribution Path analyses with Recharts visualizations', async () => {
    const user = userEvent.setup();
    wrap();

    await waitFor(() =>
      expect(
        screen.getByText('Electricity Generation Very Long Process Name Exceeding Limit'),
      ).toBeInTheDocument(),
    );

    // Back button
    await user.click(screen.getByRole('button', { name: /Back to processes/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/mydata/processes');

    // Pagination + search + refresh + select all / clear / single checkbox
    await user.click(screen.getByRole('button', { name: /Next page/i }));
    await user.click(screen.getByRole('button', { name: /Previous page/i }));
    await user.click(screen.getByRole('button', { name: /Refresh options/i }));
    await user.click(screen.getByRole('button', { name: /Clear selection/i }));
    await user.click(screen.getByRole('button', { name: /Select all visible/i }));
    const checkbox = screen.getByRole('checkbox', { name: /Select Steel Rolling/i });
    await user.click(checkbox);
    await user.click(checkbox);

    // 1. Profile tab (solver with missing values array + solver success)
    mocks.queryLcaResults.mockResolvedValueOnce({ data: {}, meta: {} }).mockResolvedValueOnce({
      data: {
        values: [
          { impact_id: 'imp-1', impact_name: 'Climate change', unit: 'kg CO2 eq', value: 25 },
          { impact_id: 'imp-2', impact_name: 'Carbon Credit', unit: 'kg CO2 eq', value: -5 },
        ],
      },
      meta: { calculation_evidence: serviceEvidence },
    });
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    await waitFor(() => expect(mocks.queryLcaResults).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    expect(await screen.findByRole('row', { name: /Carbon Credit/ })).toHaveTextContent('-5');
    expect(screen.getByRole('button', { name: 'Download evidence JSON' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
    expect(screen.queryByText('Largest positive category')).not.toBeInTheDocument();
    mocks.queryLcaResults.mockResolvedValueOnce({
      data: { values: [{ impact_id: 'imp-1', value: null }] },
    });
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    expect(await screen.findByText('Failed to load the LCIA profile.')).toBeInTheDocument();
    expect(screen.queryByText('Carbon Credit')).not.toBeInTheDocument();
    expect(screen.queryByTestId('analysis-query-evidence')).not.toBeInTheDocument();

    // 2. Compare tab (solver missing values fallback + solver success without unit)
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('combobox', { name: 'Impact category' }));
    await user.click(await screen.findByRole('option', { name: /No Unit Impact/i }));
    mocks.queryLcaResults.mockResolvedValueOnce({ data: {}, meta: {} });
    mockExactQueries('imp-no-unit');
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() =>
      expect(screen.getByText(/Failed to run impact analysis/)).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() => expect(mocks.queryLcaResults).toHaveBeenCalledTimes(6));
    expect(await screen.findByTestId('compare-impact-bars')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download evidence JSON' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // 3. Grouped tab binds the same exact result across every selected process.
    await user.click(screen.getByRole('tab', { name: /Grouped results/i }));
    await user.click(screen.getByRole('combobox', { name: 'Group by' }));
    await user.click(await screen.findByRole('option', { name: /Team/i }));
    mockExactQueries('imp-no-unit');
    mocks.queryLcaResults.mockImplementationOnce(async ({ process_id }) => ({
      ...exactImpactResponse(process_id, 12, 'imp-no-unit'),
      meta: { computed_at: '2026-12-12' },
    }));
    await user.click(screen.getByRole('button', { name: /Run grouped analysis/i }));
    expect(await screen.findByTestId('grouped-impact-bars')).toHaveTextContent('Grid Team');
    expect(screen.getByRole('alert')).toHaveTextContent(/method source could not be verified/i);

    // 4. Contribution path tab (cache_hit -> Recharts Sankey + BarChart + branches; also non-numeric fallback options)
    await user.click(screen.getByRole('tab', { name: /Contribution path/i }));
    fireEvent.change(screen.getByLabelText(/Demand amount/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Max depth/i), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText(/Top-K children/i), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText(/Cutoff share/i), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText(/Max nodes/i), { target: { value: 'bad' } });
    const submit = screen.getByRole('button', { name: /Run contribution path analysis/i });
    const field = (label: RegExp, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    for (const [label, value] of [
      [/Max depth/i, '4'],
      [/Top-K children/i, '5'],
      [/Max nodes/i, '80'],
      [/Cutoff share/i, ''],
      [/Cutoff share/i, '-1'],
      [/Cutoff share/i, '1.1'],
      [/Cutoff share/i, '0'],
    ] as const) {
      await user.click(submit);
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The cutoff share must be between 0 and 1',
      );
      expect(mocks.submitLcaContributionPath).not.toHaveBeenCalled();
      field(label, value);
    }

    mocks.submitLcaContributionPath.mockResolvedValueOnce({
      mode: 'cache_hit',
      snapshot_id: 'snap-1',
      cache_key: 'k1',
      result_id: 'res-1',
    });
    mocks.getLcaContributionPathResult.mockResolvedValueOnce({
      result_id: 'res-1',
      data: {
        ...sampleContributionPayload,
        summary: { ...sampleContributionPayload.summary, unit: '' },
        impact: { ...sampleContributionPayload.impact, unit: '' },
      },
    });
    await user.click(screen.getByRole('button', { name: /Run contribution path analysis/i }));
    await waitFor(() => expect(screen.getByTestId('recharts-sankey-chart')).toBeInTheDocument());
    expect(screen.getByTestId('mock-sankey')).toHaveAttribute('data-links', '1');
    expect(mocks.submitLcaContributionPath).toHaveBeenCalledWith(
      expect.objectContaining({ options: expect.objectContaining({ cutoff_share: 0 }) }),
    );
  });

  it('handles open_data published mode, empty/validation states, polling states, and errors', async () => {
    const user = userEvent.setup();
    mocks.getTeams.mockResolvedValueOnce({});
    wrap();
    await waitFor(() => expect(mocks.listProcessesForLcaAnalysis).toHaveBeenCalled());

    // Switch data scope to open_data (uses published results API)
    await user.click(screen.getByRole('combobox', { name: 'Data scope' }));
    await user.click(await screen.findByRole('option', { name: /Open data/i }));

    const process = { processId: 'p1', processVersion: '01.00.000' };
    const zero = { impact_id: 'imp-1', impact_name: 'Frozen GWP', unit: 'unknown', value: 0 };
    const valid = {
      process,
      publication: { id: 'pub' },
      package: { id: 'pkg', snapshotId: 'snap' },
      rowCount: 1,
      values: [zero],
    };
    mocks.queryPublishedLciaResults
      .mockResolvedValueOnce({ data: valid, error: null })
      .mockResolvedValueOnce({ data: { ...valid, rowCount: 0, values: [] }, error: null })
      .mockResolvedValueOnce({
        data: { ...valid, process: { ...process, processVersion: '02.00.000' } },
        error: null,
      })
      .mockResolvedValueOnce({ data: { ...valid, values: null }, error: null })
      .mockResolvedValueOnce({ data: { ...valid, rowCount: 2 }, error: null })
      .mockResolvedValueOnce({
        data: { ...valid, values: [{ ...zero, value: null }] },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: { message: 'pub profile err' } });

    const loadProfile = screen.getByRole('button', { name: /Load LCIA profile/i });
    await user.click(loadProfile);
    expect(await screen.findByRole('row', { name: /Frozen GWP/ })).toHaveTextContent('0');
    expect(screen.getByText(/does not specify the method version or unit/)).toBeInTheDocument();
    expect(screen.queryByText(/No LCIA results available/)).not.toBeInTheDocument();
    expect(screen.queryByText('unknown')).not.toBeInTheDocument();
    expect(screen.getByTestId('analysis-query-evidence')).toHaveTextContent('snap');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Download evidence JSON' }),
    ).not.toBeInTheDocument();
    expect(mocks.getLcaMethodMetaMap).not.toHaveBeenCalled();

    await user.click(loadProfile);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The current publication lacks results',
    );
    expect(screen.queryByText('Frozen GWP')).not.toBeInTheDocument();
    expect(screen.queryByText('Impact categories')).not.toBeInTheDocument();
    expect(screen.queryByTestId('analysis-query-evidence')).not.toBeInTheDocument();

    for (let i = 0; i < 5; i++) {
      await user.click(loadProfile);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Published results could not be loaded. Please retry.',
      );
    }
    expect(screen.queryByText('pub profile err')).not.toBeInTheDocument();

    // Published compare success & error
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    const published = {
      mode: 'processes_one_impact_exact',
      impact_id: 'imp-1',
      package: { id: 'pkg', snapshotId: 'snap' },
      publication: { id: 'pub' },
      rowCount: 2,
      values: sampleProcesses.map(({ id, version }, i) => ({
        id,
        version,
        status: 'available',
        unit: 'kg CO2 eq',
        value: i ? 0 : 5,
      })),
    };
    mocks.queryExactPublishedLciaResults
      .mockResolvedValueOnce({ data: published, error: null })
      .mockResolvedValueOnce({
        data: {
          ...published,
          values: published.values.map((row) => ({ ...row, status: 'missing', value: null })),
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: { message: 'pub compare err' } });
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() => expect(screen.getByTestId('compare-impact-bars')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The current publication lacks results',
    );
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Published results could not be loaded. Please retry.',
    );
    expect(screen.queryByText('pub compare err')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove unavailable selections' }),
    ).not.toBeInTheDocument();

    // Clear selection -> compare & grouped validation errors
    await user.click(screen.getByRole('button', { name: /Clear selection/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    expect(screen.getByText(/Please select at least one process/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Grouped results/i }));
    await user.click(screen.getByRole('button', { name: /Run grouped analysis/i }));
    expect(screen.getByText(/Please select at least one process/i)).toBeInTheDocument();

    // Grouped error via LcaFunctionInvokeError (with empty message -> fallback)
    await user.click(screen.getByRole('button', { name: /Select all visible/i }));
    mocks.queryExactPublishedLciaResults.mockRejectedValueOnce(new LcaFunctionInvokeError(''));
    await user.click(screen.getByRole('button', { name: /Run grouped analysis/i }));
    await waitFor(() =>
      expect(screen.getByText(/Failed to run grouped analysis/i)).toBeInTheDocument(),
    );

    // Path tab: amount validation, snapshot_building, queued -> failed, queued -> missing result, invalid payload, empty links, thrown error
    await user.click(screen.getByRole('tab', { name: /Contribution path/i }));
    fireEvent.change(screen.getByLabelText(/Demand amount/i), { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: /Run contribution path analysis/i }));
    expect(screen.getByText(/Please enter a non-zero amount/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Demand amount/i), { target: { value: '1' } });
    mocks.submitLcaContributionPath
      .mockResolvedValueOnce({
        mode: 'snapshot_building',
        build_job_id: 'b1',
        build_snapshot_id: 's1',
        snapshot_id: 's1',
      })
      .mockResolvedValueOnce({
        mode: 'queued',
        job_id: 'j-fail',
        snapshot_id: 's1',
        cache_key: 'c1',
      })
      .mockResolvedValueOnce({
        mode: 'queued',
        job_id: 'j-nores',
        snapshot_id: 's1',
        cache_key: 'c2',
      })
      .mockResolvedValueOnce({
        mode: 'queued',
        job_id: 'j-bad',
        snapshot_id: 's1',
        cache_key: 'c3',
      })
      .mockResolvedValueOnce({
        mode: 'cache_hit',
        result_id: 'r-empty',
        snapshot_id: 's1',
        cache_key: 'c4',
      })
      .mockRejectedValueOnce('unexpected throw');

    mocks.pollLcaJobUntilTerminal
      .mockResolvedValueOnce({ status: 'failed', result: null })
      .mockResolvedValueOnce({ status: 'completed', result: null })
      .mockResolvedValueOnce({ status: 'completed', result: { result_id: 'r-bad' } });

    mocks.getLcaContributionPathResult
      .mockResolvedValueOnce({ result_id: 'r-bad', data: null })
      .mockResolvedValueOnce({
        result_id: 'r-empty',
        data: { ...sampleContributionPayload, links: [], branches: [], process_contributions: [] },
      });

    const runPathBtn = screen.getByRole('button', { name: /Run contribution path analysis/i });
    await user.click(runPathBtn);
    await waitFor(() => expect(screen.getByText(/b1/)).toBeInTheDocument());

    await user.click(runPathBtn);
    await waitFor(() =>
      expect(screen.getByText(/Contribution path analysis failed/i)).toBeInTheDocument(),
    );

    await user.click(runPathBtn);
    await waitFor(() => expect(screen.getByText(/finished without a result/i)).toBeInTheDocument());

    await user.click(runPathBtn);
    await waitFor(() =>
      expect(screen.getByText(/Unexpected contribution path payload/i)).toBeInTheDocument(),
    );

    await user.click(runPathBtn);
    await waitFor(() =>
      expect(screen.getByText(/No traversed links are available for Sankey/i)).toBeInTheDocument(),
    );

    await user.click(runPathBtn);
    await waitFor(() =>
      expect(screen.getByText(/Failed to run contribution path analysis/i)).toBeInTheDocument(),
    );
  });

  it('distinguishes loading and errors from an empty candidate page', async () => {
    let fail!: (value: unknown) => void;
    mocks.listProcessesForLcaAnalysis.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          fail = resolve;
        }),
    );
    wrap();
    expect(await screen.findByText('Loading processes…')).toBeVisible();
    expect(screen.queryByText('0 matches')).not.toBeInTheDocument();
    expect(screen.queryByText(/No processes are available/)).not.toBeInTheDocument();
    fail({ success: false, data: [], total: 0 });
    expect(await screen.findByText(/Failed to load processes/)).toBeVisible();
    expect(screen.queryByText(/No processes are available/)).not.toBeInTheDocument();
    expect(screen.queryByText('Loading processes…')).not.toBeInTheDocument();
  });
  it.each([
    ['SNAPSHOT_BUILD_FAILED', 'The calculation snapshot failed to build'],
    ['all_unit_result_queued', 'The calculation is queued'],
    ['process_version_not_in_snapshot', 'The snapshot lacks the selected process version'],
    ['snapshot_build_queued', 'Snapshot build is still running'],
    ['snapshot_not_ready', 'No snapshot is ready'],
    ['no_ready_snapshot', 'No snapshot is ready'],
    ['snapshot_stale_rebuild_required', 'is stale'],
    ['snapshot_index_fetch_failed', 'Failed to run impact analysis'],
  ])('reports %s without exposing raw backend details', async (code, message) => {
    const user = userEvent.setup();
    mocks.queryLcaResults.mockRejectedValueOnce(
      new LcaFunctionInvokeError('private backend detail', { status: 409, body: { error: code } }),
    );
    wrap();
    await screen.findByRole('checkbox', { name: /Select Electricity/ });
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    const pending = code.endsWith('_queued');
    expect(await screen.findByRole(pending ? 'status' : 'alert')).toHaveTextContent(message);
    const taskCenter = screen.queryByRole('button', { name: 'Task Center' });
    const canInspect = pending || code === 'SNAPSHOT_BUILD_FAILED';
    expect(Boolean(taskCenter)).toBe(canInspect);
    const opened = vi.fn();
    const stop = subscribeLcaTaskCenterOpenRequests(opened);
    try {
      if (taskCenter) await user.click(taskCenter);
    } finally {
      stop();
    }
    expect(opened).toHaveBeenCalledTimes(Number(canInspect));
    expect(mocks.queryLcaResults).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/private backend detail/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('analysis-query-evidence')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run analysis/i })).toBeEnabled();
  });

  it('handles empty process list, failed loads, and missing impact category validations', async () => {
    const user = userEvent.setup();
    mocks.loadImpactOptions.mockRejectedValueOnce(new Error('no impacts'));
    mocks.getTeams.mockRejectedValueOnce(new Error('no teams'));
    mocks.listProcessesForLcaAnalysis
      .mockResolvedValueOnce({ data: [], total: 0, success: true })
      .mockResolvedValueOnce({ data: sampleProcesses, total: undefined, success: true })
      .mockResolvedValueOnce({ data: [], total: 0, success: false })
      .mockRejectedValueOnce(new Error('load crash'));

    wrap();
    await waitFor(() =>
      expect(
        screen.getByText(/No processes are available for the selected data scope/i),
      ).toBeInTheDocument(),
    );

    // Profile with no process selected
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    expect(screen.getByText(/Please select a process/i)).toBeInTheDocument();

    // Compare & Grouped with no impact selected
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    expect(screen.getByText(/Please select an impact category/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Grouped results/i }));
    await user.click(screen.getByRole('button', { name: /Run grouped analysis/i }));
    expect(screen.getByText(/Please select an impact category/i)).toBeInTheDocument();

    // Path with no process selected
    await user.click(screen.getByRole('tab', { name: /Contribution path/i }));
    await user.click(screen.getByRole('button', { name: /Run contribution path analysis/i }));
    expect(screen.getByText(/Please select a process/i)).toBeInTheDocument();

    // Path with process present but NO impact category selected
    await user.click(screen.getByRole('button', { name: /Refresh options/i }));
    await waitFor(() =>
      expect(
        screen.getByText('Electricity Generation Very Long Process Name Exceeding Limit'),
      ).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: /Run contribution path analysis/i }));
    expect(screen.getByText(/Please select an impact category/i)).toBeInTheDocument();

    // Search triggers success=false, then refresh triggers thrown load error
    fireEvent.change(screen.getByPlaceholderText(/Search processes/i), {
      target: { value: 'abc' },
    });
    await waitFor(() => expect(screen.getByText(/Failed to load processes/i)).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: /Refresh options/i }));
    await waitFor(() => expect(mocks.listProcessesForLcaAnalysis).toHaveBeenCalledTimes(4));
  });
  it('disambiguates colliding process names and versions after ranking, including negative values', async () => {
    const user = userEvent.setup();
    const ids = ['1-abcdefgh', '2-abcdefgh', '3-different', '4-abcd'];
    mocks.listProcessesForLcaAnalysis.mockResolvedValue({
      total: 137,
      success: true,
      data: ids.map((id, i) => ({
        ...sampleProcesses[0],
        id,
        name: 'Kiln',
        version: i === 3 ? '02.00.000' : '01.00.000',
      })),
    });
    mocks.queryLcaResults.mockImplementation(async ({ process_id }) =>
      exactImpactResponse(process_id, ids.indexOf(process_id) === 1 ? -9 : 1),
    );
    wrap();
    await screen.findByText('137 matches');
    expect(screen.getByText('4 selected across pages')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'Select Kiln (01.00.000 · 2-abcdefgh)' }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Select Kiln (01.00.000 · ifferent)' }),
    ).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select Kiln (02.00.000)' })).toBeChecked();
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    const first = await screen.findByRole('button', {
      name: 'Copy ID · Kiln · 01.00.000 · 2-abcdefgh',
    });
    const summary = document.querySelector('[data-slot=compare-summary]');
    expect(summary).toHaveFocus();
    expect(summary).toHaveTextContent('Kiln · 01.00.000 · 2-abcdefgh');
    expect(
      screen.getByRole('button', { name: 'Copy ID · Kiln · 01.00.000 · ifferent' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy ID · Kiln · 02.00.000' })).toBeInTheDocument();
    await user.click(first);
    expect(await navigator.clipboard.readText()).toBe('2-abcdefgh');
    expect(mocks.copied).toHaveBeenCalled();
    const write = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockRejectedValueOnce(new Error('denied'));
    await user.click(first);
    expect(mocks.copyError).toHaveBeenCalled();
    write.mockRestore();
    await user.click(screen.getByRole('button', { name: 'View results' }));
    expect(summary).toHaveFocus();
    await user.click(screen.getByText('Calculation details'));
    expect(screen.getByTestId('analysis-query-evidence')).toHaveTextContent('snapshot');
  });

  it('distinguishes same-version options and avoids attributing an all-zero total to a process', async () => {
    const user = userEvent.setup();
    mocks.listProcessesForLcaAnalysis.mockResolvedValue({
      success: true,
      total: 2,
      data: sampleProcesses.map((item, i) => ({
        ...item,
        id: 'kiln-' + i,
        name: 'Kiln',
        version: '01.00.000',
      })),
    });
    mocks.queryLcaResults.mockImplementation(async ({ process_id }) =>
      exactImpactResponse(process_id, 0),
    );
    wrap();
    await screen.findByRole('checkbox', { name: /kiln-0/ });
    await user.click(screen.getByRole('combobox', { name: 'Process' }));
    expect(await screen.findByRole('option', { name: /kiln-1/ })).toBeVisible();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    const run = screen.getByRole('button', { name: /Run analysis/i });
    await user.click(run);
    expect(await screen.findByTestId('compare-zero')).toHaveTextContent(
      'All selected processes have a value of zero.',
    );
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
    expect(screen.getByText('Top contributor').nextElementSibling).toHaveTextContent('—');
    mocks.queryLcaResults.mockImplementationOnce(async ({ process_id }) => {
      const result = exactImpactResponse(process_id, 1);
      result.data.values[0].unit = 'incompatible';
      return result;
    });
    await user.click(run);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The impact units are missing or inconsistent',
    );
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
  });

  it('retains missing version evidence when the option has no local label', async () => {
    const user = userEvent.setup();
    wrap();
    await screen.findByRole('checkbox', { name: /Select Steel/ });
    await user.click(screen.getByRole('tab', { name: /Impact comparison/ }));
    const spy = vi
      .spyOn(exactQueries, 'queryExactImpactValues')
      .mockRejectedValueOnce(
        new exactQueries.ExactImpactQueryError('UNPUBLISHED', ['removed:01.00.001']),
      );
    try {
      await user.click(screen.getByRole('button', { name: 'Run analysis' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('removed:01.00.001');
    } finally {
      spy.mockRestore();
    }
  });
  it('draws grouped absolute magnitudes even for offsetting or negative impact values', async () => {
    const user = userEvent.setup();
    wrap();
    await screen.findByRole('checkbox', { name: /Select Steel/ });
    await user.click(screen.getByRole('tab', { name: /Grouped results/ }));
    for (const value of [-3, 0]) {
      mocks.queryLcaResults.mockImplementation(async (request: any) =>
        exactImpactResponse(request.process_id, value),
      );
      await user.click(screen.getByRole('button', { name: /Run grouped analysis/ }));
      const chart = await screen.findByTestId('grouped-impact-bars');
      expect(chart).toHaveTextContent('Absolute magnitude');
      expect(chart).toHaveTextContent('Net impact value');
      await waitFor(() =>
        expect(
          chart.querySelector<HTMLElement>('li [aria-hidden=true] > span')!.style.width,
        ).toEqual(value ? '100%' : '0%'),
      );
    }
  });
  it('identifies exact missing revisions and removes them only after confirmation', async () => {
    const user = userEvent.setup();
    wrap();
    await user.click(screen.getByRole('combobox', { name: 'Data scope' }));
    await user.click(await screen.findByRole('option', { name: 'Open data' }));
    await screen.findByRole('checkbox', { name: /Select Steel/ });
    await user.click(screen.getByRole('tab', { name: /Impact comparison/ }));
    mocks.queryExactPublishedLciaResults.mockResolvedValueOnce({
      data: {
        mode: 'processes_one_impact_exact',
        impact_id: 'imp-1',
        publication: { id: 'pub' },
        package: { id: 'pkg', snapshotId: 'snap' },
        rowCount: 2,
        values: sampleProcesses.map(({ id, version }, i) => ({
          id,
          version,
          status: i ? 'missing' : 'available',
          value: i ? null : 0,
          unit: 'kg CO2 eq',
        })),
      },
    });
    await user.click(screen.getByRole('button', { name: 'Run analysis' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Steel Rolling.*01.00.000.*p2/);
    expect(screen.getByRole('checkbox', { name: /Select Steel/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Remove unavailable selections' }));
    expect(screen.getByRole('checkbox', { name: /Select Steel/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Select Electricity/ })).toBeChecked();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps exact selected processes across pages and sends strict solver requests', async () => {
    const user = userEvent.setup();
    mocks.listProcessesForLcaAnalysis.mockImplementation(({ current }: { current: number }) =>
      Promise.resolve({
        success: true,
        total: 140,
        data: [sampleProcesses[current === 1 ? 0 : 1]],
      }),
    );
    mockExactQueries();
    wrap();
    await screen.findByRole('checkbox', { name: /Select Electricity/ });
    await user.click(screen.getByRole('button', { name: /Next page/i }));
    await user.click(await screen.findByRole('checkbox', { name: /Select Steel Rolling/ }));
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() =>
      expect(mocks.queryLcaResults).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'process_all_impacts',
          process_id: 'p1',
          process_version: '01.00.000',
          allow_fallback: false,
        }),
      ),
    );
    expect(mocks.queryLcaResults).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'process_all_impacts',
        process_id: 'p2',
        process_version: '01.00.000',
        snapshot_id: 'snapshot',
        allow_fallback: false,
      }),
    );
    expect(await screen.findByText('15')).toBeInTheDocument();
  });

  it('keeps explicit selection across a search and clearing its keyword, including a deliberate empty set', async () => {
    const user = userEvent.setup();
    mocks.listProcessesForLcaAnalysis.mockImplementation((_params, _lang, _scope, word) =>
      Promise.resolve({
        success: true,
        data: word ? [sampleProcesses[1]] : sampleProcesses,
        total: word ? 1 : sampleProcesses.length,
      }),
    );
    wrap();
    const input = screen.getByPlaceholderText(/Search processes/);
    await screen.findByRole('checkbox', { name: /Select Electricity/ });
    await user.click(screen.getByRole('button', { name: /Clear selection/ }));
    await user.click(screen.getByRole('checkbox', { name: /Select Electricity/ }));
    fireEvent.change(input, { target: { value: 'steel' } });
    await screen.findByText('1 outside this page');
    expect(screen.getByRole('checkbox', { name: /Select Steel Rolling/ })).not.toBeChecked();
    fireEvent.change(input, { target: { value: '' } });
    expect(await screen.findByRole('checkbox', { name: /Select Electricity/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Select Steel Rolling/ })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: /Clear selection/ }));
    fireEvent.change(input, { target: { value: 'steel' } });
    await waitFor(() =>
      expect(
        screen.queryByRole('checkbox', { name: /Select Electricity/ }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('checkbox', { name: /Select Steel Rolling/ })).not.toBeChecked();
  });

  it('invalidates completed and pending comparison values when the impact changes', async () => {
    const user = userEvent.setup();
    let finish!: (value: unknown) => void;
    mocks.queryLcaResults.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    wrap();
    await screen.findByRole('checkbox', { name: /Select Electricity/ });
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await user.click(screen.getByRole('combobox', { name: 'Impact category' }));
    await user.click(await screen.findByRole('option', { name: /No Unit Impact/i }));
    await act(async () => {
      finish({ data: { values: { p1: 12, p2: 3 } }, meta: {} });
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Run analysis/i })).toBeEnabled(),
    );
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
    mockExactQueries('imp-no-unit');
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await screen.findByTestId('compare-impact-bars');
    await user.click(screen.getByRole('combobox', { name: 'Impact category' }));
    await user.click(await screen.findByRole('option', { name: /Climate change/i }));
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
  });
  it('retains separate versions, blocks ambiguous bulk analysis, and uses the exact version for profiles', async () => {
    const user = userEvent.setup();
    mocks.listProcessesForLcaAnalysis.mockResolvedValue({
      success: true,
      total: 2,
      data: [sampleProcesses[0], { ...sampleProcesses[0], version: '02.00.000' }],
    });
    mocks.queryLcaResults.mockResolvedValue({ data: { values: [] }, meta: {} });
    wrap();
    const second = await screen.findByRole('checkbox', { name: /02.00.000/ });
    expect(second).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /01.00.000/ })).toBeChecked();
    await user.click(second);
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    expect(screen.getByText(/Select only one version/)).toBeInTheDocument();
    expect(mocks.queryLcaResults).not.toHaveBeenCalled();
    await user.click(screen.getByRole('tab', { name: /Grouped results/i }));
    await user.click(screen.getByRole('button', { name: /Run grouped analysis/i }));
    expect(screen.getByText(/Select only one version/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Process profile/i }));
    await user.click(screen.getByRole('combobox', { name: 'Process' }));
    await user.click(await screen.findByRole('option', { name: /02.00.000/ }));
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    expect(mocks.queryLcaResults).toHaveBeenCalledWith(
      expect.objectContaining({
        process_id: 'p1',
        process_version: '02.00.000',
        allow_fallback: false,
      }),
    );
  });

  it('forwards classification and page capacity, preserves clear selection on paging, and resets query candidates', async () => {
    const user = userEvent.setup();
    wrap();
    await screen.findByRole('checkbox', { name: /Select Electricity/ });
    await user.click(screen.getByRole('button', { name: /Clear selection/ }));
    await user.click(screen.getByRole('button', { name: /Next page/ }));
    await waitFor(() =>
      expect(mocks.listProcessesForLcaAnalysis).toHaveBeenLastCalledWith(
        expect.objectContaining({ current: 2 }),
        'en',
        'public_plus_owner_draft',
        '',
      ),
    );
    expect(
      screen
        .getAllByRole('checkbox')
        .every((checkbox) => checkbox.getAttribute('data-state') === 'unchecked'),
    ).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Classification' }));
    await user.click(await screen.findByRole('button', { name: 'Agriculture' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(mocks.listProcessesForLcaAnalysis).toHaveBeenLastCalledWith(
        expect.objectContaining({
          current: 1,
          classification: [{ scope: 'classification', code: 'A', path: ['A'] }],
        }),
        'en',
        'public_plus_owner_draft',
        '',
      ),
    );
    await user.click(screen.getByRole('combobox', { name: 'Results per page' }));
    await user.click(await screen.findByRole('option', { name: /^20$/ }));
    expect(mocks.listProcessesForLcaAnalysis).toHaveBeenLastCalledWith(
      expect.objectContaining({ current: 1, pageSize: 20 }),
      'en',
      'public_plus_owner_draft',
      '',
    );
    mocks.listProcessesForLcaAnalysis.mockResolvedValue({
      success: true,
      data: [sampleProcesses[1]],
      total: 1,
    });
    fireEvent.change(screen.getByPlaceholderText(/Search processes/), {
      target: { value: 'steel' },
    });
    await waitFor(() =>
      expect(
        screen.queryByRole('checkbox', { name: /Select Electricity/ }),
      ).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole('combobox', { name: 'Process' }));
    expect(screen.queryByRole('option', { name: /Electricity/ })).not.toBeInTheDocument();
  });

  it.each(['success', 'failure'] as const)(
    'ignores an older process page %s after a new query',
    async (outcome) => {
      const user = userEvent.setup();
      let resolve!: (value: unknown) => void;
      let reject!: (reason: unknown) => void;
      mocks.listProcessesForLcaAnalysis.mockImplementationOnce(
        () =>
          new Promise((yes, no) => {
            resolve = yes;
            reject = no;
          }),
      );
      wrap();
      fireEvent.change(screen.getByPlaceholderText(/Search processes/), {
        target: { value: 'new' },
      });
      await screen.findByRole('checkbox', { name: /Select Electricity/ });
      await act(async () => {
        if (outcome === 'success') resolve({ success: true, data: [], total: 0 });
        else reject(new Error('obsolete'));
      });
      expect(screen.getByRole('checkbox', { name: /Select Electricity/ })).toBeInTheDocument();
      expect(screen.queryByText(/Failed to load processes/)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Clear selection/ }));
    },
  );

  it('ignores metadata and taxonomy requests after unmount', async () => {
    let resolve!: (value: unknown) => void;
    let taxonomy!: (value: unknown) => void;
    mocks.loadImpactOptions.mockImplementationOnce(
      () =>
        new Promise((yes) => {
          resolve = yes;
        }),
    );
    mocks.loadClassificationTaxonomy.mockImplementationOnce(
      () =>
        new Promise((yes) => {
          taxonomy = yes;
        }),
    );
    const view = wrap();
    view.unmount();
    await act(async () => {
      resolve([]);
      taxonomy([]);
    });
  });

  it.each([
    ['profile', 'solver', 'success'],
    ['profile', 'solver', 'failure'],
    ['profile', 'published', 'success'],
    ['profile', 'metadata', 'success'],
    ['profile', 'published', 'failure'],
    ['compare', 'query', 'failure'],
    ['grouped', 'query', 'success'],
    ['grouped', 'query', 'failure'],
    ['path', 'submit', 'success'],
    ['path', 'poll', 'success'],
    ['path', 'result', 'success'],
    ['path', 'submit', 'failure'],
  ])(
    'discards obsolete %s %s %s without restoring results or errors',
    async (kind, stage, outcome) => {
      const user = userEvent.setup();
      let resolve!: (value: any) => void;
      let reject!: (reason: unknown) => void;
      const deferred = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
      });
      mocks.queryLcaResults.mockResolvedValue({
        data: { values: [{ impact_id: 'imp', value: 0 }] },
        meta: {},
      });
      mocks.submitLcaContributionPath.mockResolvedValue({ mode: 'queued', job_id: 'job1' });
      mocks.pollLcaJobUntilTerminal.mockResolvedValue({
        status: 'completed',
        result: { result_id: 'r1' },
      });
      mocks.getLcaContributionPathResult.mockResolvedValue({ data: sampleContributionPayload });
      const held =
        kind === 'path'
          ? stage === 'submit'
            ? mocks.submitLcaContributionPath
            : stage === 'poll'
              ? mocks.pollLcaJobUntilTerminal
              : mocks.getLcaContributionPathResult
          : stage.includes('metadata')
            ? mocks.getLcaMethodMetaMap
            : stage === 'published'
              ? mocks.queryPublishedLciaResults
              : mocks.queryLcaResults;
      held.mockReturnValueOnce(deferred);
      wrap();
      await screen.findByRole('checkbox', { name: /Select Electricity/ });
      if (stage.startsWith('published')) {
        await user.click(screen.getByRole('combobox', { name: 'Data scope' }));
        await user.click(await screen.findByRole('option', { name: /Open data/ }));
        await screen.findByRole('checkbox', { name: /Select Electricity/ });
      }
      const tabs: Record<string, RegExp> = {
        profile: /Process profile/,
        compare: /Impact comparison/,
        grouped: /Grouped results/,
        path: /Contribution path/,
      };
      const buttons: Record<string, RegExp> = {
        profile: /Load LCIA profile/,
        compare: /^Run analysis$/,
        grouped: /Run grouped analysis/,
        path: /Run contribution path analysis/,
      };
      await user.click(screen.getByRole('tab', { name: tabs[kind] }));
      await user.click(screen.getByRole('button', { name: buttons[kind] }));
      await waitFor(() => expect(held).toHaveBeenCalled());
      fireEvent.change(screen.getByPlaceholderText(/Search processes/), {
        target: { value: 'changed' },
      });
      await act(async () => {
        if (outcome === 'failure') reject(new Error('obsolete error'));
        else
          resolve(
            stage.includes('metadata')
              ? new Map()
              : kind === 'path'
                ? stage === 'submit'
                  ? { mode: 'cache_hit', result_id: 'r1' }
                  : stage === 'poll'
                    ? { status: 'completed', result: { result_id: 'r1' } }
                    : { data: sampleContributionPayload }
                : stage === 'published'
                  ? {
                      data: {
                        process: { processId: 'p1', processVersion: '01.00.000' },
                        rowCount: 1,
                        values: [{ impact_id: 'imp', value: 0 }],
                      },
                    }
                  : { data: { values: [] }, meta: {} },
          );
      });
      expect(screen.queryByTestId('analysis-query-evidence')).not.toBeInTheDocument();
      expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
      expect(screen.queryByTestId('grouped-impact-bars')).not.toBeInTheDocument();
      expect(screen.queryByText('obsolete error')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: buttons[kind] })).toBeEnabled();
    },
  );
  it.each(['success', 'failure'] as const)(
    'keeps a new comparison pending when an obsolete request finishes with %s',
    async (outcome) => {
      const user = userEvent.setup();
      let resolveOld!: (value: unknown) => void;
      let rejectOld!: (reason: unknown) => void;
      let resolveNew!: (value: unknown) => void;
      mockExactQueries('imp-no-unit', 'new-snapshot', 'new-result');
      mocks.queryLcaResults
        .mockImplementationOnce(
          () =>
            new Promise((yes, no) => {
              resolveOld = yes;
              rejectOld = no;
            }),
        )
        .mockImplementationOnce(
          () =>
            new Promise((yes) => {
              resolveNew = yes;
            }),
        );
      wrap();
      await screen.findByRole('checkbox', { name: /Select Electricity/ });
      await user.click(screen.getByRole('tab', { name: /Impact comparison/ }));
      await user.click(screen.getByRole('button', { name: /^Run analysis$/ }));
      await user.click(screen.getByRole('combobox', { name: 'Impact category' }));
      await user.click(await screen.findByRole('option', { name: /No Unit Impact/ }));
      await user.click(screen.getByRole('button', { name: /^Run analysis$/ }));
      await act(async () => {
        if (outcome === 'success') resolveOld({ data: { values: { p1: 999 } }, meta: {} });
        else rejectOld(new Error('obsolete failure'));
      });
      expect(screen.getByRole('button', { name: /^Run analysis$/ })).toBeDisabled();
      expect(screen.queryByText('obsolete failure')).not.toBeInTheDocument();
      await act(async () => {
        resolveNew(exactImpactResponse('p1', 12, 'imp-no-unit', 'new-snapshot', 'new-result'));
      });
      expect(screen.getByRole('button', { name: /^Run analysis$/ })).toBeEnabled();
      expect(screen.getByTestId('analysis-query-evidence')).toHaveTextContent('new-snapshot');
      expect(screen.getByTestId('analysis-query-evidence')).toHaveTextContent('new-result');
      expect(screen.getByTestId('analysis-query-evidence')).toHaveTextContent('No Unit Impact');
    },
  );
  it('clears a completed comparison before rerunning and never retains it after a rejected source', async () => {
    const user = userEvent.setup();
    mockExactQueries();
    wrap();
    await screen.findByRole('checkbox', { name: /Select Electricity/ });
    await user.click(screen.getByRole('tab', { name: /Impact comparison/ }));
    await user.click(screen.getByRole('button', { name: /^Run analysis$/ }));
    await screen.findByTestId('compare-impact-bars');
    mocks.queryLcaResults.mockResolvedValueOnce({
      ...exactImpactResponse('p1'),
      source: 'fallback_solve_one',
    });
    await user.click(screen.getByRole('button', { name: /^Run analysis$/ }));
    await screen.findByText(/Failed to run impact analysis/);
    expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
    expect(screen.queryByTestId('analysis-query-evidence')).not.toBeInTheDocument();
  });
  it.each(['compare', 'grouped'] as const)(
    'rejects a completed helper response if the %s UI changed before delivery',
    async (kind) => {
      const user = userEvent.setup();
      let finish!: (value: any) => void;
      const spy = vi.spyOn(exactQueries, 'queryExactImpactValues').mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      try {
        wrap();
        await screen.findByRole('checkbox', { name: /Select Electricity/ });
        await user.click(
          screen.getByRole('tab', {
            name: kind === 'compare' ? /Impact comparison/ : /Grouped results/,
          }),
        );
        await user.click(
          screen.getByRole('button', {
            name: kind === 'compare' ? /^Run analysis$/ : /Run grouped analysis/,
          }),
        );
        fireEvent.change(screen.getByPlaceholderText(/Search processes/), {
          target: { value: 'new inputs' },
        });
        await act(async () =>
          finish({
            values: { p1: 999, p2: 999 },
            unit: 'kg',
            meta: { snapshotId: 'old', resultId: 'old', source: 'all_unit', computedAt: 'old' },
          }),
        );
        expect(screen.queryByTestId('compare-impact-bars')).not.toBeInTheDocument();
        expect(screen.queryByTestId('analysis-query-evidence')).not.toBeInTheDocument();
      } finally {
        spy.mockRestore();
      }
    },
  );
});
