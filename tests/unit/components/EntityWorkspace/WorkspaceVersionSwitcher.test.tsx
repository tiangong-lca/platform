import { WorkspaceVersionSwitcher } from '@/components/EntityWorkspace/WorkspaceVersionSwitcher';
import { getAllVersions } from '@/services/general/api';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { deferred, makeTab, version } from './testUtils';

const nativeComputedStyle = window.getComputedStyle;
beforeEach(() => {
  jest
    .spyOn(window, 'getComputedStyle')
    .mockImplementation((element) => nativeComputedStyle.call(window, element));
});
afterEach(() => jest.restoreAllMocks());
jest.mock('umi', () => require('./testUtils').umiMock);
jest.mock('@/services/general/api', () => ({ getAllVersions: jest.fn() }));
const getVersions = jest.mocked(getAllVersions);
const open = () => fireEvent.click(screen.getByRole('button', { name: `v${version}` }));
beforeEach(() => getVersions.mockReset());
afterEach(() => {
  cleanup();
});

it.each([
  undefined,
  { success: false, data: [] },
  { error: 'denied', data: [] },
  { success: true, data: null },
])('reports malformed or failed version responses: %j', async (result) => {
  getVersions.mockResolvedValue(result as any);
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <WorkspaceVersionSwitcher tab={makeTab({ dataSource: 'my' })} />
    </ConfigProvider>,
  );
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'component.entityWorkspace.versionLoadFailed',
  );
  expect(screen.getByRole('button', { name: /versionCreate/ })).toBeDisabled();
});

it('ignores invalid rows and displays valid, missing and invalid dates inside the owning dialog', async () => {
  getVersions.mockResolvedValue({
    success: true,
    data: [
      null,
      { version: 7 },
      { version: '' },
      { version: '02.00.000', stateCode: 100, modifiedAt: '2026-12-01T12:00:00Z' },
      { version: '03.00.000', stateCode: 200, createdAt: 'invalid date' },
      { version, stateCode: 20 },
    ],
  } as any);
  const { container } = render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <div role='dialog'>
        <WorkspaceVersionSwitcher tab={makeTab({ dataSource: 'tg', canEdit: false })} />
      </div>
    </ConfigProvider>,
  );
  open();
  await waitFor(() => expect(screen.getByText('02.00.000')).toBeVisible());
  expect(screen.getByText('12/1/2026')).toBeVisible();
  expect(screen.queryByText('Invalid Date')).not.toBeInTheDocument();
  expect(container.querySelector('[role="dialog"] .ant-popover')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /versionCreate/ })).not.toBeInTheDocument();
});

it.each(['resolve', 'reject'] as const)(
  'ignores a fallback request that settles after unmount: %s',
  async (settlement) => {
    const fallback = deferred<any>();
    getVersions.mockResolvedValueOnce(undefined as any).mockReturnValueOnce(fallback.promise);
    const view = render(<WorkspaceVersionSwitcher tab={makeTab()} />);
    open();
    await act(async () => {});
    expect(getVersions).toHaveBeenCalledTimes(2);
    expect(getVersions.mock.calls[1][6]).toBe('tg');
    view.unmount();
    await act(async () => {
      if (settlement === 'resolve') fallback.resolve({ success: true, data: [] });
      else fallback.reject(new Error('request cancelled'));
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  },
);
