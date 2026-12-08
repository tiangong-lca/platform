import { WorkspaceExchangeInspector } from '@/components/EntityWorkspace/WorkspaceExchangeInspector';
import { patchWorkspaceExchange } from '@/components/EntityWorkspace/ProcessExchangeGrid';
import { useAllocationTargets } from '@/pages/Processes/Components/Exchange/allocationEditor';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { getLangText } from '@/services/general/util';
type DraftController = import('@/services/workspace/types').DraftController;
type WorkspaceTab = import('@/services/workspace/types').WorkspaceTab;
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { makeTab } from './testUtils';

jest.mock('umi', () => require('./testUtils').umiMock);
jest.mock('@/services/general/util', () => ({
  ...jest.requireActual('@/services/general/util'),
  getLangText: jest.fn(
    (data: any, lang: string) =>
      (Array.isArray(data) ? data : [data]).find((item: any) => item?.['@xml:lang'] === lang)?.[
        '#text'
      ] ?? '-',
  ),
}));
jest.mock('@/components/EntityWorkspace/ProcessExchangeGrid', () => ({
  exchangeReference: (exchange: any) => exchange.referenceToFlowDataSet,
  exchangeDisplayName: () => 'Exchange flow',
  patchWorkspaceExchange: jest.fn(),
}));
jest.mock('@/pages/Processes/Components/Exchange/allocationEditor', () => ({
  __esModule: true,
  useAllocationTargets: jest.fn(() => ({ targets: [], loading: false, failed: false })),
  default: ({ onChange, loading, failed }: any) => (
    <button
      type='button'
      disabled={!onChange}
      data-loading={loading}
      data-failed={failed}
      onClick={() =>
        onChange([{ '@internalReferenceToCoProduct': '9', '@allocatedFraction': '0.5' }])
      }
    >
      Change allocation
    </button>
  ),
}));
jest.mock('@/components/EntityWorkspace/WorkspaceEntityRenderer', () => ({
  EntitySummaryCard: ({ entity, onPeek, onTab }: any) => (
    <div>
      <output>
        {entity.id}:{entity.lang}
      </output>
      <button type='button' onClick={onPeek}>
        Preview flow
      </button>
      <button type='button' onClick={onTab}>
        Open flow tab
      </button>
    </div>
  ),
}));

beforeEach(() => {
  workspaceActions.resetWorkspace();
  jest.clearAllMocks();
});
afterEach(() => {
  workspaceActions.resetWorkspace();
  jest.restoreAllMocks();
});
async function setup({
  exchange = {},
  tabPatch = {},
  controllerPatch = {},
  context = undefined,
}: {
  exchange?: any;
  tabPatch?: Partial<WorkspaceTab>;
  controllerPatch?: Partial<DraftController>;
  context?: any;
} = {}) {
  const key = workspaceActions.openEntity(makeTab(tabPatch));
  const controller = {
    save: async () => true,
    getExchange: () => exchange,
    getExchanges: () => [exchange],
    getProcessContext: () => context,
    updateExchange: jest.fn(),
    ...controllerPatch,
  };
  workspaceActions.registerController(key, controller);
  let view!: import('@testing-library/react').RenderResult;
  await act(async () => {
    view = render(<WorkspaceExchangeInspector processTabKey={key} internalId='7' />);
  });
  return { ...view, key, controller };
}
const patch = jest.mocked(patchWorkspaceExchange);

it('reports a missing exchange and uses the canonical language without a parent', () => {
  render(<WorkspaceExchangeInspector processTabKey='missing' internalId='7' />);
  expect(screen.getByText('Could not load the dataset. Please retry.')).toBeVisible();
  expect(useAllocationTargets).toHaveBeenCalledWith([], CANONICAL_CONTENT_LANGUAGE);
});

it('patches direction, quantitative reference, amounts, derivation, location, comments, and allocation', async () => {
  const comments = [
    null,
    { '@xml:lang': 'en', '#text': 'Old comment' },
    { '@xml:lang': 'fr', '#text': 'French comment' },
  ];
  const exchange = {
    exchangeDirection: 'input',
    meanAmount: '2',
    resultingAmount: '3',
    location: 'old',
    generalComment: comments,
    allocations: { extra: 'preserved', allocation: [] },
  };
  const { key } = await setup({ exchange, context: { lang: 'en' } });
  await act(async () => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Exchange direction' }));
  });
  await act(async () => {
    fireEvent.click(screen.getByText('Output', { selector: '.ant-select-item-option-content' }));
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', { exchangeDirection: 'OUTPUT' });
  await act(async () => {
    fireEvent.click(screen.getByRole('switch', { name: 'Quantitative reference' }));
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', { quantitativeReference: true });
  await act(async () => {
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Mean amount' }), {
      target: { value: '4.5' },
    });
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', { meanAmount: '4.5' });
  await act(async () => {
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Resulting amount' }), {
      target: { value: '' },
    });
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', { resultingAmount: undefined });
  await act(async () => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Data derivation type / status' }));
  });
  await act(async () => {
    fireEvent.click(
      screen.getByText('Calculated', { selector: '.ant-select-item-option-content' }),
    );
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', { dataDerivationTypeStatus: 'Calculated' });
  await act(async () => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Location' }), {
      target: { value: 'DE' },
    });
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', { location: 'DE' });
  expect(screen.getByRole('textbox', { name: 'Comment' })).toHaveValue('Old comment');
  await act(async () => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Comment' }), {
      target: { value: 'Updated comment' },
    });
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', {
    generalComment: [null, comments[2], { '@xml:lang': 'en', '#text': 'Updated comment' }],
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Change allocation' }));
  });
  expect(patch).toHaveBeenLastCalledWith(key, '7', {
    allocations: {
      extra: 'preserved',
      allocation: [{ '@internalReferenceToCoProduct': '9', '@allocatedFraction': '0.5' }],
    },
  });
});

it.each([{ mode: 'view' as const }, { canEdit: false }, { disabled: true }])(
  'blocks programmatic edits for readonly tab flags %j',
  async (tabPatch) => {
    await setup({ tabPatch });
    fireEvent.change(screen.getByRole('textbox', { name: 'Location' }), {
      target: { value: 'Blocked' },
    });
    expect(patch).not.toHaveBeenCalled();
    expect(screen.getByRole('switch')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Change allocation' })).toBeDisabled();
  },
);

it('disables mutation for context permissions and missing update or exchange-list methods', async () => {
  const { rerender, key, controller } = await setup({ context: { lang: 'fr', disabled: true } });
  expect(screen.getByRole('textbox', { name: 'Location' })).toBeDisabled();
  act(() => {
    workspaceActions.registerController(key, {
      ...controller,
      getProcessContext: undefined,
      updateExchange: undefined,
      getExchanges: undefined,
    });
  });
  rerender(<WorkspaceExchangeInspector processTabKey={key} internalId='7' />);
  expect(screen.getByRole('textbox', { name: 'Location' })).toBeDisabled();
  act(() => {
    workspaceActions.registerController(key, {
      ...controller,
      getProcessContext: undefined,
      getExchanges: undefined,
    });
  });
  rerender(<WorkspaceExchangeInspector processTabKey={key} internalId='7' />);
  expect(screen.getByRole('textbox', { name: 'Location' })).not.toBeDisabled();
  expect(screen.getByRole('switch')).toBeDisabled();
});

it.each(['Named flow', ''])(
  'routes referenced flows with a description or ID fallback: %s',
  async (label) => {
    jest.mocked(getLangText).mockReturnValue(label);
    const { key } = await setup({
      exchange: { referenceToFlowDataSet: { '@refObjectId': 'flow-1', '@version': '2' } },
      context: { lang: 'de' },
    });
    const peek = jest.spyOn(workspaceActions, 'pushPeek');
    const open = jest.spyOn(workspaceActions, 'openEntity');
    fireEvent.click(screen.getByRole('button', { name: 'Preview flow' }));
    expect(peek).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'entity',
        id: 'flow-1',
        version: '2',
        lang: 'de',
        label: label || 'flow-1',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open flow tab' }));
    expect(open).toHaveBeenCalledWith({
      type: 'flow',
      id: 'flow-1',
      version: '2',
      lang: 'de',
      mode: 'view',
      title: label || 'flow-1',
      fromTabKey: key,
    });
  },
);

it('omits a flow card for an incomplete reference', async () => {
  await setup({ exchange: { referenceToFlowDataSet: { '@refObjectId': 'flow-1' } } });
  expect(screen.queryByRole('button', { name: 'Preview flow' })).not.toBeInTheDocument();
});
