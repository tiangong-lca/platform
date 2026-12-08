import type { WorkspaceTab } from '@/services/workspace/types';

export const version = '01.00.000';
export function makeTab(patch: Partial<WorkspaceTab> = {}): WorkspaceTab {
  return {
    key: `${patch.type ?? 'process'}:${patch.id ?? 'process-1'}:${patch.version ?? version}`,
    type: 'process',
    id: 'process-1',
    version,
    lang: 'en',
    mode: 'edit',
    title: 'Example process',
    dirty: false,
    saving: false,
    activeSection: '',
    sections: [],
    issues: [],
    dependencies: [],
    ...patch,
  };
}

export const umiMock = {
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: (
      { defaultMessage, id }: { defaultMessage?: string; id: string },
      values: Record<string, unknown> = {},
    ) => (defaultMessage ?? id).replace(/\{(\w+)\}/g, (_, key: string) => String(values[key])),
  }),
};

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}
