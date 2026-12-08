// @ts-nocheck
import userEvent from '@testing-library/user-event';
import {
  act,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from '../../../../../helpers/testUtils';

let mockLatestDatasetSelectorTableProps: any = null;

const toText = (node: any): string => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

let mockWorkspaceMounted = false;
jest.mock('@/contexts/workspaceHostContext', () => ({
  useWorkspaceHost: () => ({ mounted: mockWorkspaceMounted }),
}));

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => ({
    formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  }),
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  CloseOutlined: () => <span>close-icon</span>,
  DatabaseOutlined: () => <span>database-icon</span>,
}));

jest.mock('@/style/custom.less', () => ({
  __esModule: true,
  default: { footer_right: 'footer-right' },
}));

jest.mock('@/components/AlignedNumber', () => ({
  __esModule: true,
  toSuperscript: (value: string) => `sup:${value}`,
}));

jest.mock('@/pages/Unitgroups/Components/view', () => ({
  __esModule: true,
  default: ({ id, version }: any) => <span>{`view ${id}:${version}`}</span>,
}));

jest.mock('@/components/AllVersions', () => ({
  __esModule: true,
  default: function MockAllVersions({
    addVersionComponent,
    dataSource,
    stateCode,
    onSelectVersion,
    operationRender,
  }: any) {
    const versionRow = {
      id: `unit-group-${dataSource}-version`,
      version: '0.9.0',
      name: `${dataSource} historical unit group`,
      refUnitName: 'g',
      refUnitGeneralComment: 'historical ref comment',
      classification: 'historical classification',
      modifiedAt: '2024-01-03',
    };

    return (
      <div
        data-testid='all-versions'
        data-source={dataSource}
        data-state-code={stateCode === undefined ? '' : String(stateCode)}
      >
        <div data-testid={`all-versions-add-version-${dataSource}`}>
          {addVersionComponent?.({ newVersion: '01.00.001' })}
        </div>
        <div data-testid='all-version-operation-render'>{operationRender?.(versionRow)}</div>
        <button type='button' onClick={() => onSelectVersion?.(versionRow)}>
          Select historical version
        </button>
        <button type='button' onClick={() => onSelectVersion?.({ id: '', version: '' })}>
          Invalid Version
        </button>
      </div>
    );
  },
}));

const mockGetUnitGroupTableAll = jest.fn(
  async (_params: any, _sort: any, _lang: string, dataSource: string) => ({
    data: [
      {
        id: `unit-group-${dataSource}`,
        version: '1.0.0',
        name: `${dataSource} unit group`,
        refUnitName: 'kg',
        refUnitGeneralComment: 'ref comment',
        classification: 'classification',
        modifiedAt: '2024-01-01',
      },
    ],
    success: true,
  }),
);

const mockGetUnitGroupTablePgroongaSearch = jest.fn(
  async (_params: any, _lang: string, dataSource: string, keyword: string) => ({
    data: [
      {
        id: `unit-group-${dataSource}-search`,
        version: '2.0.0',
        name: `${dataSource}:${keyword}`,
        refUnitName: 'kg',
        refUnitGeneralComment: 'ref comment',
        classification: 'classification',
        modifiedAt: '2024-01-02',
      },
    ],
    success: true,
  }),
);

jest.mock('@/services/unitgroups/api', () => ({
  __esModule: true,
  getUnitGroupTableAll: (...args: any[]) => mockGetUnitGroupTableAll(...args),
  unitgroup_hybrid_search: (...args: any[]) => mockGetUnitGroupTablePgroongaSearch(...args),
}));

jest.mock('antd', () => {
  const React = require('react');
  const ConfigProvider = ({ children }: any) => <div>{children}</div>;
  const Button = ({ children, onClick, disabled, icon, type, ...rest }: any) => (
    <button
      type='button'
      data-button-type={type}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      {...rest}
    >
      {icon}
      {toText(children)}
    </button>
  );
  const Tooltip = ({ title, children }: any) => {
    const label = toText(title);
    if (React.isValidElement(children)) {
      return React.cloneElement(children, {
        'aria-label': children.props['aria-label'] ?? label,
      });
    }
    return <>{children}</>;
  };
  const Drawer = ({ open, title, extra, footer, children, onClose, getContainer }: any) => {
    if (!open) return null;
    getContainer?.();
    return (
      <section role='dialog' aria-label={toText(title) || 'drawer'}>
        <header>
          <div>{extra}</div>
          <button type='button' onClick={onClose}>
            close
          </button>
        </header>
        <div>{children}</div>
        <footer>{footer}</footer>
      </section>
    );
  };
  const Card = ({ children, tabList, activeTabKey, onTabChange }: any) => (
    <section>
      <div>
        {(tabList ?? []).map((tab: any) => (
          <button
            key={tab.key}
            type='button'
            data-active={String(activeTabKey === tab.key)}
            onClick={() => onTabChange?.(tab.key)}
          >
            {toText(tab.tab)}
          </button>
        ))}
      </div>
      <div>{children}</div>
    </section>
  );
  const Search = ({ name, value = '', onChange, onSearch, placeholder }: any) => (
    <div>
      <input
        aria-label={name}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange?.({ target: { value: event.target.value } })}
      />
      <button type='button' onClick={() => onSearch?.(value)}>
        {`search-${name}`}
      </button>
    </div>
  );
  const Input = (() => null) as any;
  Input.Search = Search;
  const Space = ({ children, className }: any) => <div className={className}>{children}</div>;
  return {
    __esModule: true,
    Button,
    Card,
    ConfigProvider,
    Drawer,
    Modal: (props: any) => (
      <div data-testid='workspace-modal'>
        <Drawer {...props} onClose={props.onCancel} />
      </div>
    ),
    Input,
    Space,
    Tooltip,
  };
});

jest.mock('@ant-design/pro-components', () => {
  const React = require('react');

  const ProTable = ({
    actionRef,
    request,
    params = {},
    rowSelection,
    columns = [],
    toolbar,
    rowKey,
  }: any) => {
    const [rows, setRows] = React.useState<any[]>([]);
    const latestRequestRef = React.useRef(request);
    const latestParamsRef = React.useRef(params);
    latestRequestRef.current = request;
    latestParamsRef.current = params;

    const paramsKey = JSON.stringify(params);
    const api = React.useMemo(
      () => ({
        request: (nextParams = {}, sort = {}) =>
          latestRequestRef.current(
            { ...latestParamsRef.current, pageSize: 10, current: 1, ...nextParams },
            sort,
          ),
        setPageInfo: jest.fn(),
        reload: jest.fn(async () => {
          await Promise.resolve();
          const result = await latestRequestRef.current(
            { ...latestParamsRef.current, pageSize: 10, current: 1 },
            {},
          );
          setRows(result?.data ?? []);
          return result;
        }),
      }),
      [],
    );

    mockLatestDatasetSelectorTableProps = { rowKey, rowSelection, params, api };

    React.useEffect(() => {
      if (actionRef) {
        actionRef.current = api;
      }
      api.reload();
    }, [actionRef, api, paramsKey]);

    return (
      <div>
        {toolbar?.search}
        {toolbar?.filter}
        {rows.map((row) => (
          <div key={rowKey(row)}>
            {columns.map((column: any, index: number) => (
              <div key={`${row.id}:${row.version}:${column.dataIndex ?? index}`}>
                {column.render
                  ? column.render(row[column.dataIndex], row, index)
                  : row[column.dataIndex]}
              </div>
            ))}
            <button
              type='button'
              data-selected={String(
                (rowSelection?.selectedRowKeys ?? []).includes(`${row.id}:${row.version}`),
              )}
              onClick={() => rowSelection?.onChange?.([`${row.id}:${row.version}`])}
            >
              {row.name}
            </button>
          </div>
        ))}
      </div>
    );
  };

  return {
    __esModule: true,
    ActionType: class {},
    ProColumns: class {},
    ProTable,
  };
});

describe('UnitgroupsSelectDrawer', () => {
  const UnitgroupsSelectDrawer = require('@/pages/Unitgroups/Components/select/drawer').default;

  beforeEach(() => {
    mockWorkspaceMounted = false;
    jest.clearAllMocks();
  });
  it.each([
    ['tg', 'TianGong Data'],
    ['co', 'Business Data'],
    ['my', 'My Data'],
    ['te', 'Team Data'],
  ])(
    'keeps the submitted %s keyword for paging, sorting and classification',
    async (source, title) => {
      renderWithProviders(
        <UnitgroupsSelectDrawer buttonType='text' lang='en' onData={jest.fn()} />,
      );
      await userEvent.click(screen.getByRole('button', { name: /^select$/i }));
      if (source !== 'tg') await userEvent.click(screen.getByRole('button', { name: title }));
      const input = screen.getByLabelText(source);
      await userEvent.type(input, 'accepted');
      expect(mockGetUnitGroupTablePgroongaSearch).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', { name: `search-${source}` }));
      await waitFor(() =>
        expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('accepted'),
      );
      const api = mockLatestDatasetSelectorTableProps.api;
      const count = mockGetUnitGroupTablePgroongaSearch.mock.calls.length;
      await userEvent.clear(input);
      await userEvent.type(input, 'draft');
      expect(mockGetUnitGroupTablePgroongaSearch).toHaveBeenCalledTimes(count);
      await act(async () => {
        await api.request({ current: 3 }, { name: 'descend' });
      });
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1).slice(0, 5)).toEqual([
        expect.objectContaining({ current: 3, pageSize: 10 }),
        'en',
        source,
        'accepted',
        {},
      ]);
      await act(async () => {
        await api.reload();
      });
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('accepted');
      await userEvent.selectOptions(screen.getByLabelText('Classification'), 'C');
      await waitFor(() =>
        expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[0].classification).toEqual([
          { scope: 'classification', code: 'C', path: ['C'] },
        ]),
      );
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('accepted');
      api.setPageInfo.mockClear();
      await userEvent.click(screen.getByRole('button', { name: `search-${source}` }));
      await waitFor(() =>
        expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('draft'),
      );
      expect(api.setPageInfo).toHaveBeenCalledWith({ current: 1 });
      const listCount = mockGetUnitGroupTableAll.mock.calls.length;
      await userEvent.clear(input);
      await userEvent.click(screen.getByRole('button', { name: `search-${source}` }));
      await waitFor(() =>
        expect(mockGetUnitGroupTableAll.mock.calls.length).toBeGreaterThan(listCount),
      );
      expect(mockGetUnitGroupTableAll.mock.calls.at(-1)[3]).toBe(source);
    },
  );

  it('closes an empty selection without sending a reference', async () => {
    const onData = jest.fn();
    renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={onData} />);
    await userEvent.click(screen.getByRole('button', { name: 'Select' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Submit' }),
    );
    expect(onData).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('uses a body-mounted workspace modal and closes it without selecting a reference', async () => {
    mockWorkspaceMounted = true;
    const onData = jest.fn();
    const Component = require('@/pages/Unitgroups/Components/select/drawer').default;
    renderWithProviders(<Component buttonType='text' lang='en' onData={onData} />);
    await userEvent.click(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByTestId('workspace-modal')).toContainElement(screen.getByRole('dialog'));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'close' }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onData).not.toHaveBeenCalled();
  });

  it('keeps submitted keywords independent when switching tabs', async () => {
    renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={jest.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));
    await userEvent.type(screen.getByLabelText('tg'), 'accepted-tg');
    await userEvent.click(screen.getByRole('button', { name: 'search-tg' }));
    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('accepted-tg'),
    );
    await userEvent.clear(screen.getByLabelText('tg'));
    await userEvent.type(screen.getByLabelText('tg'), 'draft-tg');
    await userEvent.click(screen.getByRole('button', { name: 'Business Data' }));
    await userEvent.type(screen.getByLabelText('co'), 'accepted-co');
    await userEvent.click(screen.getByRole('button', { name: 'search-co' }));
    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('accepted-co'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'TianGong Data' }));
    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1).slice(2, 4)).toEqual([
        'tg',
        'accepted-tg',
      ]),
    );
    expect(screen.getByLabelText('tg')).toHaveValue('draft-tg');
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));
    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1).slice(2, 4)).toEqual([
        'tg',
        'accepted-tg',
      ]),
    );
    expect(screen.getByLabelText('tg')).toHaveValue('draft-tg');
  });

  it('invalidates an older response synchronously when a new keyword is submitted', async () => {
    renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={jest.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));
    await userEvent.type(screen.getByLabelText('tg'), 'old');
    await userEvent.click(screen.getByRole('button', { name: 'search-tg' }));
    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch.mock.calls.at(-1)[3]).toBe('old'),
    );
    const api = mockLatestDatasetSelectorTableProps.api;
    let resolveOld;
    mockGetUnitGroupTablePgroongaSearch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    );
    const oldRequest = api.request({ current: 2 });
    await userEvent.clear(screen.getByLabelText('tg'));
    await userEvent.type(screen.getByLabelText('tg'), 'new');
    // Hold the reload so the submit handler itself must invalidate the old request.
    api.reload.mockImplementationOnce(async () => undefined);
    await userEvent.click(screen.getByRole('button', { name: 'search-tg' }));
    resolveOld({ data: [{ id: 'stale' }], success: true });
    await expect(oldRequest).resolves.toEqual({ data: [], success: false });
  });

  it('loads tg data by default, supports tab switching/search, and submits the selected row', async () => {
    const onData = jest.fn();

    renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={onData} />);

    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));

    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'tg',
        [],
      ),
    );
    expect(screen.getByRole('button', { name: /TianGong Data/i })).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(screen.getByText('view unit-group-tg:1.0.0')).toBeInTheDocument();
    expect(screen.getByText('sup:kg')).toBeInTheDocument();
    expect(screen.getByTestId('all-versions')).toHaveAttribute('data-source', 'tg');
    expect(screen.getByTestId('all-versions')).toHaveAttribute('data-state-code', '');

    await userEvent.click(screen.getByRole('button', { name: /Business Data/i }));

    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'co',
        [],
      ),
    );

    await userEvent.type(screen.getByLabelText('co'), 'beta');
    await userEvent.click(screen.getByRole('button', { name: 'search-co' }));

    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        'en',
        'co',
        'beta',
        {},
      ),
    );

    await userEvent.click(screen.getByRole('button', { name: 'co:beta' }));
    await userEvent.click(screen.getByRole('button', { name: /^submit$/i }));

    expect(onData).toHaveBeenCalledWith('unit-group-co-search', '2.0.0');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Select Unit groups/i })).not.toBeInTheDocument(),
    );
  });

  it('loads and selects My Data only after the user explicitly switches tabs', async () => {
    const onData = jest.fn();

    renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={onData} />);

    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));

    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'tg',
        [],
      ),
    );
    expect(mockGetUnitGroupTableAll.mock.calls.some((call) => call[3] === 'my')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: /My Data/i }));

    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'my',
        [],
        0,
      ),
    );
    expect(screen.getByRole('button', { name: /My Data/i })).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('all-versions')).toHaveAttribute('data-source', 'my');
    expect(screen.getByTestId('all-versions')).toHaveAttribute('data-state-code', '0');
    expect(screen.queryByText('create-unit-group')).not.toBeInTheDocument();
    expect(screen.getByText('view unit-group-my:1.0.0')).toBeInTheDocument();
    expect(screen.getByTestId('all-versions-add-version-my')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('my'), 'owner-draft');
    await userEvent.click(screen.getByRole('button', { name: 'search-my' }));

    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        'en',
        'my',
        'owner-draft',
        {},
        0,
      ),
    );

    await userEvent.click(screen.getByRole('button', { name: 'my:owner-draft' }));
    await userEvent.click(screen.getByRole('button', { name: /^submit$/i }));

    expect(onData).toHaveBeenCalledWith('unit-group-my-search', '2.0.0');
  });

  it('loads and searches the selected Team Data scope', async () => {
    renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={jest.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));
    await userEvent.click(screen.getByRole('button', { name: /Team Data/i }));

    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'te',
        '',
      ),
    );
    expect(screen.getByRole('button', { name: /Team Data/i })).toHaveAttribute(
      'data-active',
      'true',
    );

    await userEvent.type(screen.getByLabelText('te'), 'team-unit');
    await userEvent.click(screen.getByRole('button', { name: 'search-te' }));

    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        'en',
        'te',
        'team-unit',
        {},
      ),
    );
    expect(screen.getByRole('button', { name: 'te:team-unit' })).toBeInTheDocument();
  });

  it('supports icon trigger, tg search, reopen reset, and all close paths', async () => {
    const onData = jest.fn();

    renderWithProviders(
      <UnitgroupsSelectDrawer
        buttonType='icon'
        buttonText='pick-unitgroup'
        lang='en'
        onData={onData}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /pick-unitgroup/i }));

    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'tg',
        [],
      ),
    );

    mockGetUnitGroupTableAll.mockClear();
    mockGetUnitGroupTablePgroongaSearch.mockClear();

    await userEvent.click(screen.getByRole('button', { name: /Business Data/i }));
    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'co',
        [],
      ),
    );

    await userEvent.click(screen.getByRole('button', { name: /TianGong Data/i }));
    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'tg',
        [],
      ),
    );

    await userEvent.type(screen.getByLabelText('tg'), 'alpha');
    await userEvent.click(screen.getByRole('button', { name: 'search-tg' }));

    await waitFor(() =>
      expect(mockGetUnitGroupTablePgroongaSearch).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        'en',
        'tg',
        'alpha',
        {},
      ),
    );

    await userEvent.click(screen.getByRole('button', { name: 'tg:alpha' }));
    expect(screen.getByRole('button', { name: 'tg:alpha' })).toHaveAttribute(
      'data-selected',
      'true',
    );

    await userEvent.click(screen.getByRole('button', { name: /close-icon/i }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Select Unit groups/i })).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: /pick-unitgroup/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'tg:alpha' })).toHaveAttribute(
        'data-selected',
        'false',
      ),
    );

    await userEvent.click(screen.getByRole('button', { name: 'close' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Select Unit groups/i })).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: /pick-unitgroup/i }));
    await screen.findByRole('dialog', { name: /Select Unit groups/i });
    await userEvent.click(screen.getByRole('button', { name: /^cancel$/i }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Select Unit groups/i })).not.toBeInTheDocument(),
    );
    expect(onData).not.toHaveBeenCalled();
  });

  it('selects a concrete version from the all-versions drawer entry', async () => {
    const onData = jest.fn();

    renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={onData} />);

    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));

    await waitFor(() =>
      expect(mockGetUnitGroupTableAll).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 10 }),
        {},
        'en',
        'tg',
        [],
      ),
    );

    const allVersionActions = screen.getByTestId('all-version-operation-render');
    expect(allVersionActions).toHaveTextContent('view unit-group-tg-version:0.9.0');
    expect(screen.getByTestId('all-versions-add-version-tg')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /invalid version/i }));
    expect(onData).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /Select Unit groups/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /select historical version/i }));

    expect(onData).toHaveBeenCalledWith('unit-group-tg-version', '0.9.0');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Select Unit groups/i })).not.toBeInTheDocument(),
    );
  });

  it('falls back to the default icon tooltip text and placeholder reference unit', async () => {
    mockGetUnitGroupTableAll.mockImplementation(
      async (_params: any, _sort: any, _lang: string, dataSource: string) => ({
        data: [
          {
            id: `unit-group-${dataSource}`,
            version: '1.0.0',
            name: `${dataSource} unit group`,
            refUnitName: undefined,
            refUnitGeneralComment: undefined,
            classification: 'classification',
            modifiedAt: '2024-01-01',
          },
        ],
        success: true,
      }),
    );

    renderWithProviders(<UnitgroupsSelectDrawer buttonType='icon' lang='en' onData={jest.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /^select$/i }));

    expect(await screen.findByText('sup:-')).toBeInTheDocument();
  });
  it.each([
    ['tg', 'TianGong Data'],
    ['co', 'Business Data'],
    ['my', 'My Data'],
    ['te', 'Team Data'],
  ])(
    'clears exact-version selection and resets the %s query when classification changes',
    async (source, tabTitle) => {
      const row = {
        id: 'same-dataset',
        version: '01.00.000',
        name: 'Dataset row',
        shortName: 'Dataset row',
        classification: 'Class C',
        email: 'dataset@example.com',
        publicationType: 'report',
        refUnitRes: { name: [], refUnitName: 'unit', refUnitGeneralComment: '' },
      };
      mockGetUnitGroupTableAll.mockResolvedValue({ data: [row], success: true });
      const onData = jest.fn();
      renderWithProviders(<UnitgroupsSelectDrawer buttonType='text' lang='en' onData={onData} />);
      await userEvent.click(screen.getByRole('button', { name: /^select$/i }));
      if (source !== 'tg') await userEvent.click(screen.getByRole('button', { name: tabTitle }));
      await waitFor(() => expect(mockGetUnitGroupTableAll.mock.calls.at(-1)[3]).toBe(source));
      await userEvent.click(await screen.findByRole('button', { name: 'Dataset row' }));
      expect(mockLatestDatasetSelectorTableProps.rowSelection.selectedRowKeys).toEqual([
        'same-dataset:01.00.000',
      ]);
      expect(mockLatestDatasetSelectorTableProps.rowKey(row)).toBe('same-dataset:01.00.000');
      expect(mockLatestDatasetSelectorTableProps.rowKey({ ...row, version: '02.00.000' })).toBe(
        'same-dataset:02.00.000',
      );
      const api = mockLatestDatasetSelectorTableProps.api;
      api.setPageInfo.mockClear();
      await userEvent.selectOptions(screen.getByLabelText('Classification'), 'C');
      await waitFor(() =>
        expect(mockGetUnitGroupTableAll.mock.calls.at(-1)[0].classification).toEqual([
          { scope: 'classification', code: 'C', path: ['C'] },
        ]),
      );
      expect(mockLatestDatasetSelectorTableProps.rowSelection.selectedRowKeys).toEqual([]);
      expect(api.setPageInfo).toHaveBeenCalledWith({ current: 1 });
      expect(mockGetUnitGroupTableAll.mock.calls.at(-1)[3]).toBe(source);
      await userEvent.selectOptions(screen.getByLabelText('Classification'), '');
      await waitFor(() =>
        expect(mockGetUnitGroupTableAll.mock.calls.at(-1)[0].classification).toEqual([]),
      );
      expect(onData).not.toHaveBeenCalled();
    },
  );
});

jest.mock('@/components/DatasetClassificationFilter', () => ({
  __esModule: true,
  default: ({ value = [], onChange }: any) => (
    <select
      aria-label='Classification'
      value={value[0]?.code ?? ''}
      onChange={(event) =>
        onChange(
          event.target.value
            ? [{ scope: 'classification', code: event.target.value, path: [event.target.value] }]
            : [],
        )
      }
    >
      <option value=''>All classifications</option>
      <option value='C'>Classification C</option>
    </select>
  ),
}));
