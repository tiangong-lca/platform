import {
  ProcessExchangeGrid,
  exchangeDisplayName,
  normalizeWorkspaceQuantitativeReference,
  patchWorkspaceExchange,
} from '@/components/EntityWorkspace/ProcessExchangeGrid';
import { WorkspacePeekPanel } from '@/components/EntityWorkspace/WorkspacePeekPanel';
import { getFlowDetail } from '@/services/flows/api';
import { searchEntitiesQuick } from '@/services/workspace/entityCache';
type ProcessExchangeData = import('@/services/processes/data').ProcessExchangeData;
import {
  getWorkspaceSnapshot,
  workspaceActions as actions,
} from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App, Button, ConfigProvider, InputNumber } from 'antd';

jest.mock('antd', () => {
  const actual = jest.requireActual('antd');
  return {
    ...actual,
    Button: jest.fn((props) => <actual.Button {...props} />),
    InputNumber: jest.fn((props) => <actual.InputNumber {...props} />),
  };
});
jest.mock('umi', () => ({
  useIntl: () => ({
    formatMessage: ({ defaultMessage, id }: any, values: any = {}) =>
      (jest.requireActual('@/locales/en-US/component').default[id] ?? defaultMessage ?? id).replace(
        /\{(\w+)\}/g,
        (_: string, key: string) => String(values[key] ?? `{${key}}`),
      ),
  }),
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
}));
jest.mock('@/services/general/util', () => ({
  jsonToList: (value: any) =>
    value === null || value === undefined ? [] : Array.isArray(value) ? value : [value],
  getLangText: (value: any, lang: string) =>
    typeof value === 'string'
      ? value
      : ((Array.isArray(value) ? value : [value]).find((item) => item?.['@xml:lang'] === lang)?.[
          '#text'
        ] ?? ''),
}));
jest.mock('@/services/processes/api', () => ({ getProcessDetail: jest.fn() }));
jest.mock('@/services/flows/api', () => ({
  getFlowDetail: jest.fn(),
  getFlowProperties: jest.fn().mockResolvedValue({ data: [], success: true }),
}));
jest.mock('@/services/flowproperties/api', () => ({ getFlowpropertyDetail: jest.fn() }));
jest.mock('@/services/unitgroups/api', () => ({ getUnitGroupDetail: jest.fn() }));
jest.mock('@/services/contacts/api', () => ({ getContactDetail: jest.fn() }));
jest.mock('@/services/sources/api', () => ({ getSourceDetail: jest.fn() }));
jest.mock('@/services/workspace/entityCache', () => ({
  ...jest.requireActual('@/services/workspace/entityCache'),
  searchEntitiesQuick: jest.fn(),
}));

const version = '01.00.000';
let exchanges: ProcessExchangeData[];
let key: string;
const byId = (id: string) => exchanges.find((exchange) => exchange['@dataSetInternalID'] === id)!;
function harness(mode: 'view' | 'edit' = 'edit') {
  key = actions.openEntity({
    type: 'process',
    id: 'process',
    version,
    lang: 'en',
    mode,
    title: 'Process draft',
  });
  const replaceExchanges = jest.fn((next: ProcessExchangeData[]) => {
    exchanges = next;
  });
  const updateExchange = jest.fn((id: string, patch: any) => {
    exchanges = exchanges.map((exchange) =>
      exchange['@dataSetInternalID'] === id ? { ...exchange, ...patch } : exchange,
    );
  });
  actions.registerController(key, {
    save: async () => true,
    getExchanges: () => exchanges,
    replaceExchanges,
    getExchange: byId,
    updateExchange,
    getProcessContext: () => ({ lang: 'en' }),
  });
  return {
    ...render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <ProcessExchangeGrid processTabKey={key} />
          <WorkspacePeekPanel />
        </App>
      </ConfigProvider>,
    ),
    replaceExchanges,
    updateExchange,
  };
}
const amount = (field: 'meanAmount' | 'resultingAmount', id: string) =>
  screen.getByRole('spinbutton', {
    name: `${field === 'meanAmount' ? 'Mean amount' : 'Resulting amount'} #${id}`,
  });
beforeEach(() => {
  actions.resetWorkspace();
  jest.clearAllMocks();
  const computedStyle = window.getComputedStyle;
  jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => computedStyle(element));
  exchanges = [
    {
      '@dataSetInternalID': '1',
      exchangeDirection: 'INPUT',
      meanAmount: '1',
      resultingAmount: '1',
      quantitativeReference: false,
      generalComment: [{ '@xml:lang': 'fr', '#text': 'Conserver' }],
      referenceToFlowDataSet: {
        '@refObjectId': 'input-flow',
        '@version': version,
        'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Input flow' }],
      },
    },
    {
      '@dataSetInternalID': '2',
      exchangeDirection: 'OUTPUT',
      meanAmount: '2',
      resultingAmount: '2',
      quantitativeReference: true,
      allocations: { allocation: { '@allocatedFraction': '100' } },
      referenceToFlowDataSet: {
        '@refObjectId': 'output-flow',
        '@version': version,
        'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Output flow' }],
      },
    },
  ];
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({ success: true, data: [] });
  (getFlowDetail as jest.Mock).mockResolvedValue({
    success: true,
    data: { id: 'input-flow', version, json: { flowDataSet: {} } },
  });
});
afterEach(() => {
  cleanup();
  actions.resetWorkspace();
  jest.restoreAllMocks();
});

it('edits mean/result amounts and output allocation without losing zero', async () => {
  harness();
  fireEvent.change(amount('meanAmount', '1'), { target: { value: '3.5' } });
  fireEvent.blur(amount('meanAmount', '1'));
  fireEvent.change(amount('resultingAmount', '1'), { target: { value: '0' } });
  fireEvent.blur(amount('resultingAmount', '1'));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Allocated fraction #2' }), {
    target: { value: '75' },
  });
  expect(byId('1')).toMatchObject({ meanAmount: '3.5', resultingAmount: '0' });
  expect(byId('2').allocations?.allocation).toEqual({ '@allocatedFraction': '75' });
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  expect(await screen.findByRole('alert')).toHaveTextContent(/100/);
});

it('normalizes quantitative reference exclusivity and lets a reference be unset', async () => {
  harness();
  fireEvent.click(screen.getByRole('switch', { name: 'Quantitative reference #1' }));
  expect(exchanges.map((exchange) => exchange.quantitativeReference)).toEqual([true, false]);
  expect(screen.getByRole('switch', { name: 'Quantitative reference #2' })).not.toBeChecked();
  fireEvent.click(screen.getByRole('switch', { name: 'Quantitative reference #1' }));
  expect(exchanges.map((exchange) => exchange.quantitativeReference)).toEqual([false, false]);
  await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(4));
});

it('adds input and output with unique internal IDs and preserves existing rows', async () => {
  harness();
  fireEvent.click(screen.getByRole('button', { name: 'Add input' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add output' }));
  expect(
    exchanges.map((exchange) => [exchange['@dataSetInternalID'], exchange.exchangeDirection]),
  ).toEqual([
    ['1', 'INPUT'],
    ['2', 'OUTPUT'],
    ['3', 'INPUT'],
    ['4', 'OUTPUT'],
  ]);
  expect(byId('3').quantitativeReference).toBe(false);
  await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(6));
});

it('pastes amount/comment rows as one atomic change and rejects malformed/formula values', async () => {
  const { replaceExchanges } = harness();
  fireEvent.click(screen.getByRole('button', { name: 'Paste tab-separated data' }));
  const input = screen.getByPlaceholderText('Copy rows from a spreadsheet and paste them here.');
  fireEvent.change(input, { target: { value: '3\tGood\n=1+2\tBad' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await waitFor(() =>
    expect(
      screen.getByText('Could not read the pasted data. Check the column format.'),
    ).toBeVisible(),
  );
  expect(replaceExchanges).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '3\tGood\n-1.5e2\tNegative amount' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(exchanges).toHaveLength(4));
  expect(byId('3')).toMatchObject({
    meanAmount: '3',
    resultingAmount: '3',
    exchangeDirection: 'INPUT',
    generalComment: [{ '@xml:lang': 'en', '#text': 'Good' }],
  });
  expect(byId('4').meanAmount).toBe('-1.5e2');
  expect(replaceExchanges).toHaveBeenCalledTimes(1);
});

it('resolves exact flow IDs/names for three-column TSV and rejects ambiguous matches', async () => {
  harness();
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({
    success: true,
    data: [{ id: 'resolved', version, name: 'Steel' }],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Paste tab-separated data' }));
  fireEvent.change(
    screen.getByPlaceholderText('Copy rows from a spreadsheet and paste them here.'),
    { target: { value: 'OUTPUT\tSteel\t12' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(exchanges).toHaveLength(3));
  expect(byId('3')).toMatchObject({
    exchangeDirection: 'OUTPUT',
    meanAmount: '12',
    referenceToFlowDataSet: { '@refObjectId': 'resolved', '@version': version },
  });
});

it('opens the owning exchange Peek and keeps inspector edits, grid amounts and QR synchronized', async () => {
  const { updateExchange } = harness();
  fireEvent.click(screen.getByRole('row', { name: 'Exchanges #1' }));
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
    kind: 'exchange',
    processTabKey: key,
    internalId: '1',
  });
  const peek = screen.getByRole('complementary', { name: 'Quick preview' });
  fireEvent.change(within(peek).getByRole('spinbutton', { name: 'Mean amount' }), {
    target: { value: '42' },
  });
  expect(amount('meanAmount', '1')).toHaveValue('42');
  fireEvent.click(within(peek).getByRole('switch', { name: 'Quantitative reference' }));
  expect(byId('2').quantitativeReference).toBe(false);
  expect(byId('1').quantitativeReference).toBe(true);
  fireEvent.change(within(peek).getByLabelText('Comment'), { target: { value: 'English note' } });
  expect(byId('1').generalComment).toEqual([
    { '@xml:lang': 'fr', '#text': 'Conserver' },
    { '@xml:lang': 'en', '#text': 'English note' },
  ]);
  expect(updateExchange).toHaveBeenCalledWith('1', { meanAmount: '42' });
  await within(peek).findByText('input-flow', { selector: 'strong' });
  const flowPeek = await within(peek).findByRole('button', { name: 'Quick preview' });
  fireEvent.click(flowPeek);
  expect(getWorkspaceSnapshot().peekStack).toHaveLength(2);
  expect(getWorkspaceSnapshot().peekStack[1]).toMatchObject({
    kind: 'entity',
    type: 'flow',
    id: 'input-flow',
  });
  await act(async () => {});
});

it('does not select an exchange when a flow button is clicked', async () => {
  harness();
  fireEvent.click(screen.getByRole('button', { name: 'Input flow' }));
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
    kind: 'entity',
    type: 'flow',
    id: 'input-flow',
  });
  await waitFor(() => expect(getFlowDetail).toHaveBeenCalled());
});

it('keeps read-only tabs immutable and preserves targeted allocations', async () => {
  exchanges[1].allocations = {
    allocation: [{ '@internalReferenceToCoProduct': '2', '@allocatedFraction': '100' }],
  };
  const { replaceExchanges } = harness('view');
  expect(screen.getByRole('button', { name: 'Add input' })).toBeDisabled();
  expect(amount('meanAmount', '1')).toBeDisabled();
  expect(screen.getByRole('switch', { name: 'Quantitative reference #1' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Allocation' }));
  expect(byId('2').allocations?.allocation).toEqual([
    { '@internalReferenceToCoProduct': '2', '@allocatedFraction': '100' },
  ]);
  expect(replaceExchanges).not.toHaveBeenCalled();
  await act(async () => {});
});

it('rejects ambiguous flow revisions without partially appending TSV rows', async () => {
  const { replaceExchanges } = harness();
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({
    success: true,
    data: [
      { id: 'a', version, name: 'Steel' },
      { id: 'a', version: '02.00.000', name: 'Steel' },
    ],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Paste tab-separated data' }));
  fireEvent.change(
    screen.getByPlaceholderText('Copy rows from a spreadsheet and paste them here.'),
    { target: { value: '1\tValid row\nOUTPUT\tSteel\t3' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await screen.findByText('Could not read the pasted data. Check the column format.');
  expect(replaceExchanges).not.toHaveBeenCalled();
  expect(exchanges).toHaveLength(2);
});

it('does not apply an asynchronous paste after its process tab closes', async () => {
  let finish!: (value: any) => void;
  (searchEntitiesQuick as jest.Mock).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { replaceExchanges } = harness();
  fireEvent.click(screen.getByRole('button', { name: 'Paste tab-separated data' }));
  fireEvent.change(
    screen.getByPlaceholderText('Copy rows from a spreadsheet and paste them here.'),
    { target: { value: 'OUTPUT\tSteel\t3' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  act(() => actions.closeTab(key));
  await act(async () => finish({ success: true, data: [{ id: 'a', version, name: 'Steel' }] }));
  expect(replaceExchanges).not.toHaveBeenCalled();
});

it('opens the exchange from the keyboard and keeps unknown directions visible for repair', async () => {
  exchanges[0].exchangeDirection = 'UNKNOWN';
  harness();
  fireEvent.keyDown(screen.getByRole('row', { name: 'Exchanges #1' }), { key: 'Enter' });
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({ kind: 'exchange', internalId: '1' });
  await waitFor(() => expect(getFlowDetail).toHaveBeenCalled());
});

it('edits targeted allocation percentages inline without changing target identities or array shape', async () => {
  exchanges[1].allocations = {
    allocation: [
      { '@internalReferenceToCoProduct': '2', '@allocatedFraction': '60' },
      { '@internalReferenceToCoProduct': '3', '@allocatedFraction': '40' },
    ],
  };
  exchanges.push({
    '@dataSetInternalID': '3',
    exchangeDirection: 'OUTPUT',
    meanAmount: '1',
    resultingAmount: '1',
  });
  harness();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Allocated fraction #2 [1]' }), {
    target: { value: '25' },
  });
  expect(byId('2').allocations?.allocation).toEqual([
    { '@internalReferenceToCoProduct': '2', '@allocatedFraction': '60' },
    { '@internalReferenceToCoProduct': '3', '@allocatedFraction': '25' },
  ]);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/100/));
});

it('opens Details explicitly without changing the exchange and keeps the inspector read-only in view mode', async () => {
  const { replaceExchanges, updateExchange } = harness('view');
  fireEvent.click(screen.getByRole('button', { name: 'Details #1' }));
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
    kind: 'exchange',
    processTabKey: key,
    internalId: '1',
  });
  const peek = screen.getByRole('complementary', { name: 'Quick preview' });
  expect(within(peek).getByRole('spinbutton', { name: 'Mean amount' })).toBeDisabled();
  expect(replaceExchanges).not.toHaveBeenCalled();
  expect(updateExchange).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Reselect' })).not.toBeInTheDocument();
  await waitFor(() => expect(getFlowDetail).toHaveBeenCalled());
});

it('hides the selected-flow search until Reselect and applies the exact selected reference', async () => {
  harness();
  expect(screen.queryByRole('combobox', { name: 'Flow' })).not.toBeInTheDocument();
  expect(searchEntitiesQuick).not.toHaveBeenCalled();
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({
    success: true,
    data: [{ id: 'replacement', version: '02.00.000', name: 'Replacement flow' }],
  });
  const row = screen.getByRole('row', { name: 'Exchanges #1' });
  fireEvent.click(within(row).getByRole('button', { name: 'Reselect' }));
  expect(getWorkspaceSnapshot().peekStack).toEqual([]);
  const combo = await screen.findByRole('combobox', { name: 'Flow' });
  fireEvent.mouseDown(combo);
  fireEvent.change(combo, { target: { value: 'Replacement' } });
  fireEvent.click(await screen.findByText('Replacement flow · 02.00.000'));
  await waitFor(() =>
    expect(byId('1').referenceToFlowDataSet).toEqual({
      '@refObjectId': 'replacement',
      '@type': 'flow data set',
      '@uri': '../flows/replacement.xml',
      '@version': '02.00.000',
      'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Replacement flow' }],
    }),
  );
  expect(screen.getByRole('button', { name: 'Replacement flow' })).toBeVisible();
  expect(screen.queryByRole('combobox', { name: 'Flow' })).not.toBeInTheDocument();
  expect(getWorkspaceSnapshot().peekStack).toEqual([]);
});

it('keeps an inline Flow selector for empty exchanges', async () => {
  harness();
  fireEvent.click(screen.getByRole('button', { name: 'Add input' }));
  const row = screen.getByRole('row', { name: 'Exchanges #3' });
  expect(within(row).getByRole('combobox', { name: 'Flow' })).toBeVisible();
  expect(within(row).queryByRole('button', { name: 'Reselect' })).not.toBeInTheDocument();
  await act(async () => {});
});

it('preserves normalization identity when no quantitative reference is selected and handles missing controllers', () => {
  expect(normalizeWorkspaceQuantitativeReference(exchanges, 'missing')).toBe(exchanges);
  expect(
    exchangeDisplayName(
      {
        '@dataSetInternalID': '1',
        referenceToFlowDataSet: {
          '@refObjectId': 'fallback',
          'common:shortDescription': [{ '@xml:lang': 'en', '#text': '-' }],
        },
      } as any,
      'en',
    ),
  ).toBe('fallback');
  patchWorkspaceExchange('missing', '1', { meanAmount: '2' });
  const updateExchange = jest.fn();
  key = actions.openEntity({ type: 'process', id: 'sparse', version, lang: 'en', mode: 'edit' });
  actions.registerController(key, { save: async () => true, updateExchange });
  patchWorkspaceExchange(key, '1', { quantitativeReference: true });
  expect(updateExchange).toHaveBeenCalledTimes(1);
  expect(updateExchange).toHaveBeenCalledWith('1', { quantitativeReference: true });
});
it('edits a supplied exchange collection and clears optional numeric values', async () => {
  exchanges[1].allocations = { allocation: { '@allocatedFraction': '100' } };
  const onChange = jest.fn();
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <App>
        <ProcessExchangeGrid processTabKey='supplied' exchanges={exchanges} onChange={onChange} />
      </App>
    </ConfigProvider>,
  );
  fireEvent.change(amount('meanAmount', '1'), { target: { value: '' } });
  await waitFor(() =>
    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ meanAmount: undefined }),
      exchanges[1],
    ]),
  );
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Allocated fraction #2' }), {
    target: { value: '' },
  });
  expect(onChange).toHaveBeenLastCalledWith([
    exchanges[0],
    expect.objectContaining({ allocations: { allocation: { '@allocatedFraction': undefined } } }),
  ]);
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Exchange direction #1' }));
  fireEvent.click(
    await screen.findByText('Output', { selector: '.ant-select-item-option-content' }),
  );
  expect(onChange).toHaveBeenLastCalledWith([
    expect.objectContaining({ exchangeDirection: 'OUTPUT' }),
    exchanges[1],
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Add output' }));
  expect(onChange).toHaveBeenLastCalledWith([
    ...exchanges,
    expect.objectContaining({ '@dataSetInternalID': '3', exchangeDirection: 'OUTPUT' }),
  ]);
  await act(async () => {});
});
it.each(['', 'one', 'WRONG\tSteel\t1', 'INPUT\t \t1', Array(501).fill('1\tnote').join('\n')])(
  'rejects malformed or oversized paste without writing: %s',
  async (text) => {
    const { replaceExchanges } = harness();
    fireEvent.click(screen.getByRole('button', { name: 'Paste tab-separated data' }));
    fireEvent.change(
      screen.getByPlaceholderText('Copy rows from a spreadsheet and paste them here.'),
      { target: { value: text } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(
      await screen.findByText('Could not read the pasted data. Check the column format.'),
    ).toBeInTheDocument();
    expect(replaceExchanges).not.toHaveBeenCalled();
  },
);
it('opens rows with Space while ignoring other keys and bubbling input keys', async () => {
  harness();
  const row = screen.getByRole('row', { name: 'Exchanges #1' });
  fireEvent.keyDown(row, { key: 'a' });
  fireEvent.keyDown(amount('meanAmount', '1'), { key: 'Enter' });
  expect(getWorkspaceSnapshot().peekStack).toEqual([]);
  fireEvent.keyDown(row, { key: ' ' });
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({ kind: 'exchange', internalId: '1' });
  await act(async () => {});
});
it.each(['unmount', 'disabled', 'controller'] as const)(
  'discards a pending paste after %s',
  async (reason) => {
    let finish!: (result: any) => void;
    (searchEntitiesQuick as jest.Mock).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const view = harness();
    fireEvent.click(screen.getByRole('button', { name: 'Paste tab-separated data' }));
    fireEvent.change(
      screen.getByPlaceholderText('Copy rows from a spreadsheet and paste them here.'),
      { target: { value: 'OUTPUT\tSteel\t3' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    if (reason === 'unmount') view.unmount();
    else if (reason === 'disabled') act(() => actions.updateTabMeta(key, { disabled: true }));
    await act(async () => {
      if (reason === 'controller')
        actions.registerController(key, { save: async () => true, replaceExchanges: jest.fn() });
      finish({ success: true, data: [{ id: 'steel', version, name: 'Steel' }] });
    });
    expect(view.replaceExchanges).not.toHaveBeenCalled();
  },
);

it('ignores late control callbacks after unmount or while read-only', async () => {
  const onChange = jest.fn();
  const component = (disabled: boolean) => (
    <ConfigProvider theme={{ token: { motion: false } }}>
      <ProcessExchangeGrid
        processTabKey='standalone'
        exchanges={exchanges}
        onChange={onChange}
        disabled={disabled}
      />
    </ConfigProvider>
  );
  const view = render(component(false));
  const add = () =>
    jest
      .mocked(Button)
      .mock.calls.map(([props]) => props)
      .reverse()
      .find((props) => props.children === 'Add input')!.onClick!;
  const oldAdd = add();
  view.rerender(component(true));
  const amountChange = jest
    .mocked(InputNumber)
    .mock.calls.map(([props]) => props)
    .reverse()
    .find((props) => props['aria-label'] === 'Mean amount #1')!.onChange!;
  act(() => amountChange('4'));
  act(() => add()({} as any));
  expect(onChange).not.toHaveBeenCalled();
  view.unmount();
  act(() => oldAdd({} as any));
  expect(onChange).not.toHaveBeenCalled();
  await act(async () => {});
});
it('uses supplied rows when a controller can replace but cannot read exchanges', async () => {
  key = actions.openEntity({
    type: 'process',
    id: 'sparse-controller',
    version,
    lang: 'en',
    mode: 'edit',
  });
  const replaceExchanges = jest.fn();
  actions.registerController(key, { save: async () => true, replaceExchanges });
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <ProcessExchangeGrid processTabKey={key} exchanges={exchanges} />
    </ConfigProvider>,
  );
  fireEvent.change(amount('meanAmount', '1'), { target: { value: '4' } });
  expect(replaceExchanges).toHaveBeenLastCalledWith([
    expect.objectContaining({ meanAmount: '4' }),
    exchanges[1],
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Add input' }));
  expect(replaceExchanges).toHaveBeenLastCalledWith([
    ...exchanges,
    expect.objectContaining({ '@dataSetInternalID': '3' }),
  ]);
  await act(async () => {});
});
