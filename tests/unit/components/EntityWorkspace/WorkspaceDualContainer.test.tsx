import AllVersionsList from '@/components/AllVersions';
import RefsOfNewVersionDrawer from '@/components/RefsOfNewVersionDrawer';
import { WorkspaceHostProvider } from '@/contexts/workspaceHostContext';
import { getAllVersions } from '@/services/general/api';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfigProvider } from 'antd';

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: { defaultMessage?: string; id: string }) => (
    <span>{defaultMessage ?? id}</span>
  ),
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ defaultMessage, id }: { defaultMessage?: string; id: string }) =>
      defaultMessage ?? id,
  }),
  useLocation: () => ({ pathname: '/mydata/processes' }),
}));

jest.mock('@/services/general/api', () => ({
  __esModule: true,
  getAllVersions: jest.fn().mockResolvedValue({ data: [], success: true, total: 0 }),
}));

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  getDataSource: jest.fn(() => 'my'),
  getLang: jest.fn(() => 'en'),
  getLangText: jest.fn((value: any) =>
    Array.isArray(value) ? (value[0]?.['#text'] ?? '') : (value?.['#text'] ?? value ?? ''),
  ),
}));

jest.mock('@ant-design/pro-components', () => ({
  __esModule: true,
  ProTable: ({ dataSource = [], columns = [], request }: any) => {
    if (request) {
      void request({ current: 1, pageSize: 10 }, {});
    }
    return (
      <div data-testid='dual-container-table'>
        {dataSource.map((row: any, rowIdx: number) => (
          <div key={row.key ?? rowIdx}>
            {columns.map((col: any, colIdx: number) => (
              <div key={colIdx}>
                {col.render ? col.render(row[col.dataIndex], row, rowIdx) : row[col.dataIndex]}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  },
}));

type RefVersionItem = import('@/components/RefsOfNewVersionDrawer').RefVersionItem;

const sampleRefs: RefVersionItem[] = [
  {
    key: 'ref-1',
    id: 'contact-1',
    type: 'contactDataSet',
    currentVersion: '01.00.000',
    newVersion: '02.00.000',
    description: [{ '@xml:lang': 'en', '#text': 'Sample Contact' }],
  },
];

describe('Workspace dual Drawer / Modal containers', () => {
  beforeEach(() => {
    workspaceActions.resetWorkspace();
    (getAllVersions as jest.Mock).mockResolvedValue({ data: [], success: true, total: 0 });
  });

  afterEach(() => {
    cleanup();
    workspaceActions.resetWorkspace();
    jest.clearAllMocks();
  });

  it('renders RefsOfNewVersionDrawer as Drawer in classic mode and Modal inside WorkspaceHostProvider', () => {
    const classicView = render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <RefsOfNewVersionDrawer
          open
          dataSource={sampleRefs}
          onCancel={jest.fn()}
          onKeep={jest.fn()}
          onUpdate={jest.fn()}
        />
      </ConfigProvider>,
    );

    expect(document.body.querySelector('.ant-drawer')).toBeInTheDocument();
    expect(document.body.querySelector('.ant-modal')).not.toBeInTheDocument();
    expect(document.body.querySelector('.ant-tag')).not.toBeInTheDocument();
    expect(screen.getByText('01.00.000')).toBeInTheDocument();
    classicView.unmount();

    const workspaceView = render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <WorkspaceHostProvider>
          <RefsOfNewVersionDrawer
            open
            dataSource={sampleRefs}
            onCancel={jest.fn()}
            onKeep={jest.fn()}
            onUpdate={jest.fn()}
          />
        </WorkspaceHostProvider>
      </ConfigProvider>,
    );

    expect(document.body.querySelector('.ant-modal')).toBeInTheDocument();
    expect(document.body.querySelector('.ant-drawer')).not.toBeInTheDocument();
    expect(document.body.querySelector('.ant-tag')).toHaveTextContent('02.00.000');
    workspaceView.unmount();
  });

  it('renders AllVersions as Drawer in classic mode and Modal in workspace mode with auto-close', async () => {
    const classicView = render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <AllVersionsList
          searchTableName='processes'
          searchColume='id'
          id='proc-1'
          columns={[]}
          lang='en'
        />
      </ConfigProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    await waitFor(() => {
      expect(document.body.querySelector('.ant-drawer')).toBeInTheDocument();
    });
    expect(document.body.querySelector('.ant-modal')).not.toBeInTheDocument();
    classicView.unmount();

    const workspaceView = render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <WorkspaceHostProvider>
          <AllVersionsList
            searchTableName='processes'
            searchColume='id'
            id='proc-1'
            columns={[]}
            lang='en'
          />
        </WorkspaceHostProvider>
      </ConfigProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button'));
    });

    await waitFor(() => {
      expect(document.body.querySelector('.ant-modal')).toBeInTheDocument();
    });
    expect(document.body.querySelector('.ant-drawer')).not.toBeInTheDocument();

    act(() => {
      workspaceActions.openEntity({
        type: 'process',
        id: 'proc-1',
        version: '01.00.000',
        lang: 'en-US',
        mode: 'view',
      });
    });

    await waitFor(() => {
      expect(document.body.querySelector('.ant-modal')).not.toBeInTheDocument();
    });
    workspaceView.unmount();
  });
});
