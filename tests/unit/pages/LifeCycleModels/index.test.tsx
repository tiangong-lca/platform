// @ts-nocheck
import LifeCycleModelsPage from '@/pages/LifeCycleModels';
import { WorkspaceHostProvider } from '@/contexts/workspaceHostContext';
import { workspaceActions, getWorkspaceSnapshot } from '@/services/workspace/workspaceStore';
import userEvent from '@testing-library/user-event';
import { act, renderWithProviders, screen, waitFor, within } from '../../../helpers/testUtils';

jest.mock('@/contexts/AntdAppContext', () => ({
  __esModule: true,
  dispatchAntdAppAction: (action: (api: unknown) => void) =>
    action(jest.requireMock('antd').App.useApp()),
}));

jest.mock('@/components/ToolBarButton', () => ({
  __esModule: true,
  default: ({ onClick, placement = 'option', tooltip }: any) => (
    <button data-placement={placement} type='button' onClick={onClick}>
      {tooltip}
    </button>
  ),
}));

let mockCapturedTableProps: any;

const toText = (node: any): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

let latestReloadMock: jest.Mock | null = null;
let mockLocation = {
  pathname: '/mydata/lifecyclemodels',
  search: '?tid=team-1',
};
let mockIntlLocale = 'en-US';
let mockBreakpointScreens: Record<string, boolean | undefined> = {};

const mockGetDataSource = jest.fn(() => 'my');
const mockGetLang = jest.fn(() => 'en');
const mockGetLangText = jest.fn((value: any) => value?.[0]?.['#text'] ?? 'Team title');
const mockGetLifeCycleModelTableAll = jest.fn();
const mockGetLifeCycleModelTablePgroongaSearch = jest.fn();
const mockGetLifeCycleModelTableUuidMentionSearch = jest.fn();
const mockLifeCycleModelHybridSearch = jest.fn();
const mockContributeLifeCycleModel = jest.fn();
const mockGetTeamById = jest.fn();
const mockDatasetUuidMentionSearch = jest.fn();
const mockMessageSuccess = jest.fn();

const modelRows = [
  {
    id: 'model-1',
    version: '1.0.0',
    name: 'Lifecycle model 1',
    generalComment: 'General comment',
    classification: 'Class A',
    modifiedAt: '2024-01-01',
    teamId: '',
  },
  {
    id: 'model-2',
    version: '1.0.1',
    name: 'Lifecycle model 2',
    generalComment: '',
    classification: 'undefined',
    modifiedAt: '2024-01-02',
    teamId: 'team-2',
  },
];

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => ({
    locale: mockIntlLocale,
    formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  }),
  useLocation: () => mockLocation,
}));

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  getDataSource: (...args: any[]) => mockGetDataSource(...args),
  getLang: (...args: any[]) => mockGetLang(...args),
  getLangText: (...args: any[]) => mockGetLangText(...args),
  isDataUnderReview: () => false,
}));

jest.mock('@/services/general/api', () => ({
  __esModule: true,
  attachStateCodesToRows: jest.fn(async (_table: string, rows: any[]) => rows),
}));

jest.mock('@/services/lifeCycleModels/api', () => ({
  __esModule: true,
  contributeLifeCycleModel: (...args: any[]) => mockContributeLifeCycleModel(...args),
  getLifeCycleModelTableAll: (...args: any[]) => mockGetLifeCycleModelTableAll(...args),
  getLifeCycleModelTablePgroongaSearch: (...args: any[]) =>
    mockGetLifeCycleModelTablePgroongaSearch(...args),
  getLifeCycleModelTableUuidMentionSearch: (...args: any[]) =>
    mockGetLifeCycleModelTableUuidMentionSearch(...args),
  lifeCycleModel_hybrid_search: (...args: any[]) => mockLifeCycleModelHybridSearch(...args),
}));

jest.mock('@/services/teams/api', () => ({
  __esModule: true,
  getTeamById: (...args: any[]) => mockGetTeamById(...args),
}));

jest.mock('@/components/AllVersions', () => ({
  __esModule: true,
  default: ({ id, addVersionComponent, operationRender }: any) => {
    operationRender?.({ id, version: '02.00.000' });
    return (
      <div data-testid='all-versions'>
        all-versions
        {addVersionComponent?.({ newVersion: '02.00.000' })}
      </div>
    );
  },
}));

jest.mock('@/components/ContributeData', () => ({
  __esModule: true,
  default: ({ onOk, disabled }: any) => (
    <button type='button' disabled={disabled} onClick={() => void onOk?.()}>
      contribute-action
    </button>
  ),
}));

jest.mock('@/components/ExportData', () => ({
  __esModule: true,
  default: ({ tableName, id, version }: any) => (
    <button type='button'>{`export-${tableName}-${id}-${version}`}</button>
  ),
}));

jest.mock('@/components/ImportData', () => ({
  __esModule: true,
  default: ({ onJsonData }: any) => (
    <button type='button' onClick={() => onJsonData?.([{ id: 'import-1' }])}>
      import-data
    </button>
  ),
}));

jest.mock('@/components/TableFilter', () => ({
  __esModule: true,
  default: ({ onChange }: any) => (
    <button type='button' onClick={() => onChange?.('20')}>
      table-filter
    </button>
  ),
}));

jest.mock('@/components/DatasetUuidMentionSearch', () => ({
  __esModule: true,
  default: (props: any) => {
    mockDatasetUuidMentionSearch(props);
    return (
      <div data-testid='dataset-uuid-mention-search'>
        {JSON.stringify({
          dataSource: props.dataSource,
          queryText: props.queryText,
          sourceEntityKinds: props.sourceEntityKinds,
          stateCode: props.getStateCodeFilter?.(),
          teamId: props.teamId,
        })}
      </div>
    );
  },
}));

jest.mock('@/pages/Utils', () => ({
  __esModule: true,
  getAllVersionsColumns: jest.fn(() => []),
  getDataTitle: jest.fn(() => 'My Data'),
}));

jest.mock('@/pages/LifeCycleModels/Components/create', () => ({
  __esModule: true,
  default: ({ actionType = 'create', importData, newVersion, id, version, onClose }: any) => (
    <div>
      <div data-testid={`lifecycle-create-${actionType}`}>
        {JSON.stringify({
          actionType,
          importCount: importData?.length ?? 0,
          newVersion: newVersion ?? null,
          id: id ?? null,
          version: version ?? null,
        })}
      </div>
      {onClose ? (
        <button type='button' onClick={() => onClose()}>
          close-lifecycle-create-{actionType}
        </button>
      ) : null}
    </div>
  ),
}));

jest.mock('@/pages/LifeCycleModels/Components/delete', () => ({
  __esModule: true,
  default: ({ id, setViewDrawerVisible }: any) => (
    <button type='button' onClick={() => setViewDrawerVisible?.(false)}>
      lifecycle-delete-{id}
    </button>
  ),
}));

jest.mock('@/pages/LifeCycleModels/Components/edit', () => ({
  __esModule: true,
  default: ({ id, version, autoOpen, onDrawerClose }: any) => (
    <div data-testid='lifecycle-edit'>
      {JSON.stringify({ id, version, autoOpen })}
      <button type='button' onClick={() => onDrawerClose?.()}>
        lifecycle-edit-close
      </button>
    </div>
  ),
}));

jest.mock('@/pages/LifeCycleModels/Components/view', () => ({
  __esModule: true,
  default: ({ id, version, autoOpen, onDrawerClose }: any) =>
    autoOpen ? (
      <div data-testid='lifecycle-view'>
        {JSON.stringify({ id, version, autoOpen })}
        <button type='button' onClick={() => onDrawerClose?.()}>
          lifecycle-view-close
        </button>
      </div>
    ) : (
      <button type='button'>{`lifecycle-view-${id}`}</button>
    ),
}));

jest.mock('antd', () => {
  const React = require('react');

  const Card = ({ children }: any) => <section>{children}</section>;
  const Col = ({ children }: any) => <div>{children}</div>;
  const ConfigProvider = ({ children }: any) => <div>{children}</div>;
  const Row = ({ children }: any) => <div>{children}</div>;
  const Space = ({ children }: any) => <div>{children}</div>;
  const Tooltip = ({ title, children }: any) => (
    <div data-tooltip-title={toText(title)}>{children}</div>
  );

  const Checkbox = ({ checked = false, children, onChange }: any) => {
    return (
      <label>
        <input
          aria-label={toText(children)}
          checked={checked}
          type='checkbox'
          onChange={() => {
            const next = !checked;
            onChange?.({ target: { checked: next } });
          }}
        />
        {toText(children)}
      </label>
    );
  };

  const Search = ({ onSearch, placeholder }: any) => (
    <div>
      <input
        aria-label='search-input'
        placeholder={placeholder}
        onKeyDown={(event) => {
          if (event.key === 'Enter')
            onSearch?.(event.currentTarget.value, event, { source: 'input' });
        }}
      />
      <button type='button' onClick={() => onSearch?.('', undefined, { source: 'clear' })}>
        clear
      </button>
      <button type='button' onClick={() => onSearch?.('steel')}>
        search
      </button>
      <button type='button' onClick={() => onSearch?.('D1380000-0000-4000-8000-000000000001')}>
        uuid-lookup
      </button>
    </div>
  );

  const Input = { Search };

  const message = {
    success: (...args: any[]) => mockMessageSuccess(...args),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  };

  const App = { useApp: () => ({ message }) };

  const theme = {
    useToken: () => ({
      token: {
        colorPrimary: '#1677ff',
      },
    }),
  };

  return {
    __esModule: true,
    Card,
    Checkbox,
    Col,
    ConfigProvider,
    Grid: {
      useBreakpoint: () => mockBreakpointScreens,
    },
    Input,
    Row,
    Space,
    Tooltip,
    App,
    message,
    theme,
  };
});

jest.mock('@ant-design/pro-components', () => {
  const React = require('react');

  const PageContainer = ({ children, header }: any) => (
    <div>
      {header?.title ? <h1>{toText(header.title)}</h1> : null}
      {children}
    </div>
  );
  const TableDropdown = ({ menus = [] }: any) => (
    <div>
      {menus.map((menu: any) => (
        <div key={menu.key}>{menu.name}</div>
      ))}
    </div>
  );

  const ProTable = ({
    actionRef,
    request,
    params = {},
    columns = [],
    toolbar,
    toolBarRender,
    headerTitle,
    rowKey,
    pagination,
  }: any) => {
    mockCapturedTableProps = { columns, pagination, params, request, actionRef };
    const requestRef = React.useRef(request);
    const paramsRef = React.useRef(params);
    const pageInfoRef = React.useRef({ pageSize: 50, current: 1, classification: [] });
    const [rows, setRows] = React.useState<any[]>([]);

    requestRef.current = request;
    paramsRef.current = params;

    const runRequest = React.useCallback(
      async (
        sort: Record<string, string | undefined> = {},
        requestParams = pageInfoRef.current,
      ) => {
        const result = await requestRef.current?.({ ...requestParams, ...paramsRef.current }, sort);
        if (result?.success !== false) {
          const { act: testingLibraryAct } = require('@testing-library/react');
          testingLibraryAct(() => setRows(result?.data ?? []));
        }
        return result;
      },
      [],
    );

    const reload = React.useMemo(() => jest.fn(async () => runRequest()), [runRequest]);
    const requestWith = React.useMemo(
      () => jest.fn(async (sort: Record<string, string | undefined> = {}) => runRequest(sort)),
      [runRequest],
    );
    const paramsKey = JSON.stringify(params);

    React.useEffect(() => {
      latestReloadMock = reload;
      if (actionRef) {
        actionRef.current = {
          reload,
          setPageInfo: jest.fn((nextPageInfo: any) => {
            pageInfoRef.current = { ...pageInfoRef.current, ...nextPageInfo };
          }),
        };
      }
      void reload();
    }, [actionRef, paramsKey, reload]);

    return (
      <section data-testid='pro-table'>
        <div>{toText(headerTitle)}</div>
        <div>
          {toolbar?.search}
          {toolbar?.filter}
          {toolBarRender?.()}
        </div>
        <button type='button' onClick={() => requestWith({ name: 'ascend' })}>
          request-name-sort-asc
        </button>
        <button type='button' onClick={() => requestWith({ name: 'descend' })}>
          request-name-sort-desc
        </button>
        <button type='button' onClick={() => requestWith({ classification: 'ascend' })}>
          request-classification-sort-asc
        </button>
        <button type='button' onClick={() => requestWith({ classification: 'descend' })}>
          request-classification-sort-desc
        </button>
        <button type='button' onClick={() => requestWith({ modifiedAt: 'descend' })}>
          request-unknown-sort
        </button>
        <button type='button' onClick={() => requestWith({ name: undefined })}>
          request-inactive-sort
        </button>
        {rows.map((row: any, rowIndex: number) => {
          const key = rowKey ? rowKey(row) : `row-${rowIndex}`;
          return (
            <div data-testid={`row-${key}`} key={key}>
              {columns.map((column: any, columnIndex: number) => {
                const value = column.dataIndex ? row[column.dataIndex] : undefined;
                const rendered = column.render ? column.render(value, row, rowIndex) : value;
                return <div key={`${column.dataIndex ?? 'col'}-${columnIndex}`}>{rendered}</div>;
              })}
            </div>
          );
        })}
      </section>
    );
  };

  return {
    __esModule: true,
    ActionType: {},
    PageContainer,
    ProColumns: {},
    ProTable,
    TableDropdown,
  };
});

describe('LifeCycleModelsPage', () => {
  beforeEach(() => {
    mockCapturedTableProps = undefined;
    jest.clearAllMocks();
    latestReloadMock = null;
    mockLocation = {
      pathname: '/mydata/lifecyclemodels',
      search: '?tid=team-1',
    };
    mockIntlLocale = 'en-US';
    mockBreakpointScreens = {};
    mockGetDataSource.mockReturnValue('my');
    mockGetLang.mockReturnValue('en');
    mockGetLangText.mockImplementation((value: any) => value?.[0]?.['#text'] ?? 'Team title');
    mockGetTeamById.mockResolvedValue({
      data: [
        {
          json: {
            title: [{ '@xml:lang': 'en', '#text': 'Team Alpha' }],
          },
        },
      ],
    });
    mockGetLifeCycleModelTableAll.mockResolvedValue({
      data: modelRows,
      success: true,
    });
    mockGetLifeCycleModelTablePgroongaSearch.mockResolvedValue({
      data: [],
      success: true,
    });
    mockGetLifeCycleModelTableUuidMentionSearch.mockResolvedValue({
      data: [],
      success: true,
      total: 0,
    });
    mockLifeCycleModelHybridSearch.mockResolvedValue({
      data: [],
      success: true,
    });
    mockContributeLifeCycleModel.mockResolvedValue({ error: null });
  });

  it('keeps the Open Data catalog route and classification control without a source toggle', async () => {
    mockGetDataSource.mockReturnValue('tg');
    mockLocation = { pathname: '/tgdata/lifecyclemodels', search: '' };
    renderWithProviders(<LifeCycleModelsPage />);
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    expect(mockGetLifeCycleModelTableAll.mock.calls.at(-1)?.at(-1)).toBe(true);
    expect(screen.getByTestId('dataset-classification-filter')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^(All data|Enterprise data|Literature data)$/i }),
    ).not.toBeInTheDocument();
  });

  it('uses the shared six-column native pagination layout and sends toolbar classification to the complete query', async () => {
    renderWithProviders(<LifeCycleModelsPage />);
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    expect(mockCapturedTableProps.pagination).toEqual(
      expect.objectContaining({
        defaultPageSize: 50,
        showSizeChanger: true,
        pageSizeOptions: [20, 50, 100],
      }),
    );
    expect(
      mockCapturedTableProps.columns.slice(0, 6).map((column: any) => toText(column.title)),
    ).toEqual(['Index', 'Name', 'Location', 'Reference year', 'Type of data set', 'Version']);
    expect(
      mockCapturedTableProps.columns.some((column: any) => column.dataIndex === 'classification'),
    ).toBe(false);
    act(() => mockCapturedTableProps.pagination.onChange(3, 20));
    expect(mockCapturedTableProps.columns[0].render(null, {}, 0)).toBe(41);
    act(() => mockCapturedTableProps.pagination.onChange(1, 50));
    expect(mockCapturedTableProps.columns[0].render(null, {}, 0)).toBe(1);
    await userEvent.click(screen.getByTestId('dataset-classification-filter'));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTableAll.mock.calls.at(-1)?.[0]).toEqual(
        expect.objectContaining({
          current: 1,
          pageSize: 50,
          classification: [{ scope: 'classification', code: 'C', path: ['C'] }],
        }),
      ),
    );
  });

  it('falls back to the English browser locale when the runtime locale is unsupported', async () => {
    mockIntlLocale = 'unsupported-locale';

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() => expect(mockGetLang).toHaveBeenCalledWith('en-US'));
  });

  it('loads the default table, row actions, version actions, and import reset workflow', async () => {
    const user = userEvent.setup();

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() => expect(mockGetTeamById).toHaveBeenCalledWith('team-1'));
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /export-lifecyclemodels-model-1-1.0.0/i }),
      ).toBeInTheDocument(),
    );

    expect(mockGetLifeCycleModelTableAll).toHaveBeenCalledWith(
      { pageSize: 50, current: 1, classification: [] },
      {},
      'en',
      'my',
      'team-1',
      'all',
    );
    expect(screen.getByRole('heading', { name: 'Team Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /search-input/i })).toHaveAttribute(
      'placeholder',
      'pages.search.keyWord',
    );
    expect(screen.getByTestId('row-model-1-1.0.0')).toBeInTheDocument();
    expect(screen.getByText('Lifecycle model 1')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('all-versions')).toHaveLength(2);
    expect(screen.getAllByTestId('lifecycle-create-createVersion')[0]).toHaveTextContent(
      '"newVersion":"02.00.000"',
    );
    expect(screen.getAllByTestId('lifecycle-create-createVersion')[0]).toHaveTextContent(
      '"id":"model-1"',
    );
    expect(screen.getAllByRole('button', { name: /lifecycle-view-/i })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /lifecycle-edit-/i })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /lifecycle-delete-/i })).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: /export-lifecyclemodels-model-1-1.0.0/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /table-filter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /import-data/i })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Reference Lookup' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /import-data/i }));
    expect(screen.getByTestId('lifecycle-create-create')).toHaveTextContent('"importCount":1');

    await user.click(screen.getByRole('button', { name: /close-lifecycle-create-create/i }));
    expect(screen.getByTestId('lifecycle-create-create')).toHaveTextContent('"importCount":0');
  });

  it('uses compact mobile controls for my data rows', async () => {
    mockBreakpointScreens = { md: false };

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    expect(await screen.findByText('Lifecycle model 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /table-filter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /import-data/i })).toBeInTheDocument();
  });

  it('uses current state filters for pgroonga search, sort conversion, and AI search', async () => {
    const user = userEvent.setup();

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /table-filter/i }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTableAll).toHaveBeenLastCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        {},
        'en',
        'my',
        'team-1',
        '20',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        undefined,
        'team-1',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'request-name-sort-asc' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenLastCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        { key: 'baseName', lang: 'en', order: 'asc' },
        'team-1',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'request-name-sort-desc' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenLastCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        { key: 'baseName', lang: 'en', order: 'desc' },
        'team-1',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'request-classification-sort-desc' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenLastCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        { key: 'common:class', order: 'desc' },
        'team-1',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'request-classification-sort-asc' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenLastCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        { key: 'common:class', order: 'asc' },
        'team-1',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'request-unknown-sort' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenLastCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        undefined,
        'team-1',
      ),
    );

    await user.click(screen.getByRole('button', { name: 'request-inactive-sort' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenLastCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        undefined,
        'team-1',
      ),
    );

    await user.click(screen.getByRole('checkbox', { name: /ai recommendation/i }));
    expect(screen.getByRole('textbox', { name: /search-input/i })).toHaveAttribute(
      'placeholder',
      'pages.search.placeholder',
    );

    await user.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() =>
      expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        '20',
        undefined,
        'team-1',
      ),
    );
  });

  it('preserves Open Data catalog scope, classification and selected institution in tg Hybrid search', async () => {
    mockLocation = { pathname: '/tgdata/lifecyclemodels', search: '?tid=public-team' };
    mockGetDataSource.mockReturnValue('tg');
    renderWithProviders(<LifeCycleModelsPage />);
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    await userEvent.click(screen.getByTestId('dataset-classification-filter'));
    await userEvent.click(screen.getByRole('checkbox', { name: /ai recommendation/i }));
    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() =>
      expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledWith(
        {
          pageSize: 50,
          current: 1,
          classification: [{ scope: 'classification', code: 'C', path: ['C'] }],
        },
        'en',
        'tg',
        'steel',
        {},
        'all',
        true,
        'public-team',
      ),
    );
    expect(mockGetLifeCycleModelTablePgroongaSearch).not.toHaveBeenCalled();
  });

  it('contributes rows successfully or with logged errors and executes the delete callback prop', async () => {
    const user = userEvent.setup();
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());

    const contributeButtons = await screen.findAllByRole('button', { name: /contribute-action/i });
    expect(contributeButtons).toHaveLength(2);
    expect(contributeButtons[1]).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'lifecycle-delete-model-1' }));

    await act(async () => {
      await user.click(contributeButtons[0]);
    });

    await waitFor(() =>
      expect(mockContributeLifeCycleModel).toHaveBeenCalledWith('model-1', '1.0.0'),
    );
    expect(mockMessageSuccess).toHaveBeenCalledWith('Data contributed to the team successfully.');
    expect(latestReloadMock).toHaveBeenCalled();

    mockContributeLifeCycleModel.mockResolvedValueOnce({ error: { message: 'failed' } });

    await act(async () => {
      await user.click(contributeButtons[0]);
    });

    await waitFor(() =>
      expect(mockContributeLifeCycleModel).toHaveBeenCalledWith('model-1', '1.0.0'),
    );
    expect(logSpy).toHaveBeenCalledWith({ message: 'failed' });

    logSpy.mockRestore();
  });

  it.each(['tg', 'ex'])(
    'renders %s actions without my-data toolbar and omits the heading when team lookup is empty',
    async (scope) => {
      mockLocation = {
        pathname: '/tgdata/lifecyclemodels',
        search: '',
      };
      mockGetDataSource.mockReturnValue(scope);
      mockGetTeamById.mockResolvedValueOnce({ data: [] });

      renderWithProviders(<LifeCycleModelsPage />);

      await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: /export-lifecyclemodels-model-1-1.0.0/i }),
        ).toBeInTheDocument(),
      );

      expect(mockGetLifeCycleModelTableAll).toHaveBeenCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        {},
        'en',
        scope,
        '',
        'all',
        ...(scope === 'tg' ? [true] : []),
      );
      expect(screen.queryByRole('heading')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /table-filter/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /import-data/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /contribute-action/i })).not.toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /lifecycle-view-/i })).toHaveLength(2);
      expect(screen.queryByRole('button', { name: /lifecycle-edit-/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /lifecycle-delete-/i })).not.toBeInTheDocument();
      expect(screen.getAllByTestId('lifecycle-create-copy')).toHaveLength(2);
      expect(
        screen.getByRole('button', { name: /export-lifecyclemodels-model-1-1.0.0/i }),
      ).toBeInTheDocument();
    },
  );

  it('opens and closes the route-driven edit drawer for my-data links', async () => {
    mockLocation = {
      pathname: '/mydata/lifecyclemodels',
      search: '?tid=team-1&id=model-route&version=9.9.9',
    };

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() =>
      expect(
        screen
          .getAllByTestId('lifecycle-edit')
          .some((node) => node.textContent?.includes('"autoOpen":true')),
      ).toBe(true),
    );

    const autoOpenEdit = screen
      .getAllByTestId('lifecycle-edit')
      .find((node) => node.textContent?.includes('"autoOpen":true'));

    expect(autoOpenEdit).toHaveTextContent('"id":"model-route"');
    expect(autoOpenEdit).toHaveTextContent('"version":"9.9.9"');

    await userEvent.click(
      within(autoOpenEdit!).getByRole('button', { name: /lifecycle-edit-close/i }),
    );

    await waitFor(() =>
      expect(
        screen
          .getAllByTestId('lifecycle-edit')
          .some((node) => node.textContent?.includes('"autoOpen":true')),
      ).toBe(false),
    );
  });

  it.each(['view', 'edit', ''])(
    'opens a route target once in the workspace for mode %s',
    async (mode) => {
      workspaceActions.resetWorkspace();
      mockLocation = {
        pathname: '/mydata/lifecyclemodels',
        search: `?id=route-model&version=01.00.000${mode ? `&mode=${mode}` : ''}`,
      };
      const open = jest.spyOn(workspaceActions, 'openEntity');
      try {
        const { rerender } = renderWithProviders(
          <WorkspaceHostProvider>
            <LifeCycleModelsPage />
          </WorkspaceHostProvider>,
        );
        await waitFor(() =>
          expect(open).toHaveBeenCalledWith(
            expect.objectContaining({
              id: 'route-model',
              mode: mode === 'view' ? 'view' : 'edit',
              canEdit: true,
            }),
          ),
        );
        mockIntlLocale = 'de-DE';
        mockGetLang.mockReturnValue('de');
        rerender(
          <WorkspaceHostProvider>
            <LifeCycleModelsPage />
          </WorkspaceHostProvider>,
        );
        expect(open).toHaveBeenCalledTimes(1);
        expect(getWorkspaceSnapshot().tabs).toHaveLength(1);
      } finally {
        open.mockRestore();
        workspaceActions.resetWorkspace();
      }
    },
  );

  it('opens and closes the route-driven view drawer for my-data view links', async () => {
    mockLocation = {
      pathname: '/mydata/lifecyclemodels',
      search: '?tid=team-1&id=model-view&version=8.8.8&mode=view',
    };

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() =>
      expect(
        screen
          .getAllByTestId('lifecycle-view')
          .some((node) => node.textContent?.includes('"autoOpen":true')),
      ).toBe(true),
    );

    const autoOpenView = screen
      .getAllByTestId('lifecycle-view')
      .find((node) => node.textContent?.includes('"autoOpen":true'));

    expect(autoOpenView).toHaveTextContent('"id":"model-view"');
    expect(autoOpenView).toHaveTextContent('"version":"8.8.8"');
    expect(
      screen
        .queryAllByTestId('lifecycle-edit')
        .some((node) => node.textContent?.includes('"autoOpen":true')),
    ).toBe(false);

    await userEvent.click(
      within(autoOpenView!).getByRole('button', { name: /lifecycle-view-close/i }),
    );

    await waitFor(() =>
      expect(
        screen
          .queryAllByTestId('lifecycle-view')
          .some((node) => node.textContent?.includes('"autoOpen":true')),
      ).toBe(false),
    );
  });

  it('uses an empty team id for pgroonga search when the route omits tid', async () => {
    mockLocation = {
      pathname: '/mydata/lifecyclemodels',
      search: '',
    };
    mockGetTeamById.mockResolvedValueOnce({ data: [undefined] });

    renderWithProviders(<LifeCycleModelsPage />);

    await waitFor(() => expect(mockGetTeamById).toHaveBeenCalledWith(''));
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('button', { name: 'search' }));

    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'steel',
        {},
        'all',
        undefined,
        '',
      ),
    );
  });

  it('stages clearing until Enter and rejects an empty Reference submission without changing the list', async () => {
    renderWithProviders(<LifeCycleModelsPage />);
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() => expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenCalledTimes(1));
    const appliedParams = mockCapturedTableProps.params;
    const initialListCount = mockGetLifeCycleModelTableAll.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: 'clear' }));
    expect(mockCapturedTableProps.params).toEqual(appliedParams);
    expect(mockGetLifeCycleModelTableAll).toHaveBeenCalledTimes(initialListCount);
    expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenCalledTimes(1);

    await userEvent.type(screen.getByRole('textbox', { name: /search-input/i }), '{enter}');
    await waitFor(() =>
      expect(mockGetLifeCycleModelTableAll).toHaveBeenCalledTimes(initialListCount + 1),
    );
    const emptyParams = mockCapturedTableProps.params;
    await userEvent.click(screen.getByRole('checkbox', { name: 'Reference Lookup' }));
    await userEvent.type(screen.getByRole('textbox', { name: /search-input/i }), '{enter}');
    expect(jest.requireMock('antd').message.warning).toHaveBeenCalledWith(
      'Enter a complete dataset UUID before running Reference Lookup.',
    );
    expect(mockCapturedTableProps.params).toEqual(emptyParams);
    expect(mockGetLifeCycleModelTableAll).toHaveBeenCalledTimes(initialListCount + 1);
    expect(mockGetLifeCycleModelTableUuidMentionSearch).not.toHaveBeenCalled();
  });

  it('keeps the applied AI search after unchecking AI until Search submits normal mode', async () => {
    renderWithProviders(<LifeCycleModelsPage />);
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('checkbox', { name: /ai recommendation/i }));
    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() => expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledTimes(1));
    const appliedParams = mockCapturedTableProps.params;
    act(() => mockCapturedTableProps.pagination.onChange(3, 20));
    await userEvent.click(screen.getByRole('checkbox', { name: /ai recommendation/i }));
    expect(screen.getByRole('checkbox', { name: /ai recommendation/i })).not.toBeChecked();
    expect(mockCapturedTableProps.params).toEqual(appliedParams);
    expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledTimes(1);
    expect(mockGetLifeCycleModelTablePgroongaSearch).not.toHaveBeenCalled();

    await act(async () => {
      await mockCapturedTableProps.request(
        { ...mockCapturedTableProps.params, current: 3, pageSize: 20 },
        {},
      );
      await mockCapturedTableProps.actionRef.current.reload();
    });
    expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledTimes(3);
    expect(mockLifeCycleModelHybridSearch.mock.calls.at(-2)[0]).toEqual(
      expect.objectContaining({ current: 3, pageSize: 20 }),
    );
    expect(mockLifeCycleModelHybridSearch.mock.calls.at(-1)[3]).toBe('steel');
    expect(mockGetLifeCycleModelTablePgroongaSearch).not.toHaveBeenCalled();
    expect(mockCapturedTableProps.columns[0].render(null, {}, 0)).toBe(41);

    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() => expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenCalledTimes(1));
    expect(mockGetLifeCycleModelTablePgroongaSearch.mock.calls.at(-1)[0]).toEqual(
      expect.objectContaining({ current: 1 }),
    );
    expect(mockGetLifeCycleModelTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('steel');
    expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledTimes(3);
    expect(mockCapturedTableProps.columns[0].render(null, {}, 0)).toBe(1);
  });

  it('keeps draft modes staged through paging, sorting, classification, and reload until submission', async () => {
    renderWithProviders(<LifeCycleModelsPage />);
    await waitFor(() => expect(mockGetLifeCycleModelTableAll).toHaveBeenCalled());
    const smartSearch = screen.getByRole('checkbox', { name: /ai recommendation/i });
    const referenceSearch = screen.getByRole('checkbox', { name: 'Reference Lookup' });
    const initialParams = mockCapturedTableProps.params;
    const initialListCount = mockGetLifeCycleModelTableAll.mock.calls.length;
    await userEvent.click(smartSearch);
    await userEvent.click(referenceSearch);
    expect(mockCapturedTableProps.params).toEqual(initialParams);
    expect(mockGetLifeCycleModelTableAll).toHaveBeenCalledTimes(initialListCount);
    expect(mockLifeCycleModelHybridSearch).not.toHaveBeenCalled();
    expect(mockGetLifeCycleModelTableUuidMentionSearch).not.toHaveBeenCalled();

    await userEvent.click(referenceSearch);
    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() => expect(mockGetLifeCycleModelTablePgroongaSearch).toHaveBeenCalledTimes(1));
    const normalParams = mockCapturedTableProps.params;
    await userEvent.click(smartSearch);
    expect(mockCapturedTableProps.params).toEqual(normalParams);
    await act(async () => {
      await mockCapturedTableProps.request(
        { ...mockCapturedTableProps.params, current: 3, pageSize: 20 },
        { modifiedAt: 'descend' },
      );
      await mockCapturedTableProps.actionRef.current.reload();
    });
    expect(mockGetLifeCycleModelTablePgroongaSearch.mock.calls.at(-2)[0]).toEqual(
      expect.objectContaining({ current: 3, pageSize: 20 }),
    );
    expect(mockGetLifeCycleModelTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('steel');
    expect(mockLifeCycleModelHybridSearch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('dataset-classification-filter'));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTablePgroongaSearch.mock.calls.at(-1)[0].classification).toEqual([
        { scope: 'classification', code: 'C', path: ['C'] },
      ]),
    );
    expect(mockLifeCycleModelHybridSearch).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() => expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledTimes(1));
    expect(mockLifeCycleModelHybridSearch.mock.calls.at(-1)[3]).toBe('steel');
    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() => expect(mockLifeCycleModelHybridSearch).toHaveBeenCalledTimes(2));
    await userEvent.click(referenceSearch);
    await act(async () => {
      await mockCapturedTableProps.request(
        { ...mockCapturedTableProps.params, current: 2, pageSize: 20 },
        {},
      );
    });
    expect(mockLifeCycleModelHybridSearch.mock.calls.at(-1)[0]).toEqual(
      expect.objectContaining({ current: 2, pageSize: 20 }),
    );
    expect(mockLifeCycleModelHybridSearch.mock.calls.at(-1)[3]).toBe('steel');
    expect(mockGetLifeCycleModelTableUuidMentionSearch).not.toHaveBeenCalled();
  });

  it('uses the main table for reference lookup and retains rows for incomplete UUIDs', async () => {
    const { message } = jest.requireMock('antd');
    const referenceRows = [{ ...modelRows[0], id: 'model-ref', name: 'Referenced model' }];
    mockGetLifeCycleModelTableUuidMentionSearch.mockResolvedValue({
      data: referenceRows,
      success: true,
      total: 1,
      capped: true,
    });

    renderWithProviders(<LifeCycleModelsPage />);

    await screen.findByText('Lifecycle model 1');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Reference Lookup' }));
    expect(screen.getByRole('textbox', { name: /search-input/i })).toHaveAttribute(
      'placeholder',
      'pages.search.referenceLookup.placeholder',
    );

    const unappliedParams = mockCapturedTableProps.params;
    const initialListCount = mockGetLifeCycleModelTableAll.mock.calls.length;
    mockCapturedTableProps.actionRef.current.setPageInfo.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    await waitFor(() =>
      expect(message.warning).toHaveBeenCalledWith(
        'Enter a complete dataset UUID before running Reference Lookup.',
      ),
    );
    expect(screen.getByText('Lifecycle model 1')).toBeInTheDocument();
    expect(mockCapturedTableProps.params).toEqual(unappliedParams);
    expect(mockGetLifeCycleModelTableAll).toHaveBeenCalledTimes(initialListCount);
    expect(mockCapturedTableProps.actionRef.current.setPageInfo).not.toHaveBeenCalled();
    expect(mockGetLifeCycleModelTableUuidMentionSearch).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'uuid-lookup' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTableUuidMentionSearch).toHaveBeenCalledWith(
        { pageSize: 50, current: 1, classification: [] },
        'en',
        'my',
        'd1380000-0000-4000-8000-000000000001',
        'all',
        'team-1',
      ),
    );
    expect(await screen.findByText('Referenced model')).toBeInTheDocument();
    expect(message.info).toHaveBeenCalledWith(
      'Showing up to the first 50 reference lookup results.',
    );

    await userEvent.click(screen.getByRole('checkbox', { name: 'AI Recommendation' }));
    await act(async () => {
      await mockCapturedTableProps.request(
        { ...mockCapturedTableProps.params, current: 2, pageSize: 20 },
        { modifiedAt: 'ascend' },
      );
    });
    expect(mockGetLifeCycleModelTableUuidMentionSearch.mock.calls.at(-1)[0]).toEqual(
      expect.objectContaining({ current: 2, pageSize: 20 }),
    );
    expect(mockGetLifeCycleModelTableUuidMentionSearch.mock.calls.at(-1)[3]).toBe(
      'd1380000-0000-4000-8000-000000000001',
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Reference Lookup' }));
    const appliedParams = mockCapturedTableProps.params;
    const appliedLookupCount = mockGetLifeCycleModelTableUuidMentionSearch.mock.calls.length;
    act(() => mockCapturedTableProps.pagination.onChange(3, 20));
    mockCapturedTableProps.actionRef.current.setPageInfo.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'search' }));
    expect(screen.getAllByText('Referenced model').length).toBeGreaterThan(0);
    expect(mockCapturedTableProps.params).toEqual(appliedParams);
    expect(mockGetLifeCycleModelTableUuidMentionSearch).toHaveBeenCalledTimes(appliedLookupCount);
    expect(mockCapturedTableProps.actionRef.current.setPageInfo).not.toHaveBeenCalled();
    expect(mockCapturedTableProps.columns[0].render(null, {}, 0)).toBe(41);

    const callCountBeforeUncappedLookup =
      mockGetLifeCycleModelTableUuidMentionSearch.mock.calls.length;
    mockGetLifeCycleModelTableUuidMentionSearch.mockResolvedValue({
      data: referenceRows,
      success: true,
      total: 1,
      capped: false,
    });
    await userEvent.click(screen.getByRole('button', { name: 'uuid-lookup' }));
    await waitFor(() =>
      expect(mockGetLifeCycleModelTableUuidMentionSearch.mock.calls.length).toBeGreaterThan(
        callCountBeforeUncappedLookup,
      ),
    );
    expect(mockCapturedTableProps.columns[0].render(null, {}, 0)).toBe(1);
  });
});

jest.mock('@/components/DatasetClassificationFilter', () => ({
  __esModule: true,
  default: ({ onChange, value }: any) => (
    <button
      type='button'
      data-testid='dataset-classification-filter'
      data-value={JSON.stringify(value)}
      onClick={() => onChange([{ scope: 'classification', code: 'C', path: ['C'] }])}
    >
      Filter classification
    </button>
  ),
}));
