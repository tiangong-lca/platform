// @ts-nocheck
import IoPortSelect, {
  getFolwypeOfDataSetOptions,
} from '@/pages/LifeCycleModels/Components/toolbar/Exchange/ioPortSelect';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor } from '../../../../../../helpers/testUtils';

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
};

const mockGetProcessDetail = jest.fn();
const mockGetProcessExchange = jest.fn();
const mockGetLangText = jest.fn((value: any) =>
  Array.isArray(value)
    ? value.map((item) => item?.['#text'] ?? '').join(',')
    : (value?.label ?? value ?? '-'),
);
const mockGetUnitData = jest.fn();
const mockGenProcessExchangeTableData = jest.fn((data) =>
  data.map((row) => ({
    key: `${row.exchangeDirection}:${row.referenceToFlowDataSet?.['@refObjectId']}`,
    exchangeDirection: row.exchangeDirection,
    dataSetInternalID: row['@dataSetInternalID'],
    referenceToFlowDataSet: 'Flow',
  })),
);
const mockGenProcessFromData = jest.fn();

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => <span>{defaultMessage ?? id}</span>,
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  CloseOutlined: () => <span>close</span>,
}));

jest.mock('@/style/custom.less', () => ({
  __esModule: true,
  default: { footer_right: 'footer-right' },
}));

jest.mock('@/pages/Flows/Components/optiondata', () => ({
  __esModule: true,
  flowTypeOptions: [{ value: 'product', label: 'Product Flow' }],
  myFlowTypeOptions: [{ value: 'waste', label: 'Waste Flow' }],
}));

jest.mock('@/components/AlignedNumber', () => ({
  __esModule: true,
  default: ({ value }: any) => <span>{value}</span>,
}));

jest.mock('@/components/QuantitativeReferenceIcon', () => ({
  __esModule: true,
  default: ({ value }: any) => <span>{value ? 'quantitative-yes' : 'quantitative-no'}</span>,
}));

jest.mock('@/pages/Processes/Components/Exchange/view', () => ({
  __esModule: true,
  default: ({ id, lang, buttonType }: any) => (
    <span>{`exchange-view:${id}:${lang}:${buttonType}`}</span>
  ),
}));

jest.mock('@/services/processes/api', () => ({
  __esModule: true,
  getProcessDetail: (...args: any[]) => mockGetProcessDetail(...args),
  getProcessExchange: (...args: any[]) => mockGetProcessExchange(...args),
}));

jest.mock('@/services/processes/util', () => ({
  __esModule: true,
  genProcessExchangeTableData: (...args: any[]) => mockGenProcessExchangeTableData(...args),
  genProcessFromData: (...args: any[]) => mockGenProcessFromData(...args),
}));

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  getLangText: (...args: any[]) => mockGetLangText(...args),
  getUnitData: (...args: any[]) => mockGetUnitData(...args),
}));

jest.mock('@ant-design/pro-components', () => {
  const React = require('react');

  const ProTable = ({ actionRef, request, columns, rowSelection }: any) => {
    const [rows, setRows] = React.useState<any[]>([]);
    const requestRef = React.useRef(request);
    requestRef.current = request;

    const reload = jest.fn(() =>
      Promise.resolve()
        .then(() => requestRef.current({ pageSize: 10, current: 1 }))
        .then((result: any) => {
          setRows(result?.data ?? []);
        }),
    );

    React.useLayoutEffect(() => {
      if (actionRef) {
        actionRef.current = { reload };
      }
    }, [actionRef, reload]);

    return (
      <div>
        <div data-testid='selected-keys'>{JSON.stringify(rowSelection?.selectedRowKeys ?? [])}</div>
        <button type='button' onClick={() => rowSelection.onChange(rows.map(({ key }) => key))}>
          Select all
        </button>
        <button type='button' onClick={() => rowSelection.onChange([])}>
          Clear
        </button>
        {rows.map((row, rowIndex) => (
          <div key={row.dataSetInternalID ?? rowIndex}>
            {columns.map((column: any, columnIndex: number) => (
              <div key={`${column.dataIndex ?? columnIndex}`}>
                {column.render
                  ? column.render(row[column.dataIndex], row, rowIndex)
                  : row[column.dataIndex]}
              </div>
            ))}
            <button
              type='button'
              onClick={() => rowSelection?.onChange?.([row.key])}
            >{`select:${row.key}`}</button>
          </div>
        ))}
      </div>
    );
  };

  return {
    __esModule: true,
    ActionType: {},
    ProColumns: {},
    ProTable,
  };
});

jest.mock('antd', () => {
  const { toText } = require('../../../../../../helpers/nodeToText');

  const Button = ({ children, onClick, disabled = false, icon }: any) => (
    <button type='button' disabled={disabled} onClick={disabled ? undefined : onClick}>
      {icon}
      {toText(children)}
    </button>
  );

  const Drawer = ({ open, title, extra, children, onClose, footer, getContainer }: any) =>
    open ? (
      <section role='dialog' aria-label={toText(title) || 'drawer'}>
        <header>
          <div>{extra}</div>
          <button type='button' onClick={onClose}>
            close
          </button>
        </header>
        <div data-testid='drawer-container'>{getContainer?.() ? 'has-container' : 'missing'}</div>
        <div>{children}</div>
        <footer>{footer}</footer>
      </section>
    ) : null;

  const Space = ({ children, className }: any) => <div className={className}>{children}</div>;
  const Tooltip = ({ children }: any) => <>{children}</>;

  return {
    __esModule: true,
    Button,
    Drawer,
    Space,
    Tooltip,
  };
});

describe('LifeCycleModelIoPortSelect', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetProcessDetail.mockResolvedValue({
      data: {
        json: {
          processDataSet: {
            mocked: true,
          },
        },
      },
    });
    mockGenProcessFromData.mockReturnValue({
      exchanges: {
        exchange: [
          {
            exchangeDirection: 'input',
            referenceToFlowDataSet: { '@refObjectId': 'flow-single' },
          },
          {
            exchangeDirection: 'input',
            referenceToFlowDataSet: [{ '@refObjectId': 'flow-array' }],
          },
          {
            exchangeDirection: 'output',
            referenceToFlowDataSet: { '@refObjectId': 'flow-output' },
          },
        ],
      },
    });
    mockGetProcessExchange.mockResolvedValue({
      data: [
        {
          key: 'INPUT:flow-single',
          dataSetInternalID: 'exchange-1',
          referenceToFlowDataSet: 'Flow 1',
          typeOfDataSet: 'product',
          referenceToFlowDataSetVersion: '1.0.0',
          meanAmount: 10,
          resultingAmount: 12,
          dataDerivationTypeStatus: 'measured',
          refUnitRes: {
            name: [{ '@xml:lang': 'en', '#text': 'Kilogram' }],
            refUnitName: 'kg',
            refUnitGeneralComment: [{ '@xml:lang': 'en', '#text': 'Mass unit' }],
          },
          quantitativeReference: true,
        },
        {
          key: 'INPUT:ignored:flow-array',
          dataSetInternalID: 'exchange-2',
          referenceToFlowDataSet: 'Flow 2',
          typeOfDataSet: 'waste',
          referenceToFlowDataSetVersion: '2.0.0',
          meanAmount: 1,
          resultingAmount: 2,
          dataDerivationTypeStatus: 'estimated',
          refUnitRes: {
            name: [{ '@xml:lang': 'en', '#text': 'Piece' }],
            refUnitName: 'pc',
            refUnitGeneralComment: [{ '@xml:lang': 'en', '#text': 'Count unit' }],
          },
          quantitativeReference: false,
        },
      ],
      page: 1,
      success: true,
      total: 2,
    });
    mockGetUnitData.mockImplementation(async (_type: string, data: any[]) => data);
  });

  it('maps flow type labels and falls back for unknown types', () => {
    expect(getFolwypeOfDataSetOptions('product')).toBe('Product Flow');
    expect(getFolwypeOfDataSetOptions('waste')).toBe('Waste Flow');
    expect(getFolwypeOfDataSetOptions('unknown')).toBe('-');
  });

  it('keeps legacy port IDs attached to the selected exchanges', async () => {
    const onData = jest.fn();
    const onDrawerVisible = jest.fn();

    render(
      <IoPortSelect
        node={
          {
            data: { id: 'process-1', version: '1.0.0' },
            ports: {
              items: [
                { id: 'INPUT:flow-single' },
                { id: 'INPUT:ignored:flow-array' },
                { id: 'OUTPUT:flow-output' },
              ],
            },
          } as any
        }
        lang='en'
        direction='Input'
        drawerVisible
        onData={onData}
        onDrawerVisible={onDrawerVisible}
      />,
    );

    await waitFor(() => expect(mockGetProcessDetail).toHaveBeenCalledWith('process-1', '1.0.0'));
    await waitFor(() =>
      expect(screen.getByTestId('selected-keys')).toHaveTextContent(
        '["INPUT:flow-single","INPUT:ignored:flow-array"]',
      ),
    );

    expect(await screen.findByText('Product Flow')).toBeInTheDocument();
    expect(screen.getByText('Waste Flow')).toBeInTheDocument();
    expect(screen.getByText('exchange-view:exchange-1:en:icon')).toBeInTheDocument();
    expect(screen.getByTestId('drawer-container')).toHaveTextContent('has-container');

    await userEvent.click(screen.getByRole('button', { name: 'select:INPUT:ignored:flow-array' }));
    await waitFor(() =>
      expect(screen.getByTestId('selected-keys')).toHaveTextContent('["INPUT:ignored:flow-array"]'),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onData).toHaveBeenCalledWith({
      selectedRowData: [
        {
          portId: 'INPUT:ignored:flow-array',
          exchangeDirection: 'input',
          referenceToFlowDataSet: [{ '@refObjectId': 'flow-array' }],
        },
      ],
    });
    expect(onDrawerVisible).toHaveBeenCalledWith(false);
  });

  it.each(['Input', 'Output'])(
    'selects one, both or neither of two %s exchanges of one flow',
    async (direction) => {
      const onData = jest.fn();
      const rows = ['0', '15'].map((id, index) => ({
        '@dataSetInternalID': id,
        exchangeDirection: direction,
        referenceToFlowDataSet: { '@refObjectId': 'same-flow', '@version': '03.00.004' },
        resultingAmount: 2 + index,
      }));
      mockGenProcessFromData.mockReturnValue({ exchanges: { exchange: rows } });
      mockGetProcessExchange.mockImplementation(async (data) => ({
        data,
        success: true,
        total: data.length,
      }));
      const [first, second] = rows.map(
        (row) => `${direction.toUpperCase()}:exchange-${row['@dataSetInternalID']}:same-flow`,
      );
      const props = {
        lang: 'en',
        direction,
        drawerVisible: true,
        onData,
        onDrawerVisible: jest.fn(),
      };
      const { rerender } = render(
        <IoPortSelect
          {...props}
          node={{ data: { id: 'test', version: '1' }, ports: { items: [] } }}
        />,
      );

      const submit = screen.getByRole('button', { name: 'Submit' });
      await userEvent.click(await screen.findByRole('button', { name: `select:${second}` }));
      expect(screen.getByText('Flow #0')).toBeInTheDocument();
      expect(screen.getByText('Flow #15')).toBeInTheDocument();
      await userEvent.click(submit);
      expect(onData).toHaveBeenLastCalledWith({
        selectedRowData: [{ ...rows[1], portId: second }],
      });
      await userEvent.click(screen.getByRole('button', { name: 'Select all' }));
      await userEvent.click(submit);
      expect(onData).toHaveBeenLastCalledWith({
        selectedRowData: [
          { ...rows[0], portId: first },
          { ...rows[1], portId: second },
        ],
      });
      await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
      await userEvent.click(submit);
      expect(onData).toHaveBeenLastCalledWith({ selectedRowData: [] });

      rerender(
        <IoPortSelect
          {...props}
          node={{
            data: { id: 'test', version: '1' },
            ports: { items: [{ id: second, data: { exchangeInternalId: '15' } }] },
          }}
        />,
      );
      await waitFor(() =>
        expect(screen.getByTestId('selected-keys')).toHaveTextContent(JSON.stringify([second])),
      );
    },
  );

  it('does not request process data while the drawer is closed', () => {
    render(
      <IoPortSelect
        node={{ data: { id: 'process-1', version: '1.0.0' }, ports: { items: [] } } as any}
        lang='en'
        direction='Input'
        drawerVisible={false}
        onData={jest.fn()}
        onDrawerVisible={jest.fn()}
      />,
    );

    expect(mockGetProcessDetail).not.toHaveBeenCalled();
    expect(mockGetProcessExchange).not.toHaveBeenCalled();
  });

  it('ignores a slower detail response after the node, version, and direction change', async () => {
    const requestA = deferred<any>();
    const requestB = deferred<any>();
    mockGetProcessDetail.mockImplementation((processId: string) =>
      processId === 'process-a' ? requestA.promise : requestB.promise,
    );
    mockGenProcessFromData.mockImplementation((data: any) => ({
      exchanges: {
        exchange: [
          {
            marker: data.marker,
            exchangeDirection: data.marker === 'B' ? 'output' : 'input',
            referenceToFlowDataSet: { '@refObjectId': `flow-${data.marker}` },
          },
        ],
      },
    }));

    const commonProps = {
      lang: 'en',
      drawerVisible: true,
      onData: jest.fn(),
      onDrawerVisible: jest.fn(),
    };
    const { rerender } = render(
      <IoPortSelect
        {...commonProps}
        node={{
          data: { id: 'process-a', version: '1.0.0' },
          ports: { items: [{ id: 'INPUT:flow-A' }] },
        }}
        direction='Input'
      />,
    );

    await waitFor(() => expect(mockGetProcessDetail).toHaveBeenCalledWith('process-a', '1.0.0'));

    rerender(
      <IoPortSelect
        {...commonProps}
        node={{
          data: { id: 'process-b', version: '2.0.0' },
          ports: { items: [{ id: 'OUTPUT:flow-B' }] },
        }}
        direction='Output'
      />,
    );

    await waitFor(() => expect(mockGetProcessDetail).toHaveBeenCalledWith('process-b', '2.0.0'));

    await act(async () => {
      requestB.resolve({ data: { json: { processDataSet: { marker: 'B' } } } });
      await requestB.promise;
    });
    await waitFor(() => expect(mockGenProcessFromData).toHaveBeenCalledWith({ marker: 'B' }));
    expect(screen.getByTestId('selected-keys')).toHaveTextContent('["OUTPUT:flow-B"]');

    const acceptedDetailCount = mockGenProcessFromData.mock.calls.length;
    await act(async () => {
      requestA.resolve({ data: { json: { processDataSet: { marker: 'A' } } } });
      await requestA.promise;
    });

    expect(mockGenProcessFromData).not.toHaveBeenCalledWith({ marker: 'A' });
    expect(mockGenProcessFromData).toHaveBeenCalledTimes(acceptedDetailCount);
  });

  it.each([true, false])(
    'keeps submission disabled when process data is missing (success %s)',
    async (success) => {
      const pending = deferred<any>();
      mockGetProcessDetail.mockReturnValueOnce(pending.promise);
      const onData = jest.fn();
      render(
        <IoPortSelect
          node={{
            data: { id: 'missing', version: '1.0' },
            ports: { items: [{ id: 'OUTPUT:flow', group: 'groupOutput' }] },
          }}
          lang='en'
          direction='Output'
          drawerVisible
          onData={onData}
          onDrawerVisible={jest.fn()}
        />,
      );
      const submit = screen.getByRole('button', { name: 'Submit' });
      expect(submit).toBeDisabled();
      await act(async () => {
        pending.resolve({ data: null, success });
        await pending.promise;
      });
      expect(submit).toBeDisabled();
      await userEvent.click(submit);
      expect(onData).not.toHaveBeenCalled();
    },
  );

  it('allows clearing the selection for a valid empty exchange list', async () => {
    const onData = jest.fn();

    mockGetProcessDetail.mockResolvedValue({
      data: {
        json: { processDataSet: {} },
      },
    });
    mockGenProcessFromData.mockReturnValue({});

    render(
      <IoPortSelect
        node={{ data: {}, ports: { items: [] } } as any}
        lang='en'
        direction='Input'
        drawerVisible
        onData={onData}
        onDrawerVisible={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockGetProcessDetail).toHaveBeenCalledWith('', ''));
    await waitFor(() => expect(mockGetProcessExchange).toHaveBeenCalled());

    expect(screen.getByTestId('selected-keys')).toHaveTextContent('[]');

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onData).toHaveBeenCalledWith({ selectedRowData: [] });
  });

  it('submits fallback exchange keys when direction and flow refs are missing', async () => {
    const onData = jest.fn();

    mockGenProcessFromData.mockReturnValue({
      exchanges: {
        exchange: [{}],
      },
    });
    mockGetProcessExchange.mockResolvedValue({
      data: [
        {
          key: '-:-',
          dataSetInternalID: 'exchange-fallback',
          referenceToFlowDataSet: 'Fallback flow',
          referenceToFlowDataSetVersion: '0.0.0',
          meanAmount: 0,
          resultingAmount: 0,
          dataDerivationTypeStatus: 'unknown',
          quantitativeReference: false,
        },
      ],
      page: 1,
      success: true,
      total: 1,
    });
    mockGetUnitData.mockImplementation(async (_type: string, data: any[]) => data);

    render(
      <IoPortSelect
        node={{ data: { id: 'process-1', version: '1.0.0' }, ports: { items: [] } } as any}
        lang='en'
        direction='Output'
        drawerVisible
        onData={onData}
        onDrawerVisible={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockGetProcessExchange).toHaveBeenCalled());
    expect(await screen.findByText('Fallback flow')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'select:-:-' }));
    await waitFor(() => expect(screen.getByTestId('selected-keys')).toHaveTextContent('["-:-"]'));

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onData).toHaveBeenCalledWith({ selectedRowData: [] });
  });

  it('falls back to an empty table when unit enrichment returns no rows', async () => {
    mockGetUnitData.mockResolvedValue(undefined);

    render(
      <IoPortSelect
        node={{ data: { id: 'process-1', version: '1.0.0' }, ports: { items: [] } } as any}
        lang='en'
        direction='Input'
        drawerVisible
        onData={jest.fn()}
        onDrawerVisible={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockGetProcessExchange).toHaveBeenCalled());
    expect(
      screen.queryByRole('button', { name: 'select:INPUT:flow-single' }),
    ).not.toBeInTheDocument();
  });

  it('rejects a table response that finishes after the drawer is unmounted', async () => {
    const pendingUnits = deferred<any>();
    mockGetUnitData.mockReturnValueOnce(pendingUnits.promise);

    const { unmount } = render(
      <IoPortSelect
        node={{ data: { id: 'process-1', version: '1.0.0' }, ports: { items: [] } } as any}
        lang='en'
        direction='Input'
        drawerVisible
        onData={jest.fn()}
        onDrawerVisible={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockGetUnitData).toHaveBeenCalled());
    unmount();

    await act(async () => {
      pendingUnits.resolve([{ dataSetInternalID: 'stale-exchange' }]);
      await pendingUnits.promise;
      await Promise.resolve();
    });
  });
});
