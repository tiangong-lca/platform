import { useEffect, useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  states: [] as unknown[],
  savedCallbacks: [] as Array<() => void>,
}));
vi.mock('@/features/datasets/lifecyclemodels/modelNodeActions', () => ({
  resolveModelNodeAction: (...args: unknown[]) => mocks.resolve(...args),
}));
vi.mock('@/features/datasets/processes/ProcessViewSheet', () => ({
  ProcessViewSheet: ({ id, version, onClose }: any) => (
    <div>
      process-view {id}@{version}
      <button type='button' onClick={onClose}>
        Close view
      </button>
    </div>
  ),
}));
vi.mock('@/features/datasets/lifecyclemodels/ModelViewWorkspace', () => ({
  ModelViewWorkspace: ({ id, version, onClose }: any) => (
    <div>
      model-view {id}@{version}
      <button type='button' onClick={onClose}>
        Close view
      </button>
    </div>
  ),
}));
import { AppIntlProvider, useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  ModelNodeWorkspace,
  type ModelNodeWorkspaceProps,
} from '@/features/datasets/lifecyclemodels/ModelNodeWorkspace';
const reference = { nodeId: 'node', id: 'process', version: '01.00.001' };
const processJson = { processDataSet: { value: 1 } };
function ChildEditor({ state, onClose, onSaved, kind, hideReviewAction }: any) {
  const [draft, setDraft] = useState('');
  useEffect(() => {
    mocks.states.push(state);
    setDraft('');
  }, [state]);
  mocks.savedCallbacks.push(onSaved);
  return (
    <div data-testid='child-editor' data-kind={kind} data-hidden-review={String(hideReviewAction)}>
      {state.id}@{state.version}
      <input
        aria-label='Child draft'
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type='button' onClick={onSaved}>
        Save child
      </button>
      <button type='button' onClick={onClose}>
        Close child
      </button>
    </div>
  );
}
vi.mock('@/features/datasets/processes/ProcessFormSheet', () => ({
  ProcessFormSheet: (props: any) => <ChildEditor {...props} kind='process-edit' />,
}));
function Language() {
  const { setLocale } = useAppLocale();
  return (
    <button type='button' onClick={() => setLocale('de-DE')}>
      Change locale
    </button>
  );
}
function wrap(props: Partial<ModelNodeWorkspaceProps> = {}) {
  const defaults: ModelNodeWorkspaceProps = {
    reference,
    onClose: vi.fn(),
    onSaved: vi.fn().mockResolvedValue(undefined),
    renderModelEditor: (state, onClose, onSaved) => (
      <ChildEditor
        state={state}
        onClose={onClose}
        onSaved={onSaved}
        kind='model-edit'
        hideReviewAction
      />
    ),
  };
  const content = (next: Partial<ModelNodeWorkspaceProps>) => (
    <MemoryRouter>
      <AppIntlProvider initialLocale='en-US'>
        <Language />
        <ModelNodeWorkspace {...defaults} {...next} />
      </AppIntlProvider>
    </MemoryRouter>
  );
  const result = render(content(props));
  return {
    ...result,
    rerenderProps: (next: Partial<ModelNodeWorkspaceProps>) =>
      result.rerender(content({ ...props, ...next })),
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.states.length = 0;
  mocks.savedCallbacks.length = 0;
  mocks.resolve.mockResolvedValue({
    kind: 'process-edit',
    id: 'process',
    version: '01.00.001',
    processJson,
  });
});
describe('model node child workspaces', () => {
  it.each(['process-edit', 'model-edit'] as const)(
    'keeps %s state identity and its draft across locale and parent rerenders',
    async (kind) => {
      mocks.resolve.mockResolvedValue({
        kind,
        id: 'exact-target',
        version: '03.01.023',
        processJson,
      });
      const view = wrap();
      await screen.findByTestId('child-editor');
      await userEvent.type(
        screen.getByRole('textbox', { name: 'Child draft' }),
        'unsaved child content',
      );
      await userEvent.click(screen.getByText('Change locale'));
      view.rerenderProps({ onClose: vi.fn() });
      expect(screen.getByRole('textbox', { name: 'Child draft' })).toHaveValue(
        'unsaved child content',
      );
      expect(screen.getByTestId('child-editor')).toHaveAttribute('data-hidden-review', 'true');
      expect(mocks.states).toHaveLength(1);
      expect(mocks.resolve).toHaveBeenCalledTimes(1);
      expect(mocks.states[0]).toEqual({ action: 'edit', id: 'exact-target', version: '03.01.023' });
    },
  );
  it.each(['process-view', 'model-view'] as const)(
    'uses the exact target for %s without any editor',
    async (kind) => {
      const close = vi.fn();
      mocks.resolve.mockResolvedValue({
        kind,
        id: 'exact-target',
        version: '03.01.023',
        processJson,
      });
      wrap({ onClose: close });
      await screen.findByText(kind + ' exact-target@03.01.023');
      expect(screen.queryByTestId('child-editor')).not.toBeInTheDocument();
      await userEvent.click(screen.getByText('Close view'));
      expect(close).toHaveBeenCalledOnce();
    },
  );
  it.each(['process-edit', 'model-edit'] as const)(
    'forwards a successful %s save with its original node/version and prior JSON',
    async (kind) => {
      mocks.resolve.mockResolvedValueOnce({
        kind,
        id: 'exact-target',
        version: '03.01.023',
        processJson,
      });
      const saved = vi.fn().mockResolvedValue(undefined),
        close = vi.fn();
      wrap({ onSaved: saved, onClose: close });
      await screen.findByTestId('child-editor');
      await userEvent.click(screen.getByText('Save child'));
      await waitFor(() => expect(close).toHaveBeenCalledOnce());
      expect(saved).toHaveBeenCalledWith(reference, processJson);
    },
  );
  it('retries failed exact reads without opening a fallback version', async () => {
    mocks.resolve.mockRejectedValueOnce(new Error('private backend detail'));
    wrap();
    const alert = await screen.findByRole('alert');
    expect(alert).not.toHaveTextContent('private backend detail');
    expect(screen.getByText('process (01.00.001)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByTestId('child-editor');
    expect(mocks.resolve).toHaveBeenCalledTimes(2);
    expect(mocks.resolve.mock.calls.every(([value]) => value === reference)).toBe(true);
  });
  it('retries only readback after a confirmed child save, without repeating the mutation', async () => {
    const saved = vi
        .fn()
        .mockRejectedValueOnce(new Error('private failure'))
        .mockResolvedValueOnce(undefined),
      close = vi.fn();
    wrap({ onSaved: saved, onClose: close });
    await screen.findByTestId('child-editor');
    await userEvent.click(screen.getByText('Save child'));
    await screen.findByRole('alert');
    expect(close).not.toHaveBeenCalled();
    expect(screen.queryByTestId('child-editor')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(saved).toHaveBeenCalledTimes(2);
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
  });
  it.each(['resolve', 'reject'] as const)(
    'ignores stale lookup %s after node/context changes',
    async (outcome) => {
      let finish!: (value: any) => void, fail!: (value: any) => void;
      mocks.resolve.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            finish = resolve;
            fail = reject;
          }),
      );
      const view = wrap();
      view.rerenderProps({ reference: { ...reference, nodeId: 'other-node', id: 'other' } });
      await screen.findByTestId('child-editor');
      await act(async () => {
        if (outcome === 'resolve')
          finish({ kind: 'model-edit', id: 'obsolete-model', version: '99.00.000', processJson });
        else fail(new Error('stale failure'));
      });
      expect(screen.queryByText(/obsolete-model/)).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );
  it.each(['resolve', 'reject'] as const)(
    'does not close or overwrite a new child after old saved readback %s',
    async (outcome) => {
      let finish!: (value: any) => void, fail!: (value: any) => void;
      const saved = vi.fn().mockImplementationOnce(
          () =>
            new Promise((resolve, reject) => {
              finish = resolve;
              fail = reject;
            }),
        ),
        close = vi.fn();
      const view = wrap({ onSaved: saved, onClose: close });
      await screen.findByTestId('child-editor');
      await userEvent.click(screen.getByText('Save child'));
      mocks.resolve.mockResolvedValueOnce({
        kind: 'model-edit',
        id: 'new-model',
        version: '04.00.000',
        processJson,
      });
      view.rerenderProps({ reference: { ...reference, nodeId: 'new', id: 'other' } });
      await screen.findByTestId('child-editor');
      await act(async () => {
        if (outcome === 'resolve') finish(undefined);
        else fail(new Error('obsolete readback'));
      });
      expect(close).not.toHaveBeenCalled();
      expect(screen.getByTestId('child-editor')).toHaveTextContent('new-model@04.00.000');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );
  it('disarms close and save callbacks when their workspace has already closed', async () => {
    const close = vi.fn(),
      saved = vi.fn();
    const view = wrap({ onClose: close, onSaved: saved });
    await screen.findByTestId('child-editor');
    const oldSave = mocks.savedCallbacks.at(-1)!;
    view.rerenderProps({ reference: null });
    await act(async () => oldSave());
    expect(saved).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(screen.queryByTestId('child-editor')).not.toBeInTheDocument();
  });
  it('allows closing the original loading shell', async () => {
    mocks.resolve.mockImplementationOnce(() => new Promise(() => {}));
    const close = vi.fn();
    wrap({ onClose: close });
    expect(screen.getByRole('dialog')).toHaveClass('w-full', 'max-w-full', 'sm:max-w-3xl');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledOnce();
  });
});
