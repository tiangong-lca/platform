import { WorkspaceCommandPalette } from '@/components/EntityWorkspace/WorkspaceCommandPalette';
import { listRecentEntities, searchEntitiesQuick } from '@/services/workspace/entityCache';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { deferred, makeTab } from './testUtils';

const nativeComputedStyle = window.getComputedStyle;
beforeEach(() => {
  jest
    .spyOn(window, 'getComputedStyle')
    .mockImplementation((element) => nativeComputedStyle.call(window, element));
});
afterEach(() => jest.restoreAllMocks());
jest.mock('umi', () => require('./testUtils').umiMock);
jest.mock('@/services/workspace/entityCache', () => ({
  ...jest.requireActual('@/services/workspace/entityCache'),
  listRecentEntities: jest.fn(() => []),
  searchEntitiesQuick: jest.fn(),
}));
const search = jest.mocked(searchEntitiesQuick);
const recent = jest.mocked(listRecentEntities);
function palette() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <WorkspaceCommandPalette />
    </ConfigProvider>,
  );
}
async function runSearch() {
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
}
beforeEach(() => {
  workspaceActions.resetWorkspace();
  jest.useFakeTimers();
  search.mockReset();
  recent.mockReturnValue([]);
});
afterEach(() => {
  cleanup();
  workspaceActions.resetWorkspace();
  jest.useRealTimers();
});

it('shows successful empty results, failure feedback, and closes with Escape', async () => {
  workspaceActions.setCmdkOpen(true);
  search.mockResolvedValue({ success: true, data: [] });
  palette();
  await runSearch();
  expect(screen.getByText('No datasets found')).toBeVisible();
  expect(screen.getByRole('dialog')).toHaveAccessibleName('Command palette');
  search.mockResolvedValue({ success: false, data: [] });
  fireEvent.change(screen.getByPlaceholderText('Search datasets by name…'), {
    target: { value: 'missing' },
  });
  await runSearch();
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load the dataset. Please retry.');
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', keyCode: 27 });
  expect(getWorkspaceSnapshot().cmdkOpen).toBe(false);
});

it('keeps a matching open tab visible when a successful search has no backend results', async () => {
  workspaceActions.openEntity(makeTab());
  workspaceActions.setCmdkOpen(true);
  search.mockResolvedValue({ success: true, data: [] });
  palette();
  await runSearch();
  expect(screen.getByText('Example process')).toBeVisible();
  expect(screen.queryByText('No datasets found')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open in tab' }));
  expect(getWorkspaceSnapshot().cmdkOpen).toBe(false);
});

it('shows recent items while loading, deduplicates exact tabs, and rejects a response after closing', async () => {
  const pending = deferred<any>();
  workspaceActions.openEntity(makeTab({ lang: 'fr' }));
  workspaceActions.setCmdkOpen(true);
  recent.mockReturnValue([
    { id: 'process-1', version: '01.00.000', name: 'Duplicate tab' },
    { id: 'process-1', version: '02.00.000', name: 'Other version' },
    { id: 'other', version: '01.00.000', name: 'Recent entity' },
  ]);
  search.mockReturnValue(pending.promise);
  const view = palette();
  await runSearch();
  expect(screen.queryByText('Duplicate tab')).not.toBeInTheDocument();
  expect(screen.getByText('Other version')).toBeVisible();
  expect(screen.getByText('Recent entity')).toBeVisible();
  await runSearch();
  expect(search).toHaveBeenCalledWith('process', '', 'fr');
  act(() => workspaceActions.setCmdkOpen(false));
  await act(async () =>
    pending.resolve({ success: true, data: [{ id: 'late', version: '1', name: 'Late entity' }] }),
  );
  act(() => workspaceActions.setCmdkOpen(true));
  expect(screen.queryByText('Late entity')).not.toBeInTheDocument();
  view.unmount();
});
