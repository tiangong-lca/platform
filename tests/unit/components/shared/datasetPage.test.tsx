import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDatasetPage } from '@/components/shared/useDatasetPage';

it('drops previous results on error, retries the accepted query and distinguishes an empty success', async () => {
  const fetchRows = vi
    .fn()
    .mockResolvedValueOnce({ data: ['cement'] })
    .mockResolvedValueOnce({ success: false })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: [], total: 0 });
  const { result } = renderHook(() => useDatasetPage(fetchRows));
  await waitFor(() => expect(result.current.rows).toEqual(['cement']));
  expect(result.current.total).toBe(1);
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(result.current.rows).toHaveLength(0);
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.failed).toBe(true));
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.failed).toBe(false);
  expect(result.current.rows).toHaveLength(0);
});

function deferred<T>() {
  let resolve!: (data: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

it('ignores late success and failure without terminating a newer pending request', async () => {
  const pending = deferred<{ data: string[] }>();
  const rejected = deferred<{ data: string[] }>();
  const latest = deferred<{ data: string[] }>();
  const fetchRows = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockReturnValueOnce(rejected.promise)
    .mockReturnValueOnce(latest.promise);
  const { result, rerender } = renderHook(({ open }) => useDatasetPage(fetchRows, open), {
    initialProps: { open: false },
  });
  expect(fetchRows).not.toHaveBeenCalled();
  rerender({ open: true });
  act(() => result.current.reload());
  act(() => result.current.reload());
  await act(async () => {
    pending.resolve({ data: ['old'] });
    rejected.reject(new Error('late'));
  });
  expect(result.current.loading).toBe(true);
  expect(result.current.failed).toBe(false);
  await act(async () => latest.resolve({ data: ['new'] }));
  expect(result.current.rows).toEqual(['new']);
});

it.each([
  undefined,
  null,
  {},
  { data: null, error: { code: 'session_expired' } },
  { data: ['stale'], total: 42, error: { code: 'offline' } },
  { data: {}, success: true },
])('does not present an incomplete page as an empty success (%o)', async (response) => {
  const query = vi
    .fn()
    .mockResolvedValueOnce(response)
    .mockResolvedValueOnce({ data: [], error: null });
  const { result } = renderHook(() => useDatasetPage(query));
  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(result.current.rows).toHaveLength(0);
  expect(result.current.total).toBe(0);
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.failed).toBe(false);
});
