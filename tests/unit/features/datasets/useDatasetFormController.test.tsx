import { act, renderHook, waitFor } from '@testing-library/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  identity: { ownerId: 'editor', generation: 1 },
  load: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  version: vi.fn(),
  saved: vi.fn(),
  check: vi.fn(),
  review: vi.fn(),
  source: vi.fn(),
  latest: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}));
vi.mock('@/services/auth/taskCenters', () => ({
  getAdmittedSessionIdentity: () => mocks.identity,
  subscribeTaskCenterIdentity: vi.fn(),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: mocks.error, warning: mocks.warning },
}));
vi.mock('@/features/datasets/shared/datasetOptions', () => ({
  resolveDefaultSourceReference: mocks.source,
  refreshReferenceToLatest: mocks.latest,
}));
vi.mock('@/features/datasets/shared/datasetValidationRunner', () => ({
  runDatasetCheck: mocks.check,
  runDatasetSubmitForReview: mocks.review,
}));
import {
  useDatasetFormController,
  type UseDatasetFormControllerOptions,
} from '@/features/datasets/shared/useDatasetFormController';
import type { DatasetFormOpenState } from '@/features/datasets/shared/DatasetListWorkbench';
import { readDatasetDraft } from '@/features/datasets/shared/datasetDraftStore';

const ID = '11111111-1111-4111-8111-111111111111';
const VERSION = '01.00.000';
const empty = () => ({ info: { name: 'empty' } });
const detail = () => ({
  success: true,
  data: { json: { contactDataSet: { info: { name: 'saved' } } } },
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup(
  state: DatasetFormOpenState | null = { action: 'edit', id: ID, version: VERSION },
  overrides: Partial<UseDatasetFormControllerOptions> = {},
  onCommit?: (controller: ReturnType<typeof useDatasetFormController>) => void,
) {
  return renderHook(
    ({ state }) => {
      const controller = useDatasetFormController({
        state,
        defaultTab: 'info',
        table: 'contacts',
        datasetType: 'contact data set',
        importKey: 'contactDataSet',
        createEmpty: empty,
        parseFromRaw: (value) => value as Record<string, any>,
        buildOrderedJson: (_id, data) => ({ contactDataSet: data }),
        loadDetail: mocks.load,
        createRecord: mocks.create,
        updateRecord: mocks.update,
        createVersionRecord: mocks.version,
        normalizeSdkDetails: () => [],
        onSaved: mocks.saved,
        ...overrides,
      });
      useLayoutEffect(() => onCommit?.(controller));
      return controller;
    },
    {
      initialProps: { state },
      wrapper: ({ children }: { children: ReactNode }) => (
        <IntlProvider locale='en'>{children}</IntlProvider>
      ),
    },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.identity = { ownerId: 'editor', generation: mocks.identity.generation + 1 };
  mocks.load.mockResolvedValue(detail());
  mocks.create.mockResolvedValue({ error: null });
  mocks.update.mockResolvedValue({ error: null });
  mocks.version.mockResolvedValue({ error: null });
  mocks.check.mockResolvedValue({ valid: true, errorTabs: [] });
  mocks.review.mockResolvedValue(true);
});

describe('dataset form persistence safeguards', () => {
  it('starts every reopen, replacement and retry in loading state before passive effects', async () => {
    const state = { action: 'edit', id: ID, version: VERSION } as const;
    const frames: { loading: boolean; ready: boolean; loadError: boolean }[] = [];
    const { result, rerender } = setup(null, {}, ({ loading, ready, loadError }) => {
      frames.push({ loading, ready, loadError });
    });
    const pending = { loading: true, ready: false, loadError: false };
    expect(frames[0]).toEqual({ loading: false, ready: false, loadError: false });
    frames.length = 0;
    rerender({ state });
    expect(frames[0]).toEqual(pending);
    await waitFor(() => expect(result.current.ready).toBe(true));
    rerender({ state: null });
    expect(result.current.loading).toBe(false);
    frames.length = 0;
    rerender({ state });
    expect(frames[0]).toEqual(pending);
    await waitFor(() => expect(result.current.ready).toBe(true));
    frames.length = 0;
    mocks.load.mockRejectedValueOnce(new Error('offline'));
    rerender({ state: { ...state } });
    expect(frames[0]).toEqual(pending);
    await waitFor(() => expect(result.current.loadError).toBe(true));
    expect(result.current.loading).toBe(false);
    frames.length = 0;
    act(() => result.current.retryLoad());
    expect(frames[0]).toEqual(pending);
    await waitFor(() => expect(result.current.ready).toBe(true));
    mocks.load.mockReturnValueOnce(new Promise(() => {}));
    frames.length = 0;
    act(() => result.current.retryLoad());
    expect(frames[0]).toEqual(pending);
    rerender({ state: null });
    expect(result.current.loading).toBe(false);
    expect(result.current.ready).toBe(false);
  });

  it('keeps failed detail reads unavailable until an explicit successful retry', async () => {
    mocks.load.mockResolvedValueOnce({ success: false, data: null });
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe(true);
    await act(async () => {
      await result.current.handleSave();
      await result.current.handleCheckData();
      await result.current.handleSubmitReview();
    });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.review).not.toHaveBeenCalled();
    act(() => result.current.retryLoad());
    await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
    expect(result.current.loadError).toBe(false);
  });

  it('requires saving pending edits before review and retains them', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
    act(() => result.current.updateField(['info', 'name'], 'pending'));
    await act(async () => result.current.handleSubmitReview());
    expect(mocks.review).not.toHaveBeenCalled();
    expect(mocks.saved).not.toHaveBeenCalled();
    expect(result.current.dirty).toBe(true);
    expect(mocks.warning).toHaveBeenCalledWith('Save your changes before submitting for review.');
  });

  it('tracks whole-form replacements and functional updates as unsaved changes', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
    act(() => result.current.setFormData({ info: { name: 'AI replacement' } }));
    expect(result.current.dirty).toBe(true);
  });
});

describe('dataset controller recovery and operation ownership', () => {
  it.each([
    { label: 'missing identity', state: { action: 'edit' } as DatasetFormOpenState, parsed: false },
    {
      label: 'missing dataset root',
      response: { success: true, data: { json: {} } },
      parsed: false,
    },
    { label: 'missing result', response: undefined, parsed: false },
    { label: 'invalid parsed payload', response: detail(), parsed: true },
  ])('rejects $label instead of preparing a writable blank draft', async (testCase) => {
    mocks.load.mockResolvedValue(testCase.response);
    const { result } = setup(
      testCase.state,
      testCase.parsed ? { parseFromRaw: () => undefined } : {},
    );
    await waitFor(() => expect(result.current.loadError).toBe(true));
    act(() => result.current.setFormData({ info: { name: 'unsafe' } }));
    expect(result.current.formData.info.name).toBe('empty');
    await act(async () => result.current.handleSave());
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('rejects invalid imported content and permits retry after a rejected read', async () => {
    const imported = setup(
      { action: 'create', importData: [{ contactDataSet: {} }] },
      { parseFromRaw: () => undefined },
    );
    await waitFor(() => expect(imported.result.current.loadError).toBe(true));
    imported.unmount();
    mocks.load.mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();
    await waitFor(() => expect(result.current.loadError).toBe(true));
    act(() => result.current.retryLoad());
    await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
  });

  it('does not populate or expose failures from reads after their editor closes', async () => {
    let resolve!: (value: ReturnType<typeof detail>) => void;
    mocks.load.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const resolved = setup();
    resolved.unmount();
    await act(async () => resolve(detail()));
    let reject!: (reason: Error) => void;
    mocks.load.mockReturnValueOnce(
      new Promise((_done, fail) => {
        reject = fail;
      }),
    );
    const rejected = setup();
    rejected.unmount();
    await act(async () => reject(new Error('offline')));
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it('keeps a verified draft separate from loading and rechecks it before restoring or discarding', async () => {
    const state = { action: 'edit', id: ID, version: VERSION } as const;
    const { result, rerender } = setup(state);
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.updateField(['info', 'name'], 'draft'));
    const identity = { ...mocks.identity, table: 'contacts', id: ID, version: VERSION };
    await waitFor(() => expect(readDatasetDraft(identity)?.formData.info.name).toBe('draft'));
    rerender({ state: null });
    rerender({ state });
    await waitFor(() => expect(result.current.recovery.pending).toBe(true));
    expect(result.current.loading).toBe(false);
    expect(result.current.ready).toBe(false);
    mocks.load.mockResolvedValueOnce(undefined);
    await act(async () => result.current.recovery.onRestore());
    expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('Could not verify'));
    expect(result.current.recovery.pending).toBe(true);
    mocks.load.mockResolvedValueOnce({ data: { ...detail().data, id: ID, version: VERSION } });
    await act(async () => result.current.recovery.onRestore());
    expect(result.current.formData.info.name).toBe('draft');
    expect(result.current.ready).toBe(true);
    expect(result.current.retainDraft?.()).toBe(true);
    act(() => result.current.discardDraft());
    expect(result.current.dirty).toBe(false);
    rerender({ state: null });
    rerender({ state });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.formData.info.name).toBe('saved');
  });

  async function reopenDraft(changedBeforeOpening = false) {
    const state = { action: 'edit', id: ID, version: VERSION } as const;
    const view = setup(state);
    await waitFor(() => expect(view.result.current.ready).toBe(true));
    act(() => view.result.current.updateField(['info', 'name'], 'draft'));
    expect(view.result.current.retainDraft?.()).toBe(true);
    view.rerender({ state: null });
    if (changedBeforeOpening) {
      mocks.load.mockResolvedValueOnce({ data: { ...detail().data, modifiedAt: 'new revision' } });
    }
    view.rerender({ state });
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    return view;
  }

  it('rejects a draft that is already outdated on the first read', async () => {
    const { result } = await reopenDraft(true);
    expect(result.current.ready).toBe(true);
    expect(result.current.recovery.pending).toBe(false);
    expect(mocks.warning).toHaveBeenCalledOnce();
  });

  it.each(['changed', 'expired'])('does not restore a %s draft after opening', async (reason) => {
    const { result } = await reopenDraft();
    expect(result.current.recovery.pending).toBe(true);
    if (reason === 'expired') window.dispatchEvent(new Event('pagehide'));
    else
      mocks.load.mockResolvedValueOnce({ data: { ...detail().data, modifiedAt: 'new revision' } });
    await act(async () => result.current.recovery.onRestore());
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(mocks.warning).toHaveBeenCalledOnce();
    expect(result.current.formData.info.name).toBe('saved');
    expect(result.current.recovery.pending).toBe(false);
  });

  it('ignores verification that finishes after closing a draft', async () => {
    const { result, rerender } = await reopenDraft();
    const pending = deferred<ReturnType<typeof detail>>();
    mocks.load.mockReturnValueOnce(pending.promise);
    let restore!: Promise<void>;
    act(() => {
      restore = result.current.recovery.onRestore();
    });
    rerender({ state: null });
    await act(async () => {
      pending.resolve(detail());
      await restore;
    });
    expect(mocks.warning).not.toHaveBeenCalled();
    expect(result.current.formData.info.name).toBe('saved');
    expect(result.current.recovery.pending).toBe(false);
  });

  it('rejects unserializable drafts and ignores recovery controls from a prior opening', async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    act(() => result.current.setFormData(cyclic));
    const prior = result.current;
    expect(prior.retainDraft?.()).toBe(false);
    expect(mocks.error).toHaveBeenCalledOnce();
    await act(async () => prior.recovery.onRestore());
    expect(mocks.load).toHaveBeenCalledOnce();
    rerender({ state: null });
    act(() => prior.discardDraft());
    expect(prior.retainDraft?.()).toBe(false);
    expect(mocks.error).toHaveBeenCalledOnce();
  });

  it('rebinds the saved record when a follow-up keeps it open and routes current validation actions', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    mocks.check.mockImplementationOnce(async ({ onNavigateTab }) => {
      onNavigateTab('issues');
      return { errorTabs: ['issues'] };
    });
    await act(async () => result.current.handleCheckData());
    expect(result.current.activeTab).toBe('issues');
    mocks.review.mockImplementationOnce(async ({ onNavigateTab }) => {
      onNavigateTab('review');
      return false;
    });
    await act(async () => result.current.handleSubmitReview());
    expect(result.current.activeTab).toBe('review');
    await act(async () => result.current.handleSave(async () => false));
    expect(mocks.load).toHaveBeenCalledTimes(2);
    expect(result.current.ready).toBe(true);
    expect(mocks.saved).not.toHaveBeenCalled();
  });

  it.each(['save', 'follow-up'])(
    'ignores the %s response after the editor closes',
    async (stage) => {
      const { result, rerender } = setup();
      await waitFor(() => expect(result.current.ready).toBe(true));
      const pending = deferred<boolean>();
      const afterSave = vi.fn(() => pending.promise);
      if (stage === 'save') mocks.update.mockReturnValueOnce(pending.promise);
      let saving!: Promise<void>;
      await act(async () => {
        saving = result.current.handleSave(afterSave);
      });
      expect(afterSave).toHaveBeenCalledTimes(stage === 'follow-up' ? 1 : 0);
      rerender({ state: null });
      await act(async () => {
        pending.resolve(true);
        await saving;
      });
      expect(mocks.saved).not.toHaveBeenCalled();
      expect(mocks.error).not.toHaveBeenCalled();
    },
  );

  it('leaves closed editors idle and prevents concurrent commands from a stale click', async () => {
    const idle = setup(null);
    await act(async () => {
      await idle.result.current.handleSave();
      await idle.result.current.handleSubmitReview();
    });
    expect(mocks.load).not.toHaveBeenCalled();
    idle.unmount();
    const { result } = setup();
    await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
    let resolve!: (value: { error: null }) => void;
    mocks.update.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    let save!: Promise<void>;
    act(() => {
      save = result.current.handleSave();
    });
    await act(async () => {
      await result.current.handleSave();
      await result.current.handleCheckData();
      await result.current.handleSubmitReview();
      result.current.setFormData({ info: { name: 'during-save' } });
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.review).not.toHaveBeenCalled();
    expect(result.current.formData.info.name).toBe('saved');
    await act(async () => {
      resolve({ error: null });
      await save;
    });
    expect(mocks.saved).toHaveBeenCalledTimes(1);
  });

  it.each(['save', 'check', 'review'] as const)(
    'retains the form and resets busy state when %s rejects',
    async (operation) => {
      const { result } = setup();
      await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
      const action =
        operation === 'save'
          ? result.current.handleSave
          : operation === 'check'
            ? result.current.handleCheckData
            : result.current.handleSubmitReview;
      (operation === 'save'
        ? mocks.update
        : operation === 'check'
          ? mocks.check
          : mocks.review
      ).mockRejectedValueOnce(new Error('offline'));
      await act(async () => action());
      expect(mocks.saved).not.toHaveBeenCalled();
      expect(mocks.error).toHaveBeenCalledWith(
        'The action failed. Your changes have been retained.',
      );
      expect(
        result.current.saving || result.current.checking || result.current.submittingReview,
      ).toBe(false);
      expect(result.current.formData.info.name).toBe('saved');
    },
  );

  it('keeps rejected save and review outcomes open and prevents reviews for new datasets', async () => {
    const { result, unmount } = setup();
    await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
    mocks.update.mockResolvedValueOnce({ error: { message: 'Denied' } });
    await act(async () => result.current.handleSave());
    mocks.review.mockImplementationOnce(async ({ onReport }) => {
      onReport(null);
      return false;
    });
    await act(async () => result.current.handleSubmitReview());
    expect(mocks.saved).not.toHaveBeenCalled();
    unmount();
    const created = setup({ action: 'create' });
    await waitFor(() => expect(created.result.current.loading).toBe(false));
    await act(async () => created.result.current.handleSubmitReview());
    expect(mocks.review).toHaveBeenCalledTimes(1);
  });
});

it.each([undefined, 'invalid acknowledgement'])(
  'does not close or clear pending edits without a save acknowledgement (%s)',
  async (response) => {
    const { result } = setup();
    await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
    act(() => result.current.updateField(['info', 'name'], 'pending'));
    mocks.update.mockResolvedValueOnce(response);
    await act(async () => result.current.handleSave());
    expect(result.current.dirty).toBe(true);
    expect(mocks.saved).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalled();
  },
);

it.each([{ id: '22222222-2222-4222-8222-222222222222' }, { version: '02.00.000' }])(
  'refuses a loaded record whose actual identity differs from the request (%j)',
  async (identity) => {
    mocks.load.mockResolvedValueOnce({ ...detail(), data: { ...detail().data, ...identity } });
    const { result } = setup();
    await waitFor(() => expect(result.current.loadError).toBe(true));
    await act(async () => result.current.handleSave());
    expect(mocks.update).not.toHaveBeenCalled();
  },
);

it('accepts an exact acknowledged id and version', async () => {
  mocks.load.mockResolvedValueOnce({
    ...detail(),
    data: { ...detail().data, id: ID, version: VERSION },
  });
  const { result } = setup();
  await waitFor(() => expect(result.current.formData.info.name).toBe('saved'));
  expect(result.current.loadError).toBe(false);
});
