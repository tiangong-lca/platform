import { createContext, useMemo } from 'react';
import type { DataTableSortState } from '@/components/shared/DataTable';
import type { TaxonomySelection } from '@/components/shared/TaxonomyCascader';
import type { SubmittedDatasetSearch } from '@/pages/Utils/useSubmittedDatasetSearch';

interface CatalogSnapshot {
  tid: string;
  page: number;
  pageSize: number;
  sort: DataTableSortState;
  search: SubmittedDatasetSearch;
  workflowStatus: string;
  classification: TaxonomySelection;
  extraFilterKey: string;
  scrollTop: number;
  scrollLeft: number;
}

// Keep one list in memory only while moving between it and its detail routes.
// Switching account, scope or object discards even the search text.
export function useCatalogReturn(scope: string | null, object: string | null, user?: string) {
  return useMemo(() => {
    let snapshot: CatalogSnapshot | undefined;
    return {
      read: () => snapshot,
      remember: (next: CatalogSnapshot) => {
        snapshot = next;
      },
    };
  }, [scope, object, user]);
}

export const CatalogReturnContext = createContext<ReturnType<typeof useCatalogReturn> | null>(null);
