import {
  EntitySummaryCard,
  WorkspaceEmpty,
  WorkspaceEntityRenderer,
  registerBuiltinEntityRenderers,
  registerEntityRenderer,
} from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import {
  fetchEntityDetailCached,
  extractEntitySummary,
  subscribeEntityCache,
  getEntityCacheRevision,
} from '@/services/workspace/entityCache';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { deferred, makeTab } from './testUtils';

jest.mock('umi', () => require('./testUtils').umiMock);
jest.mock('@/services/workspace/entityCache', () => ({
  ...jest.requireActual('@/services/workspace/entityCache'),
  makeEntityKey: (type: string, id: string, version: string) => `${type}:${id}:${version}`,
  fetchEntityDetailCached: jest.fn(),
  extractEntitySummary: jest.fn(),
  subscribeEntityCache: jest.fn(() => () => {}),
  getEntityCacheRevision: jest.fn(() => 0),
}));
jest.mock('@/pages/LifeCycleModels/Components/view', () => ({
  LifeCycleModelViewWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'LifeCycleModelViewWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/LifeCycleModels/Components/edit', () => ({
  LifeCycleModelEditWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'LifeCycleModelEditWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/LifeCycleModels/Components/create', () => ({
  LifeCycleModelCreateWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'LifeCycleModelCreateWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Processes/Components/edit', () => ({
  ProcessEditWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'ProcessEditWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Processes/Components/view', () => ({
  ProcessViewWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'ProcessViewWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Flows/Components/edit', () => ({
  FlowsEditWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'FlowsEditWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Flows/Components/view', () => ({
  FlowsViewWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'FlowsViewWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Flowproperties/Components/edit', () => ({
  FlowpropertiesEditWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'FlowpropertiesEditWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Flowproperties/Components/view', () => ({
  FlowpropertyViewWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'FlowpropertyViewWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Unitgroups/Components/edit', () => ({
  UnitGroupEditWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'UnitGroupEditWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Unitgroups/Components/view', () => ({
  UnitGroupViewWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'UnitGroupViewWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Contacts/Components/edit', () => ({
  ContactEditWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'ContactEditWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Contacts/Components/view', () => ({
  ContactViewWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'ContactViewWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Sources/Components/edit', () => ({
  SourceEditWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'SourceEditWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Sources/Components/view', () => ({
  SourceViewWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'SourceViewWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Processes/Components/create', () => ({
  ProcessCreateWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'ProcessCreateWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Flows/Components/create', () => ({
  FlowsCreateWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'FlowsCreateWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Flowproperties/Components/create', () => ({
  FlowpropertiesCreateWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'FlowpropertiesCreateWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Unitgroups/Components/create', () => ({
  UnitGroupCreateWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'UnitGroupCreateWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Contacts/Components/create', () => ({
  ContactCreateWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'ContactCreateWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));
jest.mock('@/pages/Sources/Components/create', () => ({
  SourceCreateWorkspace: ({ tab, surface }: any) => (
    <output data-testid='loaded-page'>
      {'SourceCreateWorkspace'}:{tab.id}:{surface}
    </output>
  ),
}));

const fetchDetail = jest.mocked(fetchEntityDetailCached);
const extract = jest.mocked(extractEntitySummary);
const summary = (patch = {}) => ({
  name: 'Loaded entity',
  metadata: 'Published metadata',
  references: [],
  ...patch,
});

beforeEach(() => {
  workspaceActions.resetWorkspace();
  fetchDetail.mockResolvedValue({ success: true } as any);
  extract.mockReturnValue(summary() as any);
});
afterEach(() => {
  cleanup();
  workspaceActions.resetWorkspace();
  jest.restoreAllMocks();
});

it('falls back to the summary and keeps newer renderer registrations on stale cleanup', async () => {
  const tab = makeTab();
  const view = render(<WorkspaceEntityRenderer tab={tab} />);
  expect(await screen.findByText('Loaded entity')).toBeVisible();
  let removeFirst!: () => void;
  let removeSecond!: () => void;
  act(() => {
    removeFirst = registerEntityRenderer('process', 'edit', ({ surface }) => (
      <div>First {surface}</div>
    ));
  });
  expect(screen.getByText('First tab')).toBeVisible();
  act(() => {
    removeSecond = registerEntityRenderer('process', 'edit', ({ surface }) => (
      <div>Second {surface}</div>
    ));
  });
  act(() => removeFirst());
  expect(screen.getByText('Second tab')).toBeVisible();
  act(() => removeSecond());
  expect(await screen.findByText('Loaded entity')).toBeVisible();
  view.unmount();
});

it('executes all 21 lazy page loaders and passes the exact identity and surface to each', async () => {
  registerBuiltinEntityRenderers();
  registerBuiltinEntityRenderers();
  const names = {
    lifecyclemodel: [
      'LifeCycleModelViewWorkspace',
      'LifeCycleModelEditWorkspace',
      'LifeCycleModelCreateWorkspace',
    ],
    process: ['ProcessViewWorkspace', 'ProcessEditWorkspace', 'ProcessCreateWorkspace'],
    flow: ['FlowsViewWorkspace', 'FlowsEditWorkspace', 'FlowsCreateWorkspace'],
    flowproperty: [
      'FlowpropertyViewWorkspace',
      'FlowpropertiesEditWorkspace',
      'FlowpropertiesCreateWorkspace',
    ],
    unitgroup: ['UnitGroupViewWorkspace', 'UnitGroupEditWorkspace', 'UnitGroupCreateWorkspace'],
    contact: ['ContactViewWorkspace', 'ContactEditWorkspace', 'ContactCreateWorkspace'],
    source: ['SourceViewWorkspace', 'SourceEditWorkspace', 'SourceCreateWorkspace'],
  } as const;
  for (const type of Object.keys(names) as (keyof typeof names)[]) {
    for (const [index, mode] of (['view', 'edit', 'create'] as const).entries()) {
      const tab = makeTab({ type, mode, id: `${type}-${mode}` });
      const view = render(<WorkspaceEntityRenderer tab={tab} surface='peek' />);
      expect(await screen.findByTestId('loaded-page')).toHaveTextContent(
        `${names[type][index]}:${tab.id}:peek`,
      );
      view.unmount();
    }
  }
});

it('renders the empty state and server snapshots', () => {
  expect(
    renderToString(<WorkspaceEntityRenderer tab={makeTab({ type: 'contact', mode: 'view' })} />),
  ).toContain('ContactViewWorkspace');
  expect(renderToString(<EntitySummaryCard entity={makeTab()} />)).toContain('Loading');
  render(<WorkspaceEmpty />);
  expect(screen.getByText('Search for a dataset and open it to get started.')).toBeVisible();
});

it('retries failed summaries and opens callbacks and references', async () => {
  fetchDetail.mockResolvedValueOnce({ success: false } as any);
  const ref = {
    type: 'flow',
    id: 'flow-1',
    version: '02.00.000',
    label: 'Referenced flow',
    roleKey: 'exchange',
  };
  extract.mockReturnValue(summary({ references: [ref] }) as any);
  const onPeek = jest.fn();
  const onTab = jest.fn();
  const pushPeek = jest.spyOn(workspaceActions, 'pushPeek');
  render(<EntitySummaryCard entity={makeTab()} onPeek={onPeek} onTab={onTab} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Loaded entity')).toBeVisible();
  expect(screen.getByText('Published metadata')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Quick preview' }));
  fireEvent.click(screen.getByRole('button', { name: 'Open in tab' }));
  expect(onPeek).toHaveBeenCalledTimes(1);
  expect(onTab).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: /Referenced flow/ }));
  expect(pushPeek).toHaveBeenCalledWith({
    kind: 'entity',
    ...ref,
    entityKey: 'flow:flow-1:02.00.000',
    lang: 'en',
    mode: 'view',
  });
});

it('does not fetch incomplete identities and omits optional summary content', async () => {
  const view = render(
    <EntitySummaryCard entity={makeTab({ id: '' })} showReferences={false} onTab={jest.fn()} />,
  );
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeVisible();
  expect(fetchDetail).not.toHaveBeenCalled();
  view.rerender(<EntitySummaryCard entity={makeTab({ version: '' })} onPeek={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  expect(fetchDetail).not.toHaveBeenCalled();
  extract.mockReturnValue(
    summary({
      metadata: '',
      references: [{ type: 'contact', id: 'hidden', version: '1', label: 'Hidden reference' }],
    }) as any,
  );
  view.rerender(<EntitySummaryCard entity={makeTab()} showReferences={false} />);
  expect(await screen.findByText('Loaded entity')).toBeVisible();
  expect(screen.queryByText('Published metadata')).not.toBeInTheDocument();
  expect(screen.queryByText('Hidden reference')).not.toBeInTheDocument();
});

it('rejects stale fetches and reloads on entity-cache revisions', async () => {
  const old = deferred<any>();
  const next = deferred<any>();
  fetchDetail.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  extract.mockImplementation((_type, detail: any) => summary({ name: detail.name }) as any);
  const view = render(<EntitySummaryCard entity={makeTab({ id: 'old' })} />);
  view.rerender(<EntitySummaryCard entity={makeTab({ id: 'next' })} />);
  await act(async () => next.resolve({ success: true, name: 'Current result' }));
  expect(screen.getByText('Current result')).toBeVisible();
  await act(async () => old.resolve({ success: true, name: 'Stale result' }));
  expect(screen.queryByText('Stale result')).not.toBeInTheDocument();
  jest.mocked(getEntityCacheRevision).mockReturnValue(1);
  fetchDetail.mockResolvedValue({ success: true, name: 'Revised result' } as any);
  act(() => {
    for (const [listener] of jest.mocked(subscribeEntityCache).mock.calls) listener();
  });
  expect(await screen.findByText('Revised result')).toBeVisible();
});
