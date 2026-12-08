import ModelContextInspector from '@/pages/LifeCycleModels/Components/studio/ModelContextInspector';
import { buildPortSelectionUpdate } from '@/pages/LifeCycleModels/Components/toolbar/utils/editGraph';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { getProcessDetail } from '@/services/processes/api';
import { getUnitData } from '@/services/general/util';
import { genLifeCycleModelNodeName } from '@/services/lifeCycleModels/util';
import { genProcessExchangeTableData, genProcessFromData } from '@/services/processes/util';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { useState } from 'react';

const mockMessages = jest.requireActual('@/locales/en-US/component').default;
jest.mock('umi', () => ({
  useIntl: () => ({ formatMessage: ({ id }: any) => mockMessages[id] ?? id }),
}));
jest.mock('@/services/processes/api', () => ({ getProcessDetail: jest.fn() }));
jest.mock('@/services/lifeCycleModels/util', () => ({
  ...jest.requireActual('@/services/lifeCycleModels/util'),
  genLifeCycleModelNodeName: jest.fn(
    jest.requireActual('@/services/lifeCycleModels/util').genLifeCycleModelNodeName,
  ),
}));
jest.mock('@/services/processes/util', () => ({
  ...jest.requireActual('@/services/processes/util'),
  genProcessFromData: jest.fn((data) => data),
  genProcessExchangeTableData: jest.fn((data) =>
    data.map((exchange: any) => ({
      key: `${exchange.exchangeDirection.toUpperCase()}:${exchange.referenceToFlowDataSet['@refObjectId']}`,
      dataSetInternalID: exchange['@dataSetInternalID'],
      exchangeDirection: exchange.exchangeDirection,
      referenceToFlowDataSet:
        exchange.referenceToFlowDataSet['common:shortDescription'][0]['#text'],
      referenceToFlowDataSetId: exchange.referenceToFlowDataSet['@refObjectId'],
      referenceToFlowDataSetVersion: exchange.referenceToFlowDataSet['@version'],
      meanAmount: exchange.meanAmount,
      resultingAmount: exchange.resultingAmount,
      quantitativeReference: exchange.quantitativeReference,
    })),
  ),
}));
jest.mock('@/services/general/util', () => ({
  ...jest.requireActual('@/services/general/util'),
  getUnitData: jest.fn(async (_type, rows) =>
    rows.map((row: any) => ({ ...row, refUnitRes: { refUnitName: 'kg' } })),
  ),
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/utils/editGraph', () => ({
  ...jest.requireActual('@/pages/LifeCycleModels/Components/toolbar/utils/editGraph'),
  buildPortSelectionUpdate: jest.fn(
    jest.requireActual('@/pages/LifeCycleModels/Components/toolbar/utils/editGraph')
      .buildPortSelectionUpdate,
  ),
}));
const mockContext = { updateNode: jest.fn() };
jest.mock('@/contexts/graphContext', () => ({
  useGraphStore: (select: any) => select(mockContext),
}));

const lang = CANONICAL_CONTENT_LANGUAGE;
const version = '01.00.000';
const text = (value: string) => [{ '@xml:lang': lang, '#text': value }];
const exchange = (id: string, direction = 'Input', reference = false) => ({
  '@dataSetInternalID': id,
  exchangeDirection: direction,
  referenceToFlowDataSet: {
    '@refObjectId': id,
    '@version': version,
    'common:shortDescription': text(id === 'product' ? 'Product flow' : id),
  },
  meanAmount: '2.5',
  resultingAmount: '2.4',
  quantitativeReference: reference,
});
const process = () => ({
  exchanges: {
    exchange: [exchange('water'), exchange('energy'), exchange('product', 'Output', true)],
  },
});
const node = () => ({
  id: 'node',
  width: 350,
  height: 100,
  data: {
    id: 'process',
    version,
    label: text('Selected process'),
    quantitativeReference: '1' as const,
  },
  ports: {
    items: [
      { id: 'INPUT:water', group: 'groupInput' },
      { id: 'OUTPUT:product', group: 'groupOutput' },
    ],
  },
});
const props = () => ({
  lang,
  title: 'Test model',
  version,
  nodes: [node()],
  edges: [],
  authoring: true,
  open: true,
  onOpenChange: jest.fn(),
  onInfo: jest.fn(),
  onSelectNode: jest.fn(),
  onSetReference: jest.fn(),
  onOpenNode: jest.fn(),
  onConnectable: jest.fn(),
  onDuplicate: jest.fn(),
  onDelete: jest.fn(),
  markDirty: jest.fn(),
  portsTemplate: { groups: {}, items: [] },
});
const show = (
  options: Partial<
    Parameters<
      typeof import('@/pages/LifeCycleModels/Components/studio/ModelContextInspector').default
    >[0]
  > = {},
) => {
  const callbacks = { ...props(), ...options };
  const view = render(
    <ConfigProvider>
      <ModelContextInspector {...callbacks} />
    </ConfigProvider>,
  );
  return { ...view, callbacks };
};
beforeEach(() => {
  jest.clearAllMocks();
  workspaceActions.resetWorkspace();
  (getProcessDetail as jest.Mock).mockResolvedValue({
    data: { json: { processDataSet: process() } },
  });
});
afterEach(() => {
  cleanup();
  workspaceActions.resetWorkspace();
});

it('shows model metrics, reference navigation and model info without a selection', () => {
  const { callbacks, container } = show({
    edges: [
      { data: { connection: { unbalancedAmount: 0 } } },
      { data: { connection: { unbalancedAmount: -2 } } },
    ],
  });
  expect(screen.getByText('Model overview')).toBeVisible();
  expect(screen.getByText('Test model')).toBeVisible();
  expect(screen.queryByText(version)).not.toBeInTheDocument();
  expect(screen.getByText(`v${version}`)).toBeVisible();
  expect(container.querySelector('dl')).toHaveTextContent('Nodes1Connections2Unbalanced1');
  fireEvent.click(screen.getByRole('button', { name: 'Locate' }));
  expect(callbacks.onSelectNode).toHaveBeenCalledWith(callbacks.nodes[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Edit model info' }));
  expect(callbacks.onInfo).toHaveBeenCalledTimes(1);
});

it('formats structured reference process labels cleanly instead of showing raw UUIDs', () => {
  show({
    nodes: [
      {
        id: 'ref-node',
        data: {
          id: '5c118dfd-fb45-48ea-9c5a-019fb96e5c11',
          version,
          targetAmount: '1.5',
          quantitativeReference: '1' as const,
          label: { baseName: text('Pumped hydro construction') },
        },
      },
    ],
  });
  expect(screen.getByText('Pumped hydro construction')).toBeVisible();
  expect(screen.queryByText('5c118dfd-fb45-48ea-9c5a-019fb96e5c11')).not.toBeInTheDocument();
  expect(screen.getByText(new RegExp(`^v${version}`))).toBeVisible();
});

it('yields all right dock width to peek and restores the inspector on resume', () => {
  const { callbacks } = show();
  act(() =>
    workspaceActions.openPeek({
      kind: 'entity',
      entityKey: 'flow:f:v',
      type: 'flow',
      id: 'f',
      version,
      lang,
      mode: 'view',
      label: 'Flow',
    }),
  );
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Resume inspector' }));
  expect(getWorkspaceSnapshot().peekStack).toHaveLength(0);
  expect(callbacks.onOpenChange).toHaveBeenCalledWith(true);
  expect(screen.getByRole('complementary', { name: 'Inspector' })).toBeVisible();
});

it('recalculates and patches target, original amount and precise scaling live; reference flow opens workspace peek', async () => {
  const callbacks = props();
  function Harness() {
    const [selectedNode, setNode] = useState(node());
    mockContext.updateNode.mockImplementation((_id, patch) =>
      setNode((current) => ({ ...current, ...patch })),
    );
    return <ModelContextInspector {...callbacks} selectedNode={selectedNode} />;
  }
  render(
    <ConfigProvider>
      <Harness />
    </ConfigProvider>,
  );
  const input = await screen.findByLabelText('pages.lifeCycleModel.targetAmount');
  await waitFor(() => expect(input).toBeEnabled());
  expect(input).toHaveValue('2.5');
  fireEvent.change(input, { target: { value: '7.5' } });
  expect(mockContext.updateNode).toHaveBeenLastCalledWith('node', {
    data: expect.objectContaining({
      targetAmount: '7.5',
      originalAmount: '2.5',
      scalingFactor: '3',
    }),
  });
  expect(callbacks.markDirty).toHaveBeenCalledTimes(1);
  fireEvent.change(input, { target: { value: '0.00000000000000000025' } });
  expect(
    mockContext.updateNode.mock.calls[mockContext.updateNode.mock.calls.length - 1][1].data
      .scalingFactor,
  ).toBe('1e-19');
  fireEvent.click(screen.getByRole('button', { name: 'Product flow' }));
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
    type: 'flow',
    id: 'product',
    version,
    lang,
  });
});

it('handles a zero original amount without Infinity and focuses the target on request', async () => {
  show({
    selectedNode: { ...node(), data: { ...node().data, originalAmount: '0', targetAmount: '10' } },
    targetFocusRequest: 1,
  });
  await waitFor(() =>
    expect(screen.getByLabelText('pages.lifeCycleModel.targetAmount')).toHaveFocus(),
  );
  fireEvent.change(screen.getByLabelText('pages.lifeCycleModel.targetAmount'), {
    target: { value: '20' },
  });
  expect(mockContext.updateNode).toHaveBeenCalledWith('node', {
    data: expect.objectContaining({ scalingFactor: '0' }),
  });
});

it('toggles ports live through the shared builder, preserves the opposite direction and opens connectable mode', async () => {
  const { callbacks } = show({ selectedNode: node() });
  const water = await screen.findByRole('checkbox', { name: 'water' });
  expect(water).toBeChecked();
  await waitFor(() => expect(screen.getAllByText('kg')).toHaveLength(2));
  fireEvent.click(screen.getByRole('checkbox', { name: 'energy' }));
  expect(buildPortSelectionUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      direction: 'Input',
      payload: {
        selectedRowData: [
          expect.objectContaining({ '@dataSetInternalID': 'water' }),
          expect.objectContaining({ '@dataSetInternalID': 'energy' }),
        ],
      },
    }),
  );
  expect(mockContext.updateNode).toHaveBeenCalledWith(
    'node',
    expect.objectContaining({
      ports: expect.objectContaining({
        items: expect.arrayContaining([
          expect.objectContaining({ id: 'OUTPUT:product' }),
          expect.objectContaining({ id: 'INPUT:energy' }),
        ]),
      }),
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Find connectable' }));
  expect(callbacks.onConnectable).toHaveBeenCalledWith({
    id: 'INPUT:water',
    version,
    label: 'water',
  });
  expect(callbacks.markDirty).toHaveBeenCalledTimes(1);
  expect(genProcessFromData).toHaveBeenCalled();
  expect(genProcessExchangeTableData).toHaveBeenCalledWith(expect.any(Array), lang);
});

it('supports output filtering, reference designation, workspace jumps and authoring footer', async () => {
  const selected = { ...node(), data: { ...node().data, quantitativeReference: '0' as const } };
  const { callbacks } = show({
    selectedNode: selected,
    portDirection: { nodeId: 'node', direction: 'Output', request: 1 },
  });
  await screen.findByRole('checkbox', { name: 'Product flow' });
  expect(screen.queryByRole('checkbox', { name: 'water' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reference process' }));
  expect(callbacks.onSetReference).toHaveBeenCalledWith(selected);
  fireEvent.click(screen.getByRole('button', { name: 'Quick preview' }));
  fireEvent.click(screen.getByRole('button', { name: 'Open in tab' }));
  expect(callbacks.onOpenNode).toHaveBeenNthCalledWith(1, selected, true);
  expect(callbacks.onOpenNode).toHaveBeenNthCalledWith(2, selected, false);
  fireEvent.click(screen.getByRole('button', { name: 'Duplicate node' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));
  expect(callbacks.onDuplicate).toHaveBeenCalledTimes(1);
  expect(callbacks.onDelete).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Filter flows'), { target: { value: 'no match' } });
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});

it('keeps target and ports read-only in view mode', async () => {
  show({ selectedNode: node(), authoring: false });
  await waitFor(() =>
    expect(screen.getByLabelText('pages.lifeCycleModel.targetAmount')).toBeEnabled(),
  );
  expect(screen.getByLabelText('pages.lifeCycleModel.targetAmount')).toHaveAttribute('readonly');
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Delete selected' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('pages.lifeCycleModel.targetAmount'), {
    target: { value: '100' },
  });
  expect(mockContext.updateNode).not.toHaveBeenCalled();
});

it.each([
  [0, 'pages.button.model.edgeStatus.balanced'],
  [-3, 'pages.button.model.edgeStatus.deficit'],
  [4, 'pages.button.model.edgeStatus.surplus'],
])('shows edge exchange cards and balance %s', async (unbalancedAmount, status) => {
  const { callbacks } = show({
    selectedEdge: {
      id: 'edge',
      data: {
        node: {
          sourceProcessId: 'source',
          sourceProcessVersion: version,
          targetProcessId: 'target',
          targetProcessVersion: version,
        },
        connection: {
          unbalancedAmount: unbalancedAmount as number,
          outputExchange: { '@flowUUID': 'product', downstreamProcess: { '@flowUUID': 'water' } },
        },
      },
    },
  });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Product flow' })).toBeVisible());
  expect(getProcessDetail).toHaveBeenCalledWith('source', version);
  expect(getProcessDetail).toHaveBeenCalledWith('target', version);
  expect(screen.getByText('Source output')).toBeVisible();
  expect(screen.getByText('Target input')).toBeVisible();
  expect(screen.getByText(status as string)).toBeVisible();
  expect(screen.getAllByText('kg')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Delete edge' }));
  expect(callbacks.onDelete).toHaveBeenCalledTimes(1);
});

it('rejects stale process responses after selection changes and reports recoverable failures', async () => {
  let resolveOld!: (value: any) => void;
  (getProcessDetail as jest.Mock).mockReturnValueOnce(
    new Promise((resolve) => {
      resolveOld = resolve;
    }),
  );
  const { rerender, callbacks } = show({ selectedNode: node() });
  (getProcessDetail as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  const next = { ...node(), id: 'next', data: { ...node().data, id: 'next-process' } };
  rerender(
    <ConfigProvider>
      <ModelContextInspector {...callbacks} selectedNode={next} />
    </ConfigProvider>,
  );
  await screen.findByRole('alert');
  await act(async () => resolveOld({ data: { json: { processDataSet: process() } } }));
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' }));
  await screen.findByRole('checkbox', { name: 'water' });
});

it.each(['Readable label', '-'])(
  'falls back from unformatted node names to label or identity: %s',
  (label) => {
    (genLifeCycleModelNodeName as jest.Mock).mockReturnValueOnce('-');
    show({
      nodes: [{ ...node(), data: { ...node().data, label: text(label), version: undefined } }],
      authoring: false,
    });
    expect(screen.getByText(label === '-' ? 'process' : label)).toBeVisible();
    expect(screen.queryByText(/^v01/)).not.toBeInTheDocument();
  },
);

it('normalizes repeated flow references and falls back to flow identity and empty version', async () => {
  const ref = { '@refObjectId': 'product', 'common:shortDescription': text('-') };
  (getProcessDetail as jest.Mock).mockResolvedValueOnce({
    data: {
      json: {
        processDataSet: {
          exchanges: {
            exchange: [{ ...exchange('product', 'Output', true), referenceToFlowDataSet: [ref] }],
          },
        },
      },
    },
  });
  (getUnitData as jest.Mock).mockResolvedValueOnce(undefined);
  const { callbacks } = show({ selectedNode: node() });
  fireEvent.click(await screen.findByRole('button', { name: 'product' }));
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
    id: 'product',
    version: '',
    label: 'product',
  });
  expect(callbacks.markDirty).not.toHaveBeenCalled();
});

it.each([undefined, { json: {} }])('recovers from missing process content: %j', async (data) => {
  (getProcessDetail as jest.Mock).mockResolvedValueOnce({ data });
  show({ selectedNode: node() });
  if (!data) {
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByRole('checkbox', { name: 'water' });
  } else await screen.findByText('No data', { selector: '.ant-empty-description' });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(Boolean(screen.queryByRole('checkbox', { name: 'water' }))).toBe(!data);
});

it('uses empty target defaults, port-size defaults and sparse exchange metrics', async () => {
  const sparse = {
    '@dataSetInternalID': 'water',
    exchangeDirection: 'Input',
    referenceToFlowDataSet: undefined,
  };
  (getProcessDetail as jest.Mock).mockResolvedValueOnce({
    data: { json: { processDataSet: { exchanges: { exchange: [sparse] } } } },
  });
  (genProcessExchangeTableData as jest.Mock).mockReturnValueOnce([
    {
      key: 'water',
      referenceToFlowDataSetId: 'water',
      referenceToFlowDataSet: 'water',
      exchangeDirection: 'Input',
    },
  ]);
  (getUnitData as jest.Mock).mockResolvedValueOnce(undefined);
  (buildPortSelectionUpdate as jest.Mock).mockReturnValueOnce(null);
  const selected = { ...node(), width: undefined, height: undefined, ports: undefined };
  const { callbacks, container } = show({ selectedNode: selected });
  await screen.findByRole('checkbox', { name: 'water' });
  expect(screen.getByLabelText('pages.lifeCycleModel.targetAmount')).toHaveValue('');
  expect(container.querySelector('dl')).toHaveTextContent('pages.lifeCycleModel.originalAmount0');
  fireEvent.click(screen.getByRole('checkbox', { name: 'water' }));
  expect(buildPortSelectionUpdate).toHaveBeenLastCalledWith(
    expect.objectContaining({
      selectedNode: expect.objectContaining({ size: { width: 350, height: 80 } }),
    }),
  );
  expect(callbacks.markDirty).not.toHaveBeenCalled();
});

it('handles nodes without an identity or process reference and restores a collapsed inspector', async () => {
  const { callbacks, rerender } = show({ open: false });
  fireEvent.click(screen.getByRole('button', { name: 'Inspector' }));
  expect(callbacks.onOpenChange).toHaveBeenCalledWith(true);
  rerender(
    <ModelContextInspector {...callbacks} selectedNode={{ id: '', data: undefined }} open />,
  );
  expect(getProcessDetail).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Collapse inspector' }));
  expect(callbacks.onOpenChange).toHaveBeenCalledWith(false);
});

it.each([undefined, null])(
  'renders an uncalculated connection with missing endpoint details (%s)',
  (unbalancedAmount) => {
    show({
      selectedEdge: {
        id: 'edge',
        data: { connection: { unbalancedAmount: unbalancedAmount as any } },
      },
      authoring: false,
    });
    expect(screen.getByText('Not calculated')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Delete edge' })).not.toBeInTheDocument();
    expect(getProcessDetail).not.toHaveBeenCalled();
  },
);

it('renders sparse edge exchange cards, surfaces failed endpoint reads and retries', async () => {
  (getProcessDetail as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  (genProcessExchangeTableData as jest.Mock).mockReturnValueOnce([]).mockReturnValueOnce([]);
  const edge = {
    id: 'edge',
    data: { node: { sourceProcessId: 'source', targetProcessId: 'target' }, connection: {} },
  };
  show({ selectedEdge: edge });
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  expect(screen.getAllByText('—').length).toBeGreaterThan(1);
});

it('ignores late rejected exchange reads after unmount', async () => {
  let reject!: (error: Error) => void;
  (getProcessDetail as jest.Mock).mockReturnValueOnce(
    new Promise((_resolve, fail) => {
      reject = fail;
    }),
  );
  const { unmount } = show({ selectedNode: node() });
  unmount();
  await act(async () => reject(new Error('late')));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('blocks port mutations without a canvas node id and keeps non-reference view nodes read-only', async () => {
  const { rerender, callbacks } = show({ selectedNode: { ...node(), id: '' } });
  fireEvent.click(await screen.findByRole('checkbox', { name: 'water' }));
  expect(callbacks.markDirty).not.toHaveBeenCalled();
  rerender(
    <ModelContextInspector
      {...callbacks}
      selectedNode={{ ...node(), data: { ...node().data, quantitativeReference: '0' } }}
      authoring={false}
    />,
  );
  await screen.findByText('water');
  expect(screen.queryByText('Reference process')).not.toBeInTheDocument();
});
