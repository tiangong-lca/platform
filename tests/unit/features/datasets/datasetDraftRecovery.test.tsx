import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  identity: { ownerId: 'owner-a' as string | null, generation: 1 },
  listeners: new Set<() => void>(),
  load: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  version: vi.fn(),
  saved: vi.fn(),
  check: vi.fn(),
  review: vi.fn(),
  source: vi.fn(),
  latest: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}));
vi.mock('@/services/auth/taskCenters', () => ({
  getAdmittedSessionIdentity: () => mocks.identity,
  subscribeTaskCenterIdentity: (listener: () => void) => {
    mocks.listeners.add(listener);
    return () => mocks.listeners.delete(listener);
  },
}));
vi.mock('sonner', () => ({
  toast: { success: mocks.success, error: mocks.error, warning: mocks.warning },
}));
vi.mock('@/features/datasets/shared/datasetOptions', () => ({
  resolveDefaultSourceReference: mocks.source,
  refreshReferenceToLatest: mocks.latest,
}));
vi.mock('@/features/datasets/shared/datasetValidationRunner', () => ({
  runDatasetCheck: mocks.check,
  runDatasetSubmitForReview: mocks.review,
}));
import { useDatasetFormController } from '@/features/datasets/shared/useDatasetFormController';
import { DATASET_DRAFT_TTL_MS } from '@/features/datasets/shared/datasetDraftStore';
import type { DatasetFormOpenState } from '@/features/datasets/shared/DatasetListWorkbench';
const ID = '11111111-1111-4111-8111-111111111111';
const VERSION = '01.00.000';
const state: DatasetFormOpenState = { action: 'edit', id: ID, version: VERSION };
const detail = () => ({
  success: true,
  data: {
    id: ID,
    version: VERSION,
    json: { contactDataSet: { info: { name: 'server' } } },
    modifiedAt: '2026-12-12T00:00:00Z',
    stateCode: 0,
  },
});
function setup(initialState: DatasetFormOpenState | null = state) {
  return renderHook(
    ({ state }) =>
      useDatasetFormController({
        state,
        defaultTab: 'info',
        table: 'contacts',
        datasetType: 'contact data set',
        importKey: 'contactDataSet',
        createEmpty: () => ({ info: { name: '' } }),
        parseFromRaw: (value) => value as Record<string, any>,
        buildOrderedJson: (_id, data) => ({ contactDataSet: data }),
        loadDetail: mocks.load,
        createRecord: mocks.create,
        updateRecord: mocks.update,
        createVersionRecord: mocks.version,
        normalizeSdkDetails: () => [],
        onSaved: mocks.saved,
      }),
    {
      initialProps: { state: initialState },
      wrapper: ({ children }: { children: ReactNode }) => (
        <IntlProvider locale='en'>{children}</IntlProvider>
      ),
    },
  );
}
const flush = () => act(async () => {});
async function retain() {
  const view = setup();
  await flush();
  act(() => view.result.current.updateField(['info', 'name'], 'private pending edits'));
  expect(view.result.current.retainDraft?.()).toBe(true);
  view.unmount();
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.identity = { ownerId: 'owner-a', generation: 1 };
  mocks.listeners.forEach((listener) => listener());
  mocks.load.mockResolvedValue(detail());
  mocks.update.mockResolvedValue({ error: null });
  mocks.create.mockResolvedValue({ error: null });
  mocks.version.mockResolvedValue({ error: null });
  mocks.check.mockResolvedValue({ valid: true, errorTabs: [] });
  mocks.review.mockResolvedValue(true);
});
afterEach(() => {
  mocks.listeners.forEach((listener) => listener());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('verified in-memory edit recovery', () => {
  it('holds dirty snapshots automatically, requires an explicit choice and rechecks the source before restoration', async () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const first = setup();
    await flush();
    act(() => first.result.current.updateField(['info', 'name'], 'private pending edits'));
    await act(async () => vi.advanceTimersByTimeAsync(350));
    first.unmount();
    const reopened = setup();
    await flush();
    expect(reopened.result.current.recovery.pending).toBe(true);
    expect(reopened.result.current.ready).toBe(false);
    expect(reopened.result.current.formData.info.name).toBe('server');
    await act(async () => {
      await reopened.result.current.handleSave();
      await reopened.result.current.handleCheckData();
      await reopened.result.current.handleSubmitReview();
    });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.review).not.toHaveBeenCalled();
    await act(async () => reopened.result.current.recovery.onRestore());
    expect(reopened.result.current.formData.info.name).toBe('private pending edits');
    expect(reopened.result.current.dirty).toBe(true);
    await act(async () => reopened.result.current.handleSave());
    reopened.unmount();
    const saved = setup();
    await flush();
    expect(saved.result.current.recovery.pending).toBe(false);
    saved.unmount();
    expect(storage).not.toHaveBeenCalled();
  });
  it('discards without applying the old snapshot and cancels the pending debounce', async () => {
    await retain();
    const reopened = setup();
    await flush();
    act(() => reopened.result.current.recovery.onDiscard());
    expect(reopened.result.current.formData.info.name).toBe('server');
    expect(reopened.result.current.recovery.pending).toBe(false);
    act(() => reopened.result.current.updateField(['info', 'name'], 'temporary'));
    act(() => reopened.result.current.discardDraft());
    await act(async () => vi.advanceTimersByTimeAsync(350));
    reopened.unmount();
    const next = setup();
    await flush();
    expect(next.result.current.recovery.pending).toBe(false);
    next.unmount();
  });
  it.each(['revision', 'contents', 'state'] as const)(
    'rejects snapshots when source %s changes before reopening',
    async (kind) => {
      await retain();
      const changed = detail();
      if (kind === 'revision') changed.data.modifiedAt = '2026-12-12T01:00:00Z';
      else if (kind === 'contents') changed.data.json.contactDataSet.info.name = 'changed server';
      else changed.data.stateCode = 20;
      mocks.load.mockResolvedValue(changed);
      const reopened = setup();
      await flush();
      expect(reopened.result.current.recovery.pending).toBe(false);
      expect(reopened.result.current.dirty).toBe(false);
      expect(mocks.warning).toHaveBeenCalledWith(
        'The source version changed. The previous local draft cannot be restored.',
      );
      reopened.unmount();
    },
  );
  it('rejects a source changed or mismatched after the prompt and reloads the exact saved version', async () => {
    await retain();
    const reopened = setup();
    await flush();
    mocks.load.mockResolvedValueOnce({ ...detail(), data: { ...detail().data, id: 'different' } });
    await act(async () => reopened.result.current.recovery.onRestore());
    await flush();
    expect(reopened.result.current.formData.info.name).toBe('server');
    expect(reopened.result.current.recovery.pending).toBe(false);
    expect(mocks.warning).toHaveBeenCalled();
    reopened.unmount();
  });
  it.each([undefined, { success: false, data: null }, new Error('offline')])(
    'retains a snapshot when source verification is unavailable (%j)',
    async (response) => {
      await retain();
      const reopened = setup();
      await flush();
      if (response instanceof Error) mocks.load.mockRejectedValueOnce(response);
      else mocks.load.mockResolvedValueOnce(response);
      await act(async () => reopened.result.current.recovery.onRestore());
      expect(reopened.result.current.recovery.pending).toBe(true);
      expect(reopened.result.current.formData.info.name).toBe('server');
      expect(mocks.error).toHaveBeenCalledWith(
        'Could not verify this version. Your local draft is retained. Retry before restoring.',
      );
      await act(async () => reopened.result.current.recovery.onRestore());
      expect(reopened.result.current.formData.info.name).toBe('private pending edits');
      reopened.unmount();
    },
  );
  it('expires a pending prompt safely and does not restore after session invalidation', async () => {
    await retain();
    const reopened = setup();
    await flush();
    await act(async () => vi.advanceTimersByTimeAsync(DATASET_DRAFT_TTL_MS));
    await act(async () => reopened.result.current.recovery.onRestore());
    expect(reopened.result.current.recovery.pending).toBe(false);
    expect(mocks.warning).toHaveBeenCalledWith(
      'The local draft expired or the session changed. The latest saved data is shown.',
    );
    reopened.unmount();
    await retain();
    mocks.identity = { ownerId: null, generation: 2 };
    mocks.listeners.forEach((listener) => listener());
    const anonymous = setup();
    await flush();
    expect(anonymous.result.current.retainDraft).toBeUndefined();
    expect(anonymous.result.current.recovery.pending).toBe(false);
    anonymous.unmount();
    mocks.identity = { ownerId: 'owner-b', generation: 3 };
    const foreign = setup();
    await flush();
    expect(foreign.result.current.recovery.pending).toBe(false);
    foreign.unmount();
  });
  it('does not apply a delayed restore or refresh-reference response to a replacement editor', async () => {
    await retain();
    const reopened = setup();
    await flush();
    let resolve!: (value: unknown) => void;
    mocks.load.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    let restoring!: Promise<void>;
    act(() => {
      restoring = reopened.result.current.recovery.onRestore();
    });
    reopened.rerender({ state: null });
    await flush();
    await act(async () => {
      resolve(detail());
      await restoring;
    });
    expect(mocks.warning).not.toHaveBeenCalled();
    reopened.unmount();
    const current = setup();
    await flush();
    act(() => current.result.current.recovery.onDiscard());
    mocks.latest.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    let refreshing!: Promise<void>;
    act(() => {
      refreshing = current.result.current.updateReferenceToLatest('contacts', ['reference'], null);
    });
    current.rerender({ state: null });
    await flush();
    current.rerender({ state: { ...state, id: 'replacement' } });
    await flush();
    await act(async () => {
      resolve({ '@refObjectId': 'old-ref' });
      await refreshing;
    });
    expect(current.result.current.formData.reference).toBeUndefined();
    current.unmount();
  });
  it('offers retention only for admitted existing-record edits and reports bounded-memory failures', async () => {
    const created = setup({ action: 'create' });
    await flush();
    expect(created.result.current.retainDraft).toBeUndefined();
    await act(async () => created.result.current.recovery.onRestore());
    created.unmount();
    const view = setup();
    await flush();
    act(() => view.result.current.updateField(['large'], 'x'.repeat(21 * 1024 * 1024)));
    expect(view.result.current.retainDraft?.()).toBe(false);
    expect(mocks.error).toHaveBeenCalledWith(
      'The draft could not be retained in memory. Keep editing or save before leaving.',
    );
    view.unmount();
  });
});

describe('editor transaction ownership', () => {
  it.each(['save', 'check', 'review'] as const)(
    'ignores late %s success from A after B opens without clearing B busy/dirty state',
    async (operation) => {
      const view = setup();
      await flush();
      let resolve!: (value: unknown) => void;
      const service =
        operation === 'save' ? mocks.update : operation === 'check' ? mocks.check : mocks.review;
      service.mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        }),
      );
      let pending!: Promise<void>;
      act(() => {
        pending =
          operation === 'save'
            ? view.result.current.handleSave()
            : operation === 'check'
              ? view.result.current.handleCheckData()
              : view.result.current.handleSubmitReview();
      });
      const options =
        operation === 'check'
          ? mocks.check.mock.calls.at(-1)?.[0]
          : operation === 'review'
            ? mocks.review.mock.calls.at(-1)?.[0]
            : null;
      view.rerender({ state: null });
      await flush();
      mocks.load.mockResolvedValue({ ...detail(), data: { ...detail().data, id: 'replacement' } });
      view.rerender({ state: { ...state, id: 'replacement' } });
      await flush();
      act(() => view.result.current.updateField(['info', 'name'], 'B edits'));
      await act(async () => {
        resolve(
          operation === 'check'
            ? { valid: true, errorTabs: ['old-tab'] }
            : operation === 'review'
              ? true
              : { error: null },
        );
        await pending;
      });
      expect(mocks.saved).not.toHaveBeenCalled();
      expect(view.result.current.formData.info.name).toBe('B edits');
      expect(view.result.current.dirty).toBe(true);
      expect(view.result.current.errorTabs).toEqual([]);
      options?.onNavigateTab('old-tab');
      expect(view.result.current.activeTab).toBe('info');
      expect(options?.isCurrent?.() ?? false).toBe(false);
      view.unmount();
    },
  );
  it('rejects all retained handlers from a replaced editor and accepts current validation navigation', async () => {
    const view = setup();
    await flush();
    const previous = view.result.current;
    view.rerender({ state: null });
    await flush();
    mocks.load.mockResolvedValue({ ...detail(), data: { ...detail().data, id: 'replacement' } });
    view.rerender({ state: { ...state, id: 'replacement' } });
    await flush();
    act(() => view.result.current.updateField(['info', 'name'], 'B edits'));
    act(() => {
      previous.discardDraft();
      previous.setFormData({ info: { name: 'old content' } });
    });
    expect(previous.retainDraft?.()).toBe(false);
    expect(view.result.current.dirty).toBe(true);
    expect(view.result.current.formData.info.name).toBe('B edits');
    act(() => view.result.current.discardDraft());
    mocks.check.mockImplementationOnce(async (options) => {
      options.onNavigateTab('current-check');
      return { valid: false, errorTabs: ['current-check'] };
    });
    await act(async () => view.result.current.handleCheckData());
    expect(view.result.current.activeTab).toBe('current-check');
    mocks.review.mockImplementationOnce(async (options) => {
      options.onNavigateTab('current-review');
      return false;
    });
    await act(async () => view.result.current.handleSubmitReview());
    expect(view.result.current.activeTab).toBe('current-review');
    view.unmount();
  });

  it('does not clear B saving state when A finishes later', async () => {
    const view = setup();
    await flush();
    let resolveA!: (value: unknown) => void;
    let resolveB!: (value: unknown) => void;
    mocks.update.mockReturnValueOnce(
      new Promise((done) => {
        resolveA = done;
      }),
    );
    let pendingA!: Promise<void>;
    act(() => {
      pendingA = view.result.current.handleSave();
    });
    view.rerender({ state: null });
    await flush();
    mocks.load.mockResolvedValue({ ...detail(), data: { ...detail().data, id: 'replacement' } });
    view.rerender({ state: { ...state, id: 'replacement' } });
    await flush();
    act(() => view.result.current.updateField(['info', 'name'], 'B pending'));
    mocks.update.mockReturnValueOnce(
      new Promise((done) => {
        resolveB = done;
      }),
    );
    let pendingB!: Promise<void>;
    act(() => {
      pendingB = view.result.current.handleSave();
    });
    await act(async () => {
      resolveA({ error: null });
      await pendingA;
    });
    expect(view.result.current.saving).toBe(true);
    expect(view.result.current.dirty).toBe(true);
    expect(mocks.saved).not.toHaveBeenCalled();
    await act(async () => {
      resolveB({ error: null });
      await pendingB;
    });
    expect(view.result.current.saving).toBe(false);
    expect(mocks.saved).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it('ignores a late failure and all actions after a different verified session takes over', async () => {
    const view = setup();
    await flush();
    let reject!: (error: Error) => void;
    mocks.update.mockReturnValueOnce(
      new Promise((_done, fail) => {
        reject = fail;
      }),
    );
    let pending!: Promise<void>;
    act(() => {
      pending = view.result.current.handleSave();
    });
    mocks.identity = { ownerId: 'owner-b', generation: 2 };
    mocks.listeners.forEach((listener) => listener());
    await act(async () => {
      reject(new Error('old failure'));
      await pending;
      await view.result.current.handleCheckData();
      await view.result.current.handleSubmitReview();
    });
    expect(mocks.error).not.toHaveBeenCalled();
    expect(mocks.saved).not.toHaveBeenCalled();
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.review).not.toHaveBeenCalled();
    view.unmount();
  });
});
