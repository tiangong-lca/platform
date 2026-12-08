import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ProcessAnalysisPage } from '@/features/datasets/processes/ProcessAnalysisPage';
import { LcaFunctionInvokeError } from '@/services/lca';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  listProcessesForLcaAnalysis: vi.fn(),
  loadImpactOptions: vi.fn(),
  getLcaMethodMetaMap: vi.fn(),
  getTeams: vi.fn(),
  queryPublishedLciaResults: vi.fn(),
  queryLcaResults: vi.fn(),
  submitLcaContributionPath: vi.fn(),
  pollLcaJobUntilTerminal: vi.fn(),
  getLcaContributionPathResult: vi.fn(),
}));

vi.mock('react-router', async (orig) => {
  const actual = await orig<typeof import('react-router')>();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => (
    <div data-testid='recharts-container'>{children}</div>
  ),
  BarChart: ({ data, children }: any) => (
    <div data-testid='mock-bar-chart' data-count={data?.length ?? 0}>
      {children}
    </div>
  ),
  Bar: () => <div data-testid='mock-bar' />,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: ({ formatter }: any) => {
    if (typeof formatter === 'function') {
      formatter(12.3);
      formatter(undefined);
    }
    return null;
  },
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

vi.mock('@/services/teams/api', () => ({
  getTeams: (...a: unknown[]) => mocks.getTeams(...a),
}));

vi.mock('@/services/dataProducts', () => ({
  queryPublishedLciaResults: (...a: unknown[]) => mocks.queryPublishedLciaResults(...a),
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

vi.mock('@/services/lciaMethods/evidence', async (orig) => {
  const actual = await orig<typeof import('@/services/lciaMethods/evidence')>();
  return {
    ...actual,
    resolveServiceLciaStatus: () => ({
      status: 'complete',
      evidence: null,
      matrix: null,
      reason: null,
    }),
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

describe('ProcessAnalysisPage (pure React Recharts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listProcessesForLcaAnalysis.mockResolvedValue({
      data: sampleProcesses,
      total: 40,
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
    const checkbox = screen.getByRole('checkbox', { name: /Select process Steel Rolling/i });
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
      meta: { calculation_evidence: { schema_version: 'v2' } },
    });
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    await waitFor(() => expect(mocks.queryLcaResults).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    await waitFor(() => expect(screen.getByTestId('recharts-bar-chart')).toBeInTheDocument());

    // 2. Compare tab (solver missing values fallback + solver success without unit)
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    await user.click(screen.getByRole('combobox', { name: 'Compare impact category' }));
    await user.click(await screen.findByRole('option', { name: /No Unit Impact/i }));
    mocks.queryLcaResults.mockResolvedValueOnce({ data: {}, meta: {} }).mockResolvedValueOnce({
      data: { values: { p1: 30, p2: -10 } },
      meta: {},
    });
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() => expect(screen.getByTestId('mock-bar-chart')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() => expect(mocks.queryLcaResults).toHaveBeenCalledTimes(4));

    // 3. Grouped tab (switch groupBy -> team & run)
    await user.click(screen.getByRole('tab', { name: /Grouped results/i }));
    await user.click(screen.getByRole('combobox', { name: 'Group by' }));
    await user.click(await screen.findByRole('option', { name: /Team/i }));
    mocks.queryLcaResults.mockResolvedValueOnce({
      data: { values: { p1: 30, p2: -10 } },
      meta: {},
    });
    await user.click(screen.getByRole('button', { name: /Run grouped analysis/i }));
    await waitFor(() => expect(screen.getByText('Grid Team')).toBeInTheDocument());

    // 4. Contribution path tab (cache_hit -> Recharts Sankey + BarChart + branches; also non-numeric fallback options)
    await user.click(screen.getByRole('tab', { name: /Contribution path/i }));
    fireEvent.change(screen.getByLabelText(/Demand amount/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Max depth/i), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText(/Top-K children/i), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText(/Cutoff share/i), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText(/Max nodes/i), { target: { value: 'bad' } });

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
  });

  it('handles open_data published mode, empty/validation states, polling states, and errors', async () => {
    const user = userEvent.setup();
    mocks.getTeams.mockResolvedValueOnce({});
    wrap();
    await waitFor(() => expect(mocks.listProcessesForLcaAnalysis).toHaveBeenCalled());

    // Switch data scope to open_data (uses published results API)
    await user.click(screen.getByRole('combobox', { name: 'Data scope' }));
    await user.click(await screen.findByRole('option', { name: /Open data/i }));

    // Published profile: non-array values, success, & error
    mocks.queryPublishedLciaResults
      .mockResolvedValueOnce({ data: {}, error: null })
      .mockResolvedValueOnce({
        data: { values: [{ impact_id: 'imp-1', impact_name: 'GWP', unit: 'kg', value: 12 }] },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: { message: 'pub profile err' } });

    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    await waitFor(() => expect(mocks.queryPublishedLciaResults).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    await waitFor(() => expect(mocks.queryPublishedLciaResults).toHaveBeenCalledTimes(2));

    await user.click(screen.getByRole('button', { name: /Load LCIA profile/i }));
    await waitFor(() => expect(screen.getByText('pub profile err')).toBeInTheDocument());

    // Published compare success & error
    await user.click(screen.getByRole('tab', { name: /Impact comparison/i }));
    mocks.queryPublishedLciaResults
      .mockResolvedValueOnce({ data: { values: { p1: 5 } }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'pub compare err' } });
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() => expect(screen.getByTestId('mock-bar-chart')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    await waitFor(() => expect(screen.getByText('pub compare err')).toBeInTheDocument());

    // Clear selection -> compare & grouped validation errors
    await user.click(screen.getByRole('button', { name: /Clear selection/i }));
    await user.click(screen.getByRole('button', { name: /Run analysis/i }));
    expect(screen.getByText(/Please select at least one process/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Grouped results/i }));
    await user.click(screen.getByRole('button', { name: /Run grouped analysis/i }));
    expect(screen.getByText(/Please select at least one process/i)).toBeInTheDocument();

    // Grouped error via LcaFunctionInvokeError (with empty message -> fallback)
    await user.click(screen.getByRole('button', { name: /Select all visible/i }));
    mocks.queryPublishedLciaResults.mockRejectedValueOnce(new LcaFunctionInvokeError(''));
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
});
