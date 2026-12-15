// @ts-nocheck
import { withExchangePortKeys } from '@/pages/LifeCycleModels/Components/toolbar/utils/exchangePorts';
import IoPortView from '@/pages/LifeCycleModels/Components/toolbar/Exchange/ioPortView';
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
const mockGetFolwypeOfDataSetOptions = jest.fn((value: string) => `type:${value}`);

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => <span>{defaultMessage ?? id}</span>,
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  CloseOutlined: () => <span>close</span>,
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

jest.mock('@/pages/LifeCycleModels/Components/toolbar/Exchange/ioPortSelect', () => ({
  __esModule: true,
  getFolwypeOfDataSetOptions: (...args: any[]) => mockGetFolwypeOfDataSetOptions(...args),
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
        {rows.map((row, rowIndex) => (
          <div key={row.dataSetInternalID ?? rowIndex}>
            {columns.map((column: any, columnIndex: number) => (
              <div key={`${column.dataIndex ?? columnIndex}`}>
                {column.render
                  ? column.render(row[column.dataIndex], row, rowIndex)
                  : row[column.dataIndex]}
              </div>
            ))}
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
  const React = require('react');
  const { toText } = require('../../../../../../helpers/nodeToText');

  const Button = ({ children, onClick, disabled = false, icon }: any) => (
    <button type='button' disabled={disabled} onClick={disabled ? undefined : onClick}>
      {icon}
      {toText(children)}
    </button>
  );

  const Drawer = ({ open, title, extra, children, onClose, getContainer }: any) =>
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
      </section>
    ) : null;

  const Space = ({ children }: any) => <div>{children}</div>;
  const Tooltip = ({ children }: any) => <>{children}</>;

  return {
    __esModule: true,
    Button,
    Drawer,
    Space,
    Tooltip,
  };
});

describe('LifeCycleModelIoPortView', () => {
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
            '@dataSetInternalID': 'exchange-raw-1',
            exchangeDirection: 'Input',
            referenceToFlowDataSet: { '@refObjectId': 'flow-1' },
          },
        ],
      },
    });
    mockGetProcessExchange.mockResolvedValue({
      data: [
        {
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
          functionalUnitOrOther: 'functional-unit',
        },
      ],
      page: 1,
      success: true,
      total: 1,
    });
    mockGetUnitData.mockImplementation(async (_type: string, data: any[]) => data);
  });

  it('returns an empty table during the initial request before process details arrive', () => {
    expect(withExchangePortKeys([], undefined)).toEqual([]);
  });

  it('loads process exchanges and renders lifecycle-specific columns when the drawer is opened', async () => {
    const onDrawerVisible = jest.fn();

    render(
      <IoPortView
        node={
          {
            data: { id: 'process-1', version: '1.0.0' },
            ports: { items: [{ id: 'INPUT:flow-1' }, { id: 'OUTPUT:flow-1' }] },
          } as any
        }
        lang='en'
        direction='Input'
        drawerVisible
        onDrawerVisible={onDrawerVisible}
      />,
    );

    await waitFor(() => expect(mockGetProcessDetail).toHaveBeenCalledWith('process-1', '1.0.0'));
    await waitFor(() => expect(mockGetProcessExchange).toHaveBeenCalled());

    expect(mockGenProcessExchangeTableData).toHaveBeenCalled();
    expect(mockGetProcessExchange).toHaveBeenCalledWith(expect.any(Array), 'Input', {
      current: 1,
      pageSize: 10,
    });
    expect(mockGetUnitData).toHaveBeenCalledWith(
      'flow',
      expect.arrayContaining([
        expect.objectContaining({
          dataSetInternalID: 'exchange-1',
        }),
      ]),
    );
    expect(screen.getByTestId('selected-keys')).toHaveTextContent('["INPUT:flow-1"]');
    expect(screen.getByTestId('drawer-container')).toHaveTextContent('has-container');
    expect(await screen.findByText('type:product')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(
      screen.getAllByText((_, element) => element?.textContent === 'Kilogram (kg)')[0],
    ).toBeInTheDocument();
    expect(screen.getByText('quantitative-yes')).toBeInTheDocument();
    expect(screen.getByText('exchange-view:exchange-1:en:icon')).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: /close/i })[0]);
    expect(onDrawerVisible).toHaveBeenCalledWith(false);
  });

  it('matches the saved exchange in the read-only table when two outputs use the same flow', async () => {
    const id = 'OUTPUT:exchange-7:same-flow';
    mockGenProcessFromData.mockReturnValue({
      exchanges: {
        exchange: ['7', '3'].map((internalId) => ({
          '@dataSetInternalID': internalId,
          exchangeDirection: 'Output',
          referenceToFlowDataSet: { '@refObjectId': 'same-flow' },
        })),
      },
    });
    render(
      <IoPortView
        node={{
          data: { id: 'test', version: '1' },
          ports: { items: [{ id, group: 'groupOutput', data: { exchangeInternalId: '7' } }] },
        }}
        lang='en'
        direction='Output'
        drawerVisible
        onDrawerVisible={jest.fn()}
      />,
    );
    await waitFor(() =>
      expect(mockGetProcessExchange).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            key: id,
            dataSetInternalID: '7',
            referenceToFlowDataSet: 'Flow #7',
          }),
          expect.objectContaining({ key: 'OUTPUT:exchange-3:same-flow', dataSetInternalID: '3' }),
        ],
        'Output',
        expect.anything(),
      ),
    );
    expect(screen.getByTestId('selected-keys')).toHaveTextContent(JSON.stringify([id]));
  });

  it('does not show a removed exchange as selected when its sibling is the only remaining row', async () => {
    mockGenProcessFromData.mockReturnValue({
      exchanges: {
        exchange: [
          {
            '@dataSetInternalID': '2',
            exchangeDirection: 'Input',
            referenceToFlowDataSet: { '@refObjectId': 'flow' },
          },
        ],
      },
    });
    render(
      <IoPortView
        node={{
          data: { id: 'test', version: '1' },
          ports: {
            items: [{ id: 'INPUT:flow', group: 'groupInput', data: { exchangeInternalId: '1' } }],
          },
        }}
        lang='en'
        direction='Input'
        drawerVisible
        onDrawerVisible={jest.fn()}
      />,
    );
    await waitFor(() => expect(mockGetProcessExchange).toHaveBeenCalled());
    expect(screen.getByTestId('selected-keys')).toHaveTextContent('[]');
  });

  it('does not request process data while the drawer is closed', () => {
    render(
      <IoPortView
        node={{ data: { id: 'process-1', version: '1.0.0' }, ports: { items: [] } } as any}
        lang='en'
        direction='Output'
        drawerVisible={false}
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
            exchangeDirection: data.marker === 'B' ? 'output' : 'input',
            referenceToFlowDataSet: { '@refObjectId': `flow-${data.marker}` },
          },
        ],
      },
    }));

    const commonProps = {
      lang: 'en',
      drawerVisible: true,
      onDrawerVisible: jest.fn(),
    };
    const { rerender } = render(
      <IoPortView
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
      <IoPortView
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

  it('falls back to empty ids, empty exchange payloads, and default type labels', async () => {
    mockGetProcessDetail.mockResolvedValue({
      data: {
        json: {},
      },
    });
    mockGenProcessFromData.mockReturnValue({});
    mockGetProcessExchange.mockResolvedValue({
      data: [
        {
          dataSetInternalID: 'exchange-fallback',
          referenceToFlowDataSet: 'Flow fallback',
          referenceToFlowDataSetVersion: '',
          meanAmount: 0,
          resultingAmount: 0,
          dataDerivationTypeStatus: 'estimated',
          quantitativeReference: false,
        },
      ],
      page: 1,
      success: true,
      total: 1,
    });
    mockGetUnitData.mockImplementation(async (_type: string, data: any[]) => data);

    render(
      <IoPortView
        node={{ data: {}, ports: { items: [{}, { id: 'port-2' }] } } as any}
        lang='en'
        direction='Input'
        drawerVisible
        onDrawerVisible={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockGetProcessDetail).toHaveBeenCalledWith('', ''));
    await waitFor(() => expect(mockGetProcessExchange).toHaveBeenCalled());

    expect(screen.getByTestId('selected-keys')).toHaveTextContent('[]');
    expect(await screen.findByText('type:')).toBeInTheDocument();
    expect(mockGetFolwypeOfDataSetOptions).toHaveBeenCalledWith('');
    expect(screen.getByText('quantitative-no')).toBeInTheDocument();
  });

  it('falls back to empty selected keys and unit rows when lookups return nothing', async () => {
    mockGetUnitData.mockResolvedValue(undefined);

    render(
      <IoPortView
        node={{ data: { id: 'process-1', version: '1.0.0' } } as any}
        lang='en'
        direction='Output'
        drawerVisible
        onDrawerVisible={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockGetProcessExchange).toHaveBeenCalled());

    expect(screen.getByTestId('selected-keys')).toHaveTextContent('[]');
    expect(screen.queryByText('exchange-view:exchange-1:en:icon')).not.toBeInTheDocument();
  });

  it('rejects a table response that finishes after the drawer is unmounted', async () => {
    const pendingUnits = deferred<any>();
    mockGetUnitData.mockReturnValueOnce(pendingUnits.promise);

    const { unmount } = render(
      <IoPortView
        node={{ data: { id: 'process-1', version: '1.0.0' }, ports: { items: [] } } as any}
        lang='en'
        direction='Output'
        drawerVisible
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
