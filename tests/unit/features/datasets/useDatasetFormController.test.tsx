import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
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

const ID = '11111111-1111-4111-8111-111111111111';
const VERSION = '01.00.000';
const empty = () => ({ info: { name: 'empty' } });
const detail = () => ({
  success: true,
  data: { json: { contactDataSet: { info: { name: 'saved' } } } },
});
function setup(
  state: DatasetFormOpenState | null = { action: 'edit', id: ID, version: VERSION },
  overrides: Partial<UseDatasetFormControllerOptions> = {},
) {
  return renderHook(
    ({ state }) =>
      useDatasetFormController({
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
      }),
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
  mocks.load.mockResolvedValue(detail());
  mocks.create.mockResolvedValue({ error: null });
  mocks.update.mockResolvedValue({ error: null });
  mocks.version.mockResolvedValue({ error: null });
  mocks.check.mockResolvedValue({ valid: true, errorTabs: [] });
  mocks.review.mockResolvedValue(true);
});

describe('dataset form persistence safeguards', () => {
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
