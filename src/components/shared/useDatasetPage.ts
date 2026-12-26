import { useEffect, useMemo, useState } from 'react';

export interface DatasetPage<T> {
  data?: T[];
  error?: unknown;
  total?: number;
  success?: boolean;
}

export function useDatasetPage<T>(
  fetchPage: () => Promise<DatasetPage<T>>,
  enabled = true,
  resetKey?: string,
) {
  const [revision, setRevision] = useState(0);
  const request = useMemo(
    () => ({ fetchPage, revision, resetKey }),
    [fetchPage, revision, resetKey],
  );
  const [settled, setSettled] = useState<{
    request: typeof request;
    response: DatasetPage<T> | null;
  } | null>(null);

  // Discard out-of-scope data before it can be painted or reused on a return visit.
  if (settled && (!enabled || settled.request.resetKey !== resetKey)) {
    setSettled(null);
  }

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const run = async () => {
      let response = null;
      try {
        const result = await request.fetchPage();
        if (
          Array.isArray(result?.data) &&
          (result.error === undefined || result.error === null) &&
          result.success !== false
        ) {
          response = result;
        }
      } catch {
        // A thrown request and an unsuccessful response both invalidate the previous page.
      }
      if (current) setSettled({ request, response });
    };
    void run();
    return () => {
      current = false;
    };
  }, [enabled, request]);

  const response = settled?.response;
  const rows = response?.data ?? [];
  return {
    rows,
    total: response?.total ?? rows.length,
    loading: enabled && settled?.request !== request,
    failed: settled?.request === request && response === null,
    reload: () => setRevision((value) => value + 1),
  };
}
