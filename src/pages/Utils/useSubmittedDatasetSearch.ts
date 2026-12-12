import { useCallback, useMemo, useRef, useState } from 'react';
import { getReferenceLookupUuid, type DatasetSearchMode } from './referenceLookup';

export type SubmittedDatasetSearch = Readonly<{
  keyword: string;
  mode: DatasetSearchMode;
  revision: number;
}>;

type SearchState = { draftMode: DatasetSearchMode; submitted: SubmittedDatasetSearch };

/** Draft controls never change table requests. Independent scopes retain their applied searches. */
export function useSubmittedDatasetSearch(initialMode: DatasetSearchMode = 'normal', scope = '') {
  const [states, setStates] = useState<Record<string, SearchState>>({});
  const emptyState = useMemo<SearchState>(
    () => ({ draftMode: initialMode, submitted: { keyword: '', mode: initialMode, revision: 0 } }),
    [initialMode],
  );
  const current = states[scope] ?? emptyState;
  const submittedRef = useRef(current.submitted);
  submittedRef.current = current.submitted;
  const { draftMode, submitted } = current;

  const setDraftMode = useCallback(
    (mode: DatasetSearchMode) => {
      setStates((previous) => ({
        ...previous,
        [scope]: {
          draftMode: mode,
          submitted: previous[scope]?.submitted ?? emptyState.submitted,
        },
      }));
    },
    [emptyState, scope],
  );

  const submitSearch = useCallback(
    (keyword: string) => {
      if (draftMode === 'reference' && !getReferenceLookupUuid(keyword)) return false;
      const next = { keyword, mode: draftMode, revision: submittedRef.current.revision + 1 };
      submittedRef.current = next;
      setStates((previous) => ({ ...previous, [scope]: { draftMode, submitted: next } }));
      return true;
    },
    [draftMode, scope],
  );

  return { draftMode, setDraftMode, submitted, submittedRef, submitSearch };
}
