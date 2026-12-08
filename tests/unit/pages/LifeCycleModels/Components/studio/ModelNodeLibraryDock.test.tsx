import ModelNodeLibraryDock from '@/pages/LifeCycleModels/Components/studio/ModelNodeLibraryDock';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import {
  getConnectableProcessesTable,
  getProcessTableAll,
  getProcessTablePgroongaSearch,
  process_hybrid_search,
} from '@/services/processes/api';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfigProvider } from 'antd';

const mockMessages = jest.requireActual('@/locales/en-US/component').default;
jest.mock('umi', () => ({
  useIntl: () => ({ formatMessage: ({ id }: any) => mockMessages[id] ?? id }),
}));
jest.mock('@/services/processes/api', () => ({
  getProcessTableAll: jest.fn(),
  getProcessTablePgroongaSearch: jest.fn(),
  process_hybrid_search: jest.fn(),
  getConnectableProcessesTable: jest.fn(),
}));
jest.mock('@/components/DatasetClassificationFilter', () => ({
  __esModule: true,
  default: ({ onChange }: any) => (
    <button
      type='button'
      onClick={() => onChange([{ scope: 'classification', code: 'A', path: ['A'] }])}
    >
      Classification
    </button>
  ),
}));
const version = '01.00.000';
const lang = CANONICAL_CONTENT_LANGUAGE;
const response = {
  success: true,
  total: 1,
  data: [
    { id: 'process', version, name: 'Steel production', location: 'EU', referenceYear: '2026' },
  ],
};
const props = () => ({
  lang,
  mode: 'browse' as const,
  fromTabKey: 'model-tab',
  onBrowse: jest.fn(),
  onClose: jest.fn(),
  onAddProcess: jest.fn().mockResolvedValue(undefined),
});
beforeEach(() => {
  jest.clearAllMocks();
  workspaceActions.resetWorkspace();
  [
    getProcessTableAll,
    getProcessTablePgroongaSearch,
    process_hybrid_search,
    getConnectableProcessesTable,
  ].forEach((fn) => (fn as jest.Mock).mockResolvedValue(response));
});
afterEach(() => {
  cleanup();
  workspaceActions.resetWorkspace();
});

it('browses processes and adds repeatedly without closing the dock; create opens a workspace draft', async () => {
  const callbacks = props();
  render(
    <ConfigProvider>
      <ModelNodeLibraryDock {...callbacks} />
    </ConfigProvider>,
  );
  await screen.findByText('Steel production');
  expect(getProcessTableAll).toHaveBeenCalledWith(
    { current: 1, pageSize: 12, classification: [] },
    {},
    lang,
    'tg',
    '',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(callbacks.onAddProcess).toHaveBeenCalledTimes(2));
  expect(callbacks.onAddProcess).toHaveBeenCalledWith([{ id: 'process', version }]);
  expect(callbacks.onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('complementary', { name: 'Node library' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Create process' }));
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({ type: 'process', lang, mode: 'create' });
});

it('uses lexical and AI search with the selected scope and classification', async () => {
  render(
    <ConfigProvider>
      <ModelNodeLibraryDock {...props()} />
    </ConfigProvider>,
  );
  await screen.findByText('Steel production');
  fireEvent.click(screen.getByRole('radio', { name: 'Mine' }));
  fireEvent.click(screen.getByRole('button', { name: 'Classification' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Search processes' }), {
    target: { value: 'steel' },
  });
  await waitFor(() =>
    expect(getProcessTablePgroongaSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        classification: [{ scope: 'classification', code: 'A', path: ['A'] }],
      }),
      lang,
      'my',
      'steel',
      {},
      undefined,
      undefined,
      undefined,
      '',
    ),
  );
  fireEvent.click(screen.getByRole('switch'));
  await waitFor(() =>
    expect(process_hybrid_search).toHaveBeenCalledWith(
      expect.any(Object),
      lang,
      'my',
      'steel',
      {},
      undefined,
      undefined,
      '',
    ),
  );
});

it('loads connectable processes for the exact port and version and supports scope switching and add', async () => {
  const callbacks = props();
  render(
    <ConfigProvider>
      <ModelNodeLibraryDock
        {...callbacks}
        mode='connectable'
        port={{ id: 'OUTPUT:flow', version, label: 'Electricity' }}
      />
    </ConfigProvider>,
  );
  await screen.findByText('Steel production');
  expect(screen.getByText('Electricity')).toBeVisible();
  expect(getConnectableProcessesTable).toHaveBeenCalledWith(
    expect.any(Object),
    {},
    lang,
    'tg',
    '',
    'OUTPUT:flow',
    version,
  );
  fireEvent.click(screen.getByRole('radio', { name: 'Team' }));
  await waitFor(() =>
    expect(getConnectableProcessesTable).toHaveBeenLastCalledWith(
      expect.any(Object),
      {},
      lang,
      'te',
      '',
      'OUTPUT:flow',
      version,
    ),
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(callbacks.onAddProcess).toHaveBeenCalledTimes(1));
  expect(callbacks.onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'All processes' }));
  expect(callbacks.onBrowse).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Collapse node library' }));
  expect(callbacks.onClose).toHaveBeenCalledTimes(1);
});

it('discards a stale scope response and recovers after a failed request', async () => {
  let resolveOld!: (value: any) => void;
  (getProcessTableAll as jest.Mock)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    )
    .mockRejectedValueOnce(new Error('offline'));
  render(
    <ConfigProvider>
      <ModelNodeLibraryDock {...props()} />
    </ConfigProvider>,
  );
  fireEvent.click(screen.getByRole('radio', { name: 'Business' }));
  await screen.findByRole('alert');
  await act(async () => resolveOld(response));
  expect(screen.queryByText('Steel production')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('Steel production');
});

it('preserves read-only browsing without add or creation actions', async () => {
  render(
    <ConfigProvider>
      <ModelNodeLibraryDock {...props()} readOnly />
    </ConfigProvider>,
  );
  await screen.findByText('Steel production');
  expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Create process' })).not.toBeInTheDocument();
});
