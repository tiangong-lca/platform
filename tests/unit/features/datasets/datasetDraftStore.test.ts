import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({
  identity: { ownerId: 'owner-a' as string | null, generation: 1 },
  listeners: new Set<() => void>(),
}));
vi.mock('@/services/auth/taskCenters', () => ({
  getAdmittedSessionIdentity: () => auth.identity,
  subscribeTaskCenterIdentity: (listener: () => void) => {
    auth.listeners.add(listener);
    return () => auth.listeners.delete(listener);
  },
}));
import {
  DATASET_DRAFT_TTL_MS,
  DATASET_DRAFT_LIMIT,
  DATASET_DRAFT_MEMORY_BYTES,
  discardDatasetDraft,
  readDatasetDraft,
  writeDatasetDraft,
} from '@/features/datasets/shared/datasetDraftStore';
const identity = {
  ownerId: 'owner-a',
  generation: 1,
  table: 'processes',
  id: 'dataset',
  version: '01.00.000',
};
const invalidate = () => auth.listeners.forEach((listener) => listener());
beforeEach(() => {
  vi.useFakeTimers();
  auth.identity = { ownerId: 'owner-a', generation: 1 };
  invalidate();
});
afterEach(() => {
  invalidate();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('document-local dataset edit drafts', () => {
  it('retains an independent snapshot without using browser storage or network', () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const open = vi.fn();
    vi.stubGlobal('indexedDB', { open });
    const fetch = vi.spyOn(globalThis, 'fetch');
    const draft = { name: 'private authoring text' };
    expect(writeDatasetDraft(identity, 'revision', draft)).toBe(true);
    draft.name = 'changed after write';
    expect(readDatasetDraft(identity)).toEqual({
      sourceRevision: 'revision',
      formData: { name: 'private authoring text' },
    });
    const restored = readDatasetDraft(identity)!;
    restored.formData.name = 'changed after read';
    expect(readDatasetDraft(identity)?.formData.name).toBe('private authoring text');
    expect(storage).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    discardDatasetDraft(identity);
    expect(readDatasetDraft(identity)).toBeNull();
  });
  it('clears snapshots on document departure, including back-forward cache admission', () => {
    writeDatasetDraft(identity, 'revision', { name: 'private' });
    window.dispatchEvent(new Event('pagehide'));
    expect(readDatasetDraft(identity)).toBeNull();
  });
  it('expires automatically and renews the deadline only for a new snapshot', () => {
    writeDatasetDraft(identity, 'revision', { name: 'one' });
    vi.advanceTimersByTime(DATASET_DRAFT_TTL_MS - 1);
    expect(readDatasetDraft(identity)).not.toBeNull();
    writeDatasetDraft(identity, 'revision', { name: 'two' });
    vi.advanceTimersByTime(1);
    expect(readDatasetDraft(identity)?.formData.name).toBe('two');
    vi.advanceTimersByTime(DATASET_DRAFT_TTL_MS);
    expect(readDatasetDraft(identity)).toBeNull();
    writeDatasetDraft(identity, 'revision', {});
    vi.setSystemTime(Date.now() + DATASET_DRAFT_TTL_MS);
    expect(readDatasetDraft(identity)).toBeNull();
  });
  it('rejects anonymous, mismatched-owner and obsolete-generation writes and clears synchronously on identity invalidation', () => {
    expect(writeDatasetDraft(identity, 'revision', {})).toBe(true);
    expect(readDatasetDraft({ ...identity, version: '02.00.000' })).toBeNull();
    auth.identity = { ownerId: null, generation: 2 };
    invalidate();
    expect(readDatasetDraft(identity)).toBeNull();
    expect(writeDatasetDraft(identity, 'revision', {})).toBe(false);
    auth.identity = { ownerId: 'owner-b', generation: 3 };
    expect(writeDatasetDraft(identity, 'revision', {})).toBe(false);
    auth.identity = { ownerId: 'owner-a', generation: 4 };
    expect(readDatasetDraft(identity)).toBeNull();
    expect(writeDatasetDraft({ ...identity, ownerId: '' }, 'revision', {})).toBe(false);
    expect(writeDatasetDraft({ ...identity, generation: 4 }, 'revision', {})).toBe(true);
    auth.identity = { ownerId: null, generation: 5 };
    invalidate();
    auth.identity = { ownerId: 'owner-a', generation: 4 };
    expect(readDatasetDraft({ ...identity, generation: 4 })).toBeNull();
  });
  it('bounds count and memory and never offers an outdated snapshot after retention fails', () => {
    for (let index = 0; index < DATASET_DRAFT_LIMIT; index++)
      expect(writeDatasetDraft({ ...identity, id: String(index) }, 'revision', {})).toBe(true);
    expect(writeDatasetDraft(identity, 'revision', {})).toBe(false);
    invalidate();
    expect(writeDatasetDraft(identity, 'revision', {})).toBe(true);
    expect(
      writeDatasetDraft(identity, 'revision', { text: 'x'.repeat(DATASET_DRAFT_MEMORY_BYTES) }),
    ).toBe(false);
    expect(readDatasetDraft(identity)).toBeNull();
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(writeDatasetDraft(identity, 'revision', cyclic)).toBe(false);
    expect(
      writeDatasetDraft(identity, 'revision', undefined as unknown as Record<string, unknown>),
    ).toBe(false);
  });
});
