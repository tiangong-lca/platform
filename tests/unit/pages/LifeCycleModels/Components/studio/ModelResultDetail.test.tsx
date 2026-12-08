import ModelResultDetail from '@/pages/LifeCycleModels/Components/studio/ModelResultDetail';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { getProcessDetail } from '@/services/processes/api';
import { genProcessFromData, genProcessExchangeTableData } from '@/services/processes/util';
import { getUnitData } from '@/services/general/util';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ConfigProvider } from 'antd';

const mockMessages = {
  ...jest.requireActual('@/locales/en-US/component').default,
  ...jest.requireActual('@/locales/en-US/pages_general').default,
  ...jest.requireActual('@/locales/en-US/pages_process').default,
};
jest.mock('umi', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id, defaultMessage }: any) => mockMessages[id] ?? defaultMessage ?? id,
  }),
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
}));
jest.mock('@/services/processes/api', () => ({ getProcessDetail: jest.fn() }));
jest.mock('@/services/processes/util', () => ({
  genProcessFromData: jest.fn((data) => data),
  genProcessExchangeTableData: jest.fn((data) =>
    (Array.isArray(data) ? data : []).map((exchange: any) => ({
      key: `${String(exchange.exchangeDirection).toUpperCase()}:${exchange.referenceToFlowDataSet['@refObjectId']}`,
      dataSetInternalID: exchange['@dataSetInternalID'],
      exchangeDirection: exchange.exchangeDirection,
      referenceToFlowDataSet:
        exchange.referenceToFlowDataSet['common:shortDescription'][0]['#text'],
      referenceToFlowDataSetId: exchange.referenceToFlowDataSet['@refObjectId'],
      referenceToFlowDataSetVersion: exchange.referenceToFlowDataSet['@version'],
      meanAmount: exchange.meanAmount,
      resultingAmount: exchange.resultingAmount,
      quantitativeReference: exchange.quantitativeReference,
      typeOfDataSet: exchange.typeOfDataSet,
    })),
  ),
}));
jest.mock('@/services/general/util', () => ({
  ...jest.requireActual('@/services/general/util'),
  getUnitData: jest.fn(async (_type, rows) =>
    rows.map((row: any) => ({ ...row, refUnitRes: { refUnitName: 'kWh' } })),
  ),
}));
jest.mock('@/pages/Processes/Components/finalResultsPanel', () => ({
  __esModule: true,
  default: ({ id, version }: any) => (
    <div data-testid='final-source-results'>{`${id}:${version}`}</div>
  ),
}));
jest.mock('@/pages/Processes/Components/lcaProfileSummary', () => ({
  __esModule: true,
  default: ({ rows }: any) => <div data-testid='lca-profile-summary'>{rows.length}</div>,
}));

const version = '01.00.000';
const lang = CANONICAL_CONTENT_LANGUAGE;
const text = (value: string) => [{ '@xml:lang': lang, '#text': value }];
const exchange = (
  id: string,
  direction: 'Input' | 'Output',
  quantitativeReference = false,
  typeOfDataSet = 'Product flow',
) => ({
  '@dataSetInternalID': id,
  exchangeDirection: direction,
  referenceToFlowDataSet: {
    '@refObjectId': id,
    '@version': version,
    'common:shortDescription': text(`${id} flow`),
  },
  meanAmount: quantitativeReference ? '1.0' : '2.5',
  resultingAmount: quantitativeReference ? '1.0' : '3.0',
  quantitativeReference,
  typeOfDataSet,
});

describe('ModelResultDetail', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    workspaceActions.resetWorkspace();
    (getProcessDetail as jest.Mock).mockResolvedValue({
      success: true,
      data: {
        stateCode: 20,
        json: {
          processDataSet: {
            processInformation: { dataSetInformation: { name: { baseName: text('Result proc') } } },
            exchanges: {
              exchange: [
                exchange('coal-in', 'Input'),
                exchange('power-out', 'Output', true),
                exchange('co2-out', 'Output', false, 'Elementary flow'),
              ],
            },
          },
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
    workspaceActions.resetWorkspace();
  });

  it('renders KPI metrics, sorts the reference flow first, filters LCI rows, and opens flow Peek without drawers', async () => {
    const { container } = render(
      <ConfigProvider>
        <ModelResultDetail id='result-1' version={version} lang={lang} />
      </ConfigProvider>,
    );

    await screen.findByRole('table');
    expect(getProcessDetail).toHaveBeenCalledWith('result-1', version);
    expect(getUnitData).toHaveBeenCalled();
    expect(document.querySelector('.ant-drawer')).toBeNull();
    expect(container.querySelector('dl')).toHaveTextContent(
      'Reference flowpower-out flow1 kWhInput flows1Output flows2',
    );

    const bodyRows = Array.from(container.querySelectorAll('tbody tr.ant-table-row'));
    expect(bodyRows[0]).toHaveTextContent('power-out flow');

    fireEvent.click(screen.getByText('Input (1)'));
    await waitFor(() => {
      const rows = Array.from(container.querySelectorAll('tbody tr.ant-table-row'));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent('coal-in flow');
    });

    fireEvent.click(screen.getByText('All (3)'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter flows' }), {
      target: { value: 'co2' },
    });
    await waitFor(() => {
      const rows = Array.from(container.querySelectorAll('tbody tr.ant-table-row'));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent('co2-out flow');
    });

    fireEvent.change(screen.getByRole('textbox', { name: 'Filter flows' }), {
      target: { value: '' },
    });
    const table = screen.getByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'coal-in flow' }));
    expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
      type: 'flow',
      id: 'coal-in',
      version,
      mode: 'view',
    });
  });

  it('exposes calculation results switch for published result processes', async () => {
    (getProcessDetail as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: {
        stateCode: 100,
        json: {
          processDataSet: {
            processInformation: { dataSetInformation: { name: { baseName: text('Published') } } },
            exchanges: { exchange: [exchange('power-out', 'Output', true)] },
          },
        },
      },
    });

    render(
      <ConfigProvider>
        <ModelResultDetail id='pub-1' version={version} lang={lang} />
      </ConfigProvider>,
    );

    fireEvent.click(await screen.findByText('Calculation results'));
    expect(await screen.findByTestId('final-source-results')).toHaveTextContent(`pub-1:${version}`);
  });

  it('exposes LCIA profile switch when draft LCIAResults exist', async () => {
    (getProcessDetail as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: {
        stateCode: 20,
        json: {
          processDataSet: {
            exchanges: { exchange: [exchange('power-out', 'Output', true)] },
            LCIAResults: { LCIAResult: [{ key: 'm1' }] },
          },
        },
      },
    });

    render(
      <ConfigProvider>
        <ModelResultDetail id='lcia-1' version={version} lang={lang} />
      </ConfigProvider>,
    );

    fireEvent.click(await screen.findByText('LCIA Results'));
    expect(await screen.findByTestId('lca-profile-summary')).toHaveTextContent('1');
  });

  it('retries loading when the initial process detail fetch fails', async () => {
    (getProcessDetail as jest.Mock).mockResolvedValueOnce({ success: false });

    render(
      <ConfigProvider>
        <ModelResultDetail id='err-1' version={version} lang={lang} />
      </ConfigProvider>,
    );

    await screen.findByRole('alert');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    });
    expect(await screen.findByRole('table')).toBeVisible();
  });

  it.each([undefined, {}, { data: {} }])(
    'renders empty inventory for incomplete successful data: %j',
    async (form) => {
      (getProcessDetail as jest.Mock).mockResolvedValueOnce({ data: {} });
      (genProcessFromData as jest.Mock).mockReturnValueOnce(form);
      (genProcessExchangeTableData as jest.Mock).mockReturnValueOnce(undefined);
      render(<ModelResultDetail id='empty' version={version} lang={lang} />);
      expect(
        await screen.findByText('No data', { selector: '.ant-empty-description' }),
      ).toBeVisible();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('renders incomplete exchange metadata, output filtering, mean-amount fallback and reference peek', async () => {
    (genProcessExchangeTableData as jest.Mock).mockReturnValueOnce([
      {
        key: 'bare',
        referenceToFlowDataSet: '—',
        typeOfDataSet: '-',
        exchangeDirection: undefined,
      },
      {
        key: 'reference',
        quantitativeReference: true,
        referenceToFlowDataSetId: 'ref-id',
        meanAmount: '2',
        typeOfDataSet: 'Custom type',
        exchangeDirection: 'Output',
        generalComment: 'Reference comment',
      },
      {
        key: 'name-only',
        quantitativeReference: true,
        referenceToFlowDataSet: 'Name without ID',
        resultingAmount: '0',
        exchangeDirection: 'Input',
      },
    ]);
    (getUnitData as jest.Mock).mockResolvedValueOnce(undefined);
    const { container } = render(<ModelResultDetail id='partial' version={version} lang={lang} />);
    await screen.findByRole('table');
    expect(container.querySelector('dl')).toHaveTextContent('ref-id2');
    fireEvent.click(within(container.querySelector('dl')!).getByRole('button', { name: 'ref-id' }));
    expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
      id: 'ref-id',
      version: '',
      label: 'ref-id',
    });
    expect(screen.getByText('Custom type')).toBeVisible();
    fireEvent.click(screen.getByText('Output (2)'));
    expect(container.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('Filter flows'), { target: { value: 'missing' } });
    expect(screen.getByText('No data', { selector: '.ant-empty-description' })).toBeVisible();
  });

  it.each([
    {
      referenceToFlowDataSet: 'Name only',
      meanAmount: undefined,
      refUnitRes: { refUnitName: 'kg' },
    },
    { referenceToFlowDataSet: 'Name only', meanAmount: '3' },
    { referenceToFlowDataSet: '-', meanAmount: undefined },
  ])('renders reference metrics without optional name, amount or unit: %j', async (row) => {
    (genProcessExchangeTableData as jest.Mock).mockReturnValueOnce([
      { key: 'ref', quantitativeReference: true, ...row },
    ]);
    (getUnitData as jest.Mock).mockRejectedValueOnce(new Error('units unavailable'));
    const { container } = render(<ModelResultDetail id='ref' version={version} lang={lang} />);
    await screen.findByRole('table');
    expect(container.querySelector('dl')).toHaveTextContent(
      row.referenceToFlowDataSet === '-' ? '—' : 'Name only',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reports rejected detail reads and retries', async () => {
    (getProcessDetail as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    render(<ModelResultDetail id='retry' version={version} lang={lang} />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByRole('table');
  });

  it.each(['detail', 'units', 'reject'])(
    'discards stale %s completion after unmount',
    async (stage) => {
      let resolve!: (value: any) => void;
      let reject!: (value: Error) => void;
      const pending = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      if (stage === 'units') (getUnitData as jest.Mock).mockReturnValueOnce(pending);
      else (getProcessDetail as jest.Mock).mockReturnValueOnce(pending);
      const { unmount } = render(<ModelResultDetail id='stale' version={version} lang={lang} />);
      await act(async () => {});
      expect(getUnitData).toHaveBeenCalledTimes(stage === 'units' ? 1 : 0);
      unmount();
      await act(async () => {
        if (stage === 'reject') reject(new Error('stale'));
        else resolve({ data: {} });
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );
});
