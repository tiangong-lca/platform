import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  canDataProductManager: true,
  listDatasetDisplay: vi.fn(),
  setDatasetDisplay: vi.fn(),
  getPublishedClimateResults: vi.fn(),
  getILCDClassification: vi.fn(),
  getILCDFlowCategorization: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/app/providers/AuthSessionProvider', () => ({
  useAuthSession: () => ({
    currentUser: { email: 'pm@example.com' },
    access: { canDataProductManager: mocks.canDataProductManager },
    refreshUserInfo: vi.fn(),
    signOut: vi.fn(),
    systemStatus: null,
    maintenanceActive: false,
    initialized: true,
  }),
}));

vi.mock('@/services/datasetDisplay/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/datasetDisplay/api')>();
  return {
    ...actual,
    listDatasetDisplay: (...args: unknown[]) => mocks.listDatasetDisplay(...args),
    setDatasetDisplay: (...args: unknown[]) => mocks.setDatasetDisplay(...args),
  };
});

vi.mock('@/services/dataProducts/publishedClimate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/dataProducts/publishedClimate')>();
  return {
    ...actual,
    getPublishedClimateResults: (...args: unknown[]) => mocks.getPublishedClimateResults(...args),
  };
});

vi.mock('@/services/classifications/api', () => ({
  getILCDClassification: (...args: unknown[]) => mocks.getILCDClassification(...args),
  getILCDFlowCategorization: (...args: unknown[]) => mocks.getILCDFlowCategorization(...args),
}));

vi.mock('@/components/shared/TaxonomyCascader', () => ({
  TaxonomyCascader: ({ value, onChange, placeholder, disabled }: any) => (
    <div data-testid='taxonomy-cascader'>
      <span>{placeholder}</span>
      <span>{value?.labels?.join(' / ')}</span>
      <button
        type='button'
        disabled={disabled}
        onClick={() =>
          onChange({
            ids: ['classification:c1', 'classification:c1-1'],
            values: ['classification:c1', 'classification:c1-1'],
            labels: ['Energy', 'Grid'],
          })
        }
      >
        Pick Classification
      </button>
      <button
        type='button'
        disabled={disabled}
        onClick={() =>
          onChange({
            ids: ['elementary:e1'],
            values: ['elementary:e1'],
            labels: ['Emissions'],
          })
        }
      >
        Pick Elementary
      </button>
      <button
        type='button'
        disabled={disabled}
        onClick={() => onChange({ ids: [], values: [], labels: [] })}
      >
        Clear Classification
      </button>
    </div>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
  },
}));

import { AppIntlProvider, useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  DatasetClassificationPicker,
  formatDatasetKindLabel,
} from '@/features/display/DatasetDisplayControls';
import { DatasetDisplaySettingsPage } from '@/features/display/DatasetDisplaySettingsPage';
import { DisplayedDatasetsPage } from '@/features/display/DisplayedDatasetsPage';

const sampleRows = [
  {
    datasetKind: 'process' as const,
    id: 'p-1',
    version: '01.00.000',
    name: 'Electricity mix',
    location: 'CN',
    referenceYear: 2024,
    typeOfDataSet: 'Unit process, single operation',
    isVisible: true,
  },
  {
    datasetKind: 'process' as const,
    id: 'p-2',
    version: '01.00.000',
    name: 'Missing climate process',
    typeOfDataSet: 'CustomType',
    isVisible: false,
  },
  {
    datasetKind: 'flow' as const,
    id: 'f-1',
    version: '01.00.000',
    name: 'Water',
    typeOfDataSet: 'Product flow',
    isVisible: true,
  },
  {
    datasetKind: 'contact' as const,
    id: 'c-1',
    version: '01.00.000',
    name: 'Lab Contact',
    typeOfDataSet: 'Other',
    isVisible: false,
  },
];

describe('Phase 6B DatasetDisplayControls, DatasetDisplaySettingsPage & DisplayedDatasetsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canDataProductManager = true;
    mocks.listDatasetDisplay.mockResolvedValue({
      data: sampleRows,
      success: true,
      total: 125,
    });
    mocks.setDatasetDisplay.mockResolvedValue({
      inputCount: 1,
      requestedCount: 1,
      changedCount: 1,
      unchangedCount: 0,
      isVisible: true,
    });
    mocks.getPublishedClimateResults.mockResolvedValue(
      new Map([
        ['p-1:01.00.000', { status: 'exact', value: 1.25 }],
        ['p-2:01.00.000', { status: 'missing' }],
      ]),
    );
    mocks.getILCDClassification.mockResolvedValue({
      success: true,
      data: [
        {
          id: 'c1',
          label: 'Energy',
          children: [{ id: 'c1-1', label: 'Grid', children: [] }],
        },
      ],
    });
    mocks.getILCDFlowCategorization.mockResolvedValue({
      success: true,
      data: [{ id: 'e1', label: 'Emissions', children: [] }],
    });
  });

  it('covers formatDatasetKindLabel and DatasetClassificationPicker across flow, fallback, retry, and clear', async () => {
    const user = userEvent.setup();
    const fakeIntl = { formatMessage: (d: any) => d.defaultMessage } as any;
    expect(formatDatasetKindLabel(fakeIntl, 'process')).toBe('Process');
    expect(formatDatasetKindLabel(fakeIntl, 'process', 'Unit process, single operation')).toContain(
      'Process ·',
    );
    expect(formatDatasetKindLabel(fakeIntl, 'flow', 'Product flow')).toContain('Flow ·');
    expect(formatDatasetKindLabel(fakeIntl, 'contact', 'Custom')).toBe('Contact · Custom');

    // Load failure -> Retry -> flow loads both classification and elementary
    mocks.getILCDClassification.mockResolvedValueOnce({ success: false, data: [] });
    const onChange = vi.fn();
    render(
      <AppIntlProvider>
        <DatasetClassificationPicker
          datasetKind='flow'
          lang='en'
          value={[{ scope: 'classification', code: 'unknown-code' }]}
          onChange={onChange}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Failed to load classification.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Pick Classification' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Pick Classification' }));
    expect(onChange).toHaveBeenLastCalledWith([
      { scope: 'classification', code: 'c1-1', path: ['c1', 'c1-1'] },
    ]);

    await user.click(screen.getByRole('button', { name: 'Pick Elementary' }));
    expect(onChange).toHaveBeenLastCalledWith([{ scope: 'elementary', code: 'e1', path: ['e1'] }]);

    await user.click(screen.getByRole('button', { name: 'Clear Classification' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('covers DatasetDisplaySettingsPage access control, filtering, selection, show/hide, and load errors', async () => {
    const user = userEvent.setup();

    // Unauthorized
    mocks.canDataProductManager = false;
    const denied = render(
      <AppIntlProvider>
        <MemoryRouter>
          <DatasetDisplaySettingsPage />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(screen.getByText('403')).toBeInTheDocument();
    denied.unmount();

    // Authorized
    mocks.canDataProductManager = true;
    render(
      <AppIntlProvider>
        <MemoryRouter>
          <DatasetDisplaySettingsPage />
        </MemoryRouter>
      </AppIntlProvider>,
    );

    expect(await screen.findByText('Electricity mix')).toBeInTheDocument();
    expect(
      screen.getAllByText('Displayed', { selector: '[data-slot="badge"]' }).length,
    ).toBeGreaterThanOrEqual(1);

    // Select a row -> Show selected (success) -> select again -> Hide selected (error)
    await user.click(screen.getByLabelText('Select row process:p-1:01.00.000'));
    await user.click(screen.getByRole('button', { name: /Show selected \(1\)/i }));
    await waitFor(() => {
      expect(mocks.setDatasetDisplay).toHaveBeenCalledWith(
        [{ datasetKind: 'process', id: 'p-1', version: '01.00.000' }],
        true,
      );
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });

    await user.click(screen.getByLabelText('Select row process:p-1:01.00.000'));
    mocks.setDatasetDisplay.mockRejectedValueOnce(new Error('fail'));
    await user.click(screen.getByRole('button', { name: /Hide selected \(1\)/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'Failed to update display settings. Please retry.',
      ),
    );

    // Search, Kind filter -> classification picker, Visibility filter, Pagination, Refresh
    fireEvent.change(screen.getByLabelText(/Search/i), { target: { value: 'elec' } });
    await user.click(screen.getByRole('button', { name: /^Search$/i }));
    await waitFor(() =>
      expect(mocks.listDatasetDisplay).toHaveBeenCalledWith(
        expect.objectContaining({ query: 'elec', current: 1 }),
        'en',
        true,
      ),
    );

    await user.click(screen.getByLabelText(/Dataset type/i));
    await user.click(await screen.findByRole('option', { name: /^Process$/i }));
    expect(await screen.findByTestId('taxonomy-cascader')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pick Classification' }));
    await waitFor(() =>
      expect(mocks.listDatasetDisplay).toHaveBeenCalledWith(
        expect.objectContaining({
          datasetKind: 'process',
          classification: [{ scope: 'classification', code: 'c1-1', path: ['c1', 'c1-1'] }],
        }),
        'en',
        true,
      ),
    );

    await user.click(screen.getByLabelText(/Visibility/i));
    await user.click(await screen.findByRole('option', { name: /^Displayed$/i }));
    await user.click(screen.getByLabelText('Next page'));
    await user.click(screen.getByLabelText(/Refresh/i));

    // Load failure via success:false and via rejected promise
    mocks.listDatasetDisplay.mockResolvedValueOnce({ data: [], success: false, total: 0 });
    await user.click(screen.getByLabelText(/Refresh/i));
    expect(await screen.findByText('Failed to load datasets. Please refresh.')).toBeInTheDocument();

    mocks.listDatasetDisplay.mockRejectedValueOnce(new Error('net'));
    await user.click(screen.getByLabelText(/Refresh/i));
    expect(await screen.findByText('Failed to load datasets. Please refresh.')).toBeInTheDocument();
  });

  it('covers DisplayedDatasetsPage climate loading, exact/missing/error states, non-process rows, and stale epochs', async () => {
    const user = userEvent.setup();

    let resolveClimate!: (val: Map<string, any>) => void;
    mocks.getPublishedClimateResults.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveClimate = resolve;
      }),
    );

    render(
      <AppIntlProvider>
        <DisplayedDatasetsPage />
      </AppIntlProvider>,
    );

    expect(await screen.findByText('Electricity mix')).toBeInTheDocument();
    // Loading state renders spinner, then resolves with exact + missing values
    resolveClimate(
      new Map([
        ['p-1:01.00.000', { status: 'exact', value: 42.5 }],
        ['p-2:01.00.000', { status: 'missing' }],
      ]),
    );
    expect(await screen.findByText('42.5')).toBeInTheDocument();
    expect(screen.getByText('Not published')).toBeVisible();

    // Climate fetch error
    mocks.getPublishedClimateResults.mockRejectedValueOnce(new Error('climate err'));
    await user.click(screen.getByLabelText(/Refresh/i));
    expect((await screen.findAllByText('Failed to load')).length).toBeGreaterThanOrEqual(1);

    expect(screen.getByRole('alert')).toHaveTextContent('Published results could not be loaded.');
    expect(screen.getByText('Electricity mix')).toBeInTheDocument();
    mocks.getPublishedClimateResults.mockResolvedValueOnce(
      new Map([['p-1:01.00.000', { status: 'exact', value: 0 }]]),
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('0', { selector: 'td span' })).toBeVisible();
    expect(screen.queryByText('Failed to load')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Search + Kind filter + Classification + Pagination + non-process only list
    fireEvent.change(screen.getByLabelText(/Search/i), { target: { value: 'water' } });
    await user.click(screen.getByRole('button', { name: /^Search$/i }));
    await user.click(screen.getByLabelText(/Dataset type/i));
    await user.click(await screen.findByRole('option', { name: /^Flow$/i }));
    await user.click(await screen.findByRole('button', { name: 'Pick Classification' }));
    await user.click(screen.getByLabelText('Next page'));

    mocks.listDatasetDisplay.mockResolvedValueOnce({
      data: [sampleRows[2]],
      success: true,
      total: 1,
    });
    await user.click(screen.getByLabelText(/Refresh/i));
    expect(await screen.findByText('Water')).toBeInTheDocument();

    // List failure
    mocks.listDatasetDisplay.mockResolvedValueOnce({ data: [], success: false, total: 0 });
    await user.click(screen.getByLabelText(/Refresh/i));
    expect(await screen.findByText('Failed to load datasets. Please refresh.')).toBeInTheDocument();

    // Stale request ignored when newer request finishes first
    let resolveSlow!: (v: any) => void;
    mocks.listDatasetDisplay.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSlow = resolve;
      }),
    );
    await user.click(screen.getByLabelText(/Refresh/i));
    mocks.listDatasetDisplay.mockResolvedValueOnce({
      data: [sampleRows[0]],
      success: true,
      total: 1,
    });
    await user.click(screen.getByLabelText(/Refresh/i));
    resolveSlow({ data: [], success: false, total: 0 });
    expect(await screen.findByText('Electricity mix')).toBeInTheDocument();
  });
  it.each([DatasetDisplaySettingsPage, DisplayedDatasetsPage])(
    'uses 50-row defaults, supports 20/100-row pages and resets page on search',
    async (Page) => {
      const user = userEvent.setup();
      render(
        <AppIntlProvider initialLocale='en-US'>
          <Page />
        </AppIntlProvider>,
      );
      await screen.findByText('Electricity mix');
      expect(mocks.listDatasetDisplay).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 50 }),
        'en',
        Page === DatasetDisplaySettingsPage,
      );
      await user.click(screen.getByLabelText('Next page'));
      await waitFor(() =>
        expect(mocks.listDatasetDisplay).toHaveBeenLastCalledWith(
          expect.objectContaining({ current: 2, pageSize: 50 }),
          'en',
          Page === DatasetDisplaySettingsPage,
        ),
      );
      for (const pageSize of [20, 100]) {
        await user.click(screen.getByRole('combobox', { name: 'Results per page' }));
        await user.click(screen.getByRole('option', { name: `${pageSize} / page` }));
        await waitFor(() =>
          expect(mocks.listDatasetDisplay).toHaveBeenLastCalledWith(
            expect.objectContaining({ current: 1, pageSize }),
            'en',
            Page === DatasetDisplaySettingsPage,
          ),
        );
      }
      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'current');
      await user.click(screen.getByRole('button', { name: 'Search' }));
      await waitFor(() =>
        expect(mocks.listDatasetDisplay).toHaveBeenLastCalledWith(
          expect.objectContaining({ current: 1, query: 'current', pageSize: 100 }),
          'en',
          Page === DatasetDisplaySettingsPage,
        ),
      );
    },
  );

  it.each([DatasetDisplaySettingsPage, DisplayedDatasetsPage])(
    'discards stale successful and rejected list requests when filters change',
    async (Page) => {
      const user = userEvent.setup();
      let resolveOld!: (value: unknown) => void;
      mocks.listDatasetDisplay.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
      );
      const view = render(
        <AppIntlProvider initialLocale='en-US'>
          <Page />
        </AppIntlProvider>,
      );
      await waitFor(() => expect(mocks.listDatasetDisplay).toHaveBeenCalledTimes(1));
      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'current');
      await user.click(screen.getByRole('button', { name: 'Search' }));
      await screen.findByText('Electricity mix');
      await act(async () => resolveOld({ data: [], total: 0, success: false }));
      expect(screen.getByText('Electricity mix')).toBeInTheDocument();
      let rejectOld!: (reason: Error) => void;
      mocks.listDatasetDisplay.mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          rejectOld = reject;
        }),
      );
      await user.click(screen.getByLabelText('Refresh'));
      await user.click(screen.getByLabelText('Refresh'));
      await screen.findByText('Electricity mix');
      await act(async () => rejectOld(new Error('old failure')));
      expect(screen.getByText('Electricity mix')).toBeInTheDocument();
      expect(
        screen.queryByText('Failed to load datasets. Please refresh.'),
      ).not.toBeInTheDocument();
      view.unmount();
    },
  );

  it('shows a recoverable Displayed Datasets list error for transport failures', async () => {
    const user = userEvent.setup();
    mocks.listDatasetDisplay.mockRejectedValueOnce(new Error('offline'));
    render(
      <AppIntlProvider initialLocale='en-US'>
        <DisplayedDatasetsPage />
      </AppIntlProvider>,
    );
    await screen.findByText('Failed to load datasets. Please refresh.');
    await user.click(screen.getByLabelText('Refresh'));
    await screen.findByText('Electricity mix');
  });
  it('clears selected exact versions when the language changes', async () => {
    const user = userEvent.setup();
    let changeLocale!: ReturnType<typeof useAppLocale>['setLocale'];
    function LocaleAccess() {
      changeLocale = useAppLocale().setLocale;
      return null;
    }
    render(
      <AppIntlProvider initialLocale='en-US'>
        <LocaleAccess />
        <DatasetDisplaySettingsPage />
      </AppIntlProvider>,
    );
    await screen.findByText('Electricity mix');
    await user.click(screen.getByRole('checkbox', { name: /process:p-1:01.00.000/ }));
    expect(screen.getByRole('checkbox', { name: /process:p-1:01.00.000/ })).toBeChecked();
    await act(async () => changeLocale('zh-CN'));
    await waitFor(() =>
      expect(mocks.listDatasetDisplay).toHaveBeenLastCalledWith(expect.anything(), 'zh', true),
    );
    await screen.findByText('Electricity mix');
    expect(screen.getByRole('checkbox', { name: /process:p-1:01.00.000/ })).not.toBeChecked();
  });
});
