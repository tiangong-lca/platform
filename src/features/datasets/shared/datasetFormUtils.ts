import { toast } from 'sonner';

import { getReferenceLookupUuid, type DatasetSearchMode } from '@/pages/Utils/referenceLookup';
import type { RuntimeIntlShapeLike } from '@/services/general/runtimeLocale';

export function formatCellText(value: string | undefined | null): string {
  return value || '-';
}

export function formatDateCell(value: Date | string | undefined | null): string {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toISOString().slice(0, 10);
}

export function setIn<T extends Record<string, unknown>>(
  source: T,
  path: readonly string[],
  value: unknown,
): T {
  if (path.length === 0) return source;
  const [head, ...rest] = path;
  const current = source[head];
  if (rest.length === 0) {
    return { ...source, [head]: value };
  }
  const nextChild =
    current && typeof current === 'object' && !Array.isArray(current)
      ? (current as Record<string, unknown>)
      : {};
  return {
    ...source,
    [head]: setIn(nextChild, rest, value),
  };
}

export function handleDatasetSaveFeedback(
  result: { error?: { message?: string; code?: string } | null } | null | undefined,
  intl: RuntimeIntlShapeLike,
  mode: 'create' | 'edit',
): boolean {
  if (result?.error) {
    if (result.error.code === '23505') {
      toast.error(
        intl.formatMessage({
          id: 'pages.button.create.error.duplicateId',
          defaultMessage: 'Data with the same ID and version already exists.',
        }),
      );
      return false;
    }
    toast.error(
      result.error.message ||
        intl.formatMessage({
          id: 'pages.action.error',
          defaultMessage: 'Action failed',
        }),
    );
    return false;
  }

  toast.success(
    mode === 'create'
      ? intl.formatMessage({
          id: 'pages.button.create.success',
          defaultMessage: 'Created successfully!',
        })
      : intl.formatMessage({
          id: 'pages.button.save.success',
          defaultMessage: 'Saved successfully!',
        }),
  );
  return true;
}

export interface DatasetSearchDispatchers<TAll, TPgroonga = TAll, THybrid = TAll, TUuid = TAll> {
  all: () => Promise<TAll>;
  pgroonga: (keyword: string) => Promise<TPgroonga>;
  hybrid: (keyword: string) => Promise<THybrid>;
  uuidMention: (uuid: string) => Promise<TUuid>;
}

export function dispatchDatasetSearch<TAll, TPgroonga, THybrid, TUuid>(
  mode: DatasetSearchMode,
  keyword: string,
  dispatchers: DatasetSearchDispatchers<TAll, TPgroonga, THybrid, TUuid>,
): Promise<TAll | TPgroonga | THybrid | TUuid> {
  if (!keyword) {
    return dispatchers.all();
  }
  if (mode === 'smart') {
    return dispatchers.hybrid(keyword);
  }
  if (mode === 'reference') {
    return dispatchers.uuidMention(getReferenceLookupUuid(keyword) ?? keyword);
  }
  return dispatchers.pgroonga(keyword);
}
