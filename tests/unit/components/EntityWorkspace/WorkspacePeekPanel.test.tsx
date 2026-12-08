import {
  registerPeekInspectors,
  WorkspacePeekPanel,
} from '@/components/EntityWorkspace/WorkspacePeekPanel';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { makeTab, version } from './testUtils';

jest.mock('umi', () => require('./testUtils').umiMock);
jest.mock('@/components/EntityWorkspace/WorkspaceEntityRenderer', () => ({
  EntitySummaryCard: ({ entity }: any) => <div>Summary {entity.id}</div>,
  WorkspaceEntityRenderer: ({ tab, surface }: any) => (
    <div>
      Details {tab.id} {tab.mode} {surface}
    </div>
  ),
}));
jest.mock('@/components/EntityWorkspace/WorkspaceExchangeInspector', () => ({
  WorkspaceExchangeInspector: ({ internalId }: any) => <div>Exchange {internalId}</div>,
}));
jest.mock('@/components/EntityWorkspace/WorkspaceFlowPropertyInspector', () => ({
  WorkspaceFlowPropertyInspector: ({ internalId, mode }: any) => (
    <div>
      Lazy property {internalId ?? 'new'} {mode}
    </div>
  ),
}));
jest.mock('@/components/EntityWorkspace/WorkspaceUnitInspector', () => ({
  WorkspaceUnitInspector: ({ internalId, mode }: any) => (
    <div>
      Lazy unit {internalId ?? 'new'} {mode}
    </div>
  ),
}));

beforeEach(() => {
  workspaceActions.resetWorkspace();
  registerPeekInspectors({ flowProperty: undefined, unit: undefined });
});
afterEach(() => {
  workspaceActions.resetWorkspace();
  jest.restoreAllMocks();
  registerPeekInspectors({ flowProperty: undefined, unit: undefined });
});
const entity = {
  kind: 'entity' as const,
  type: 'flow' as const,
  entityKey: `flow:f:${version}`,
  id: 'f',
  version,
  lang: 'en',
  mode: 'view' as const,
  label: 'Preview flow',
};

it.each(['flowProperty', 'unit'] as const)(
  'resolves the default lazy %s inspector for new and existing rows',
  async (kind) => {
    workspaceActions.openPeek(
      kind === 'unit'
        ? { kind, unitGroupTabKey: 'parent', mode: 'create', label: 'Unit' }
        : { kind, flowTabKey: 'parent', mode: 'create', label: 'Property' },
    );
    render(<WorkspacePeekPanel />);
    const label = kind === 'unit' ? 'unit' : 'property';
    expect(await screen.findByText(`Lazy ${label} new create`)).toBeVisible();
    act(() =>
      workspaceActions.openPeek(
        kind === 'unit'
          ? { kind, unitGroupTabKey: 'parent', internalId: '7', mode: 'view', label: 'Unit' }
          : { kind, flowTabKey: 'parent', internalId: '7', mode: 'view', label: 'Property' },
      ),
    );
    expect(await screen.findByText(`Lazy ${label} 7 view`)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  },
);

it('previews and promotes an entity without an active tab, and reuses existing edit mode', () => {
  const open = jest.spyOn(workspaceActions, 'openEntity');
  const { container } = render(<WorkspacePeekPanel />);
  expect(container).toBeEmptyDOMElement();
  act(() => workspaceActions.openPeek(entity));
  fireEvent.click(screen.getByRole('button', { name: 'Show full details' }));
  expect(screen.getByText('Details f view peek')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Hide full details' }));
  expect(screen.queryByText('Details f view peek')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open in tab' }));
  expect(open).toHaveBeenLastCalledWith({
    ...entity,
    mode: 'view',
    title: entity.label,
    fromTabKey: undefined,
  });
  const key = getWorkspaceSnapshot().activeTabKey!;
  act(() => workspaceActions.updateTabMeta(key, { mode: 'edit' }));
  act(() => workspaceActions.openPeek(entity));
  fireEvent.click(screen.getByRole('button', { name: 'Show full details' }));
  expect(screen.getByText('Details f view peek')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Open in tab' }));
  expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'edit', fromTabKey: key }));
});

it('supports registered inspectors, exchange previews and returning to the prior preview', () => {
  registerPeekInspectors({
    unit: () => <div>Registered unit</div>,
    flowProperty: () => <div>Registered property</div>,
  });
  workspaceActions.openEntity(makeTab());
  workspaceActions.openPeek({
    kind: 'unit',
    unitGroupTabKey: 'parent',
    internalId: '1',
    mode: 'edit',
    label: 'Unit',
  });
  render(<WorkspacePeekPanel />);
  expect(screen.getByText('Registered unit')).toBeVisible();
  act(() =>
    workspaceActions.pushPeek({
      kind: 'flowProperty',
      flowTabKey: 'parent',
      internalId: '2',
      mode: 'edit',
      label: 'Property',
    }),
  );
  expect(screen.getByText('Registered property')).toBeVisible();
  act(() =>
    workspaceActions.pushPeek({
      kind: 'exchange',
      processTabKey: 'parent',
      internalId: '3',
      label: 'Exchange',
    }),
  );
  expect(screen.getByText('Exchange 3')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText('Registered property')).toBeVisible();
});
