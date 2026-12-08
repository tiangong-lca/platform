import ModelResultsPanel from '@/pages/LifeCycleModels/Components/studio/ModelResultsPanel';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { getProcessesByIdAndVersion } from '@/services/processes/api';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ConfigProvider } from 'antd';

const mockMessages = {
  ...jest.requireActual('@/locales/en-US/component').default,
  ...jest.requireActual('@/locales/en-US/pages_general').default,
};
jest.mock('umi', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id, defaultMessage }: any) => mockMessages[id] ?? defaultMessage ?? id,
  }),
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
}));
jest.mock('@/pages/LifeCycleModels/Components/studio/ModelResultDetail', () => ({
  __esModule: true,
  default: ({ id, version }: any) => (
    <div data-testid='model-result-detail'>{`${id}:${version}`}</div>
  ),
}));
jest.mock('@/services/processes/api', () => ({ getProcessesByIdAndVersion: jest.fn() }));
const version = '01.00.000';
const lang = CANONICAL_CONTENT_LANGUAGE;
const items = [
  { id: 'main', version, type: 'primary' },
  { id: 'sub', version, type: 'secondary' },
];
const rows = [
  { ...items[0], name: 'Main steel', location: 'EU', referenceYear: '2026' },
  { ...items[1], name: 'Recovered heat' },
];
const props = { items, lang, fromTabKey: 'model-tab' };
beforeEach(() => {
  jest.clearAllMocks();
  workspaceActions.resetWorkspace();
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue({ data: rows, success: true });
});
afterEach(() => {
  cleanup();
  workspaceActions.resetWorkspace();
});

it('loads localized details, groups primary and secondary results and opens workspace Process tabs with modelResult context', async () => {
  render(
    <ConfigProvider>
      <ModelResultsPanel {...props} showPreviousResultNotice authoring />
    </ConfigProvider>,
  );
  await screen.findByText('Main steel');
  expect(getProcessesByIdAndVersion).toHaveBeenCalledWith(
    items.map(({ id, version }) => ({ id, version })),
    lang,
    { keyword: '' },
  );
  expect(screen.getByText('Primary resulting process')).toBeVisible();
  expect(screen.getByText('Secondary resulting process')).toBeVisible();
  expect(screen.getByRole('alert')).toHaveTextContent('Showing the last saved results');
  fireEvent.click(screen.getByRole('button', { name: 'Primary resulting process: Main steel' }));
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({
    type: 'process',
    id: 'main',
    version,
    lang,
    mode: 'view',
    actionFrom: 'modelResult',
  });
  const secondary = screen.getByText('Recovered heat').closest('article')!;
  fireEvent.click(within(secondary).getByRole('button', { name: 'Edit' }));
  expect(getWorkspaceSnapshot().tabs[1]).toMatchObject({
    type: 'process',
    id: 'sub',
    mode: 'edit',
    actionFrom: 'modelResult',
  });
});

it('filters placeholder dashes out of metadata and renders direct inline detail for a single page result', async () => {
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue({
    data: [
      {
        ...items[0],
        name: 'Main steel',
        location: '-',
        referenceYear: '-',
        typeOfDataSet: 'Unit process, single operation',
      },
    ],
    success: true,
  });
  render(
    <ConfigProvider>
      <ModelResultsPanel {...props} items={[items[0]]} variant='page' authoring />
    </ConfigProvider>,
  );
  await screen.findByText('Main steel');
  expect(screen.queryByRole('textbox', { name: 'Search results' })).not.toBeInTheDocument();
  expect(screen.queryByText(/-\s*·\s*-/)).not.toBeInTheDocument();
  expect(await screen.findByTestId('model-result-detail')).toHaveTextContent(`main:${version}`);
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({
    type: 'process',
    id: 'main',
    mode: 'edit',
    actionFrom: 'modelResult',
  });
});

it('switches inline process details in page master-detail mode and opens selected result in a tab', async () => {
  render(
    <ConfigProvider>
      <ModelResultsPanel {...props} variant='page' />
    </ConfigProvider>,
  );
  await screen.findByText('Primary resulting process (1)');
  expect(await screen.findByTestId('model-result-detail')).toHaveTextContent(`main:${version}`);
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole('button', { name: 'Secondary resulting process: Recovered heat' }),
  );
  expect(await screen.findByTestId('model-result-detail')).toHaveTextContent(`sub:${version}`);
  fireEvent.click(screen.getByRole('button', { name: 'Open full process' }));
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({
    type: 'process',
    id: 'sub',
    mode: 'view',
    actionFrom: 'modelResult',
  });
});

it('searches saved results on the server with contentLanguage and hides unmatched references', async () => {
  render(
    <ConfigProvider>
      <ModelResultsPanel {...props} />
    </ConfigProvider>,
  );
  await screen.findByText('Main steel');
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue({ data: [rows[1]], success: true });
  fireEvent.change(screen.getByRole('textbox', { name: 'Search results' }), {
    target: { value: 'heat' },
  });
  await waitFor(() =>
    expect(getProcessesByIdAndVersion).toHaveBeenLastCalledWith(expect.any(Array), lang, {
      keyword: 'heat',
    }),
  );
  await waitFor(() => expect(screen.queryByText('Main steel')).not.toBeInTheDocument());
  expect(screen.getByText('Recovered heat')).toBeVisible();
});

it('shows an empty state without a previous result notice for an unsaved model', async () => {
  render(
    <ConfigProvider>
      <ModelResultsPanel {...props} items={[]} showPreviousResultNotice />
    </ConfigProvider>,
  );
  await screen.findByText('Save and calculate the model to view results.');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('ignores outdated language responses and offers retry after failure', async () => {
  let resolveOld!: (value: any) => void;
  (getProcessesByIdAndVersion as jest.Mock)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    )
    .mockRejectedValueOnce(new Error('offline'));
  const { rerender } = render(
    <ConfigProvider>
      <ModelResultsPanel {...props} />
    </ConfigProvider>,
  );
  rerender(
    <ConfigProvider>
      <ModelResultsPanel {...props} lang='de' />
    </ConfigProvider>,
  );
  await screen.findByRole('alert');
  await act(async () => resolveOld({ data: rows, success: true }));
  expect(screen.queryByText('Main steel')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('Main steel');
  expect(getProcessesByIdAndVersion).toHaveBeenLastCalledWith(expect.any(Array), 'de', {
    keyword: '',
  });
});

it('uses fallback titles, raw types and valid modified dates while filtering dash metadata', async () => {
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue({
    data: [
      {
        ...items[0],
        name: ' — ',
        typeOfDataSet: 'Unlisted type',
        location: ' — ',
        modifiedAt: '2026-01-02T12:00:00Z',
      },
      { ...items[1], name: '-', modifiedAt: 'invalid' },
      { id: 'other', version, modifiedAt: '-' },
    ],
  });
  render(
    <ConfigProvider>
      <ModelResultsPanel
        {...props}
        items={[{ ...items[0], label: 'Fallback' }, items[1], { id: 'other', version }]}
      />
    </ConfigProvider>,
  );
  await screen.findByText('Fallback');
  expect(screen.getByText('Unlisted type · 1/2/2026')).toBeVisible();
  expect(screen.getByText('sub')).toBeVisible();
  expect(screen.getByText('other')).toBeVisible();
});

it.each(['dock', 'page'] as const)(
  'renders empty search groups and restores results in %s mode',
  async (variant) => {
    render(
      <ConfigProvider>
        <ModelResultsPanel {...props} variant={variant} />
      </ConfigProvider>,
    );
    await screen.findByText(variant === 'dock' ? 'Main steel' : 'Primary resulting process (1)');
    (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue(undefined);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search results' }), {
      target: { value: 'missing' },
    });
    await waitFor(() =>
      expect(getProcessesByIdAndVersion).toHaveBeenLastCalledWith(expect.any(Array), lang, {
        keyword: 'missing',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('model-result-detail')).not.toBeInTheDocument(),
    );
    expect(
      await screen.findAllByText('No data', { selector: '.ant-empty-description' }),
    ).toHaveLength(variant === 'page' ? 3 : 2);
  },
);

it('ignores stale failures after an updated result list succeeds', async () => {
  let reject!: (error: Error) => void;
  (getProcessesByIdAndVersion as jest.Mock).mockReturnValueOnce(
    new Promise((_resolve, rejectRequest) => {
      reject = rejectRequest;
    }),
  );
  const { rerender } = render(<ModelResultsPanel {...props} />);
  rerender(<ModelResultsPanel {...props} items={[items[0]]} />);
  await screen.findByText('Main steel');
  await act(async () => reject(new Error('stale')));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Primary resulting process: Main steel' }));
  expect(getWorkspaceSnapshot().tabs[0].mode).toBe('view');
});
