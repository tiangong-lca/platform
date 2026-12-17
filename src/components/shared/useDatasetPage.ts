import { useEffect, useState } from 'react';

export interface DatasetPage<T> {
  data?: T[];
  error?: unknown;
  total?: number;
  success?: boolean;
}

// Keep results, loading and errors tied to the same request, including locale changes.
export function useDatasetPage<T>(fetchPage: () => Promise<DatasetPage<T>>, enabled = true) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<DatasetPage<T> | null>(null);
  useEffect(() => {
    setResponse(null);
    if (!enabled) return;
    let current = true;
    const run = async () => {
      try {
        const result = await fetchPage();
        if (!current) return;
        // Several search RPCs return a raw error or no result when the session expires.
        setResponse(Array.isArray(result?.data) && !result.error ? result : { success: false });
      } catch {
        if (current) setResponse({ success: false });
      }
    };
    void run();
    return () => {
      current = false;
    };
  }, [enabled, fetchPage, revision]);

  const failed = response?.success === false;
  const rows = failed ? [] : (response?.data ?? []);
  return {
    rows,
    total: failed ? 0 : (response?.total ?? rows.length),
    loading: enabled && response === null,
    failed,
    reload: () => setRevision((value) => value + 1),
  };
}
