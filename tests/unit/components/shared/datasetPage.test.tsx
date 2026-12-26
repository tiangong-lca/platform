import { deferred } from './deferred';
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

it('keeps the previous page and total only within the same enabled scope', async () => {
  const next = deferred<{ data: string[]; total: number }>();
  const other = deferred<{ data: string[] }>();
  const first = vi.fn().mockResolvedValue({ data: ['A'], total: 81 });
  const fetchPage = vi
    .fn()
    .mockReturnValueOnce(next.promise)
    .mockReturnValueOnce(other.promise)
    .mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook(
    ({ fetch, scope, enabled }) => useDatasetPage(fetch, enabled, scope),
    {
      initialProps: { fetch: first, scope: 'open', enabled: true },
    },
  );
  await waitFor(() => expect(result.current.rows).toEqual(['A']));
  rerender({ fetch: fetchPage, scope: 'open', enabled: true });
  expect(result.current).toMatchObject({ rows: ['A'], total: 81, loading: true, failed: false });
  await act(async () => next.resolve({ data: ['B'], total: 79 }));
  expect(result.current.rows).toEqual(['B']);
  rerender({ fetch: fetchPage, scope: 'mine', enabled: true });
  expect(result.current).toMatchObject({ rows: [], total: 0, loading: true, failed: false });
  await act(async () => other.resolve({ data: ['C'] }));
  expect(result.current.rows).toEqual(['C']);
  rerender({ fetch: fetchPage, scope: 'mine', enabled: false });
  expect(result.current).toMatchObject({ rows: [], total: 0, loading: false, failed: false });
  rerender({ fetch: fetchPage, scope: 'mine', enabled: true });
  expect(result.current).toMatchObject({ rows: [], total: 0, loading: true, failed: false });
});

it.each([
  { success: false, data: ['stale'] },
  { error: 'failed', data: ['stale'] },
  { error: false, data: ['stale'] },
  { total: 55 },
  new Error('offline'),
])('drops retained rows on reload failure %o', async (failure) => {
  const pending = deferred<unknown>();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({ data: ['A'], total: 81 })
    .mockReturnValueOnce(pending.promise);
  const { result } = renderHook(() => useDatasetPage(fetch));
  await waitFor(() => expect(result.current.rows).toEqual(['A']));
  act(() => result.current.reload());
  expect(result.current).toMatchObject({ rows: ['A'], total: 81, loading: true, failed: false });
  await act(async () => {
    if (failure instanceof Error) pending.reject(failure);
    else pending.resolve(failure);
  });
  expect(result.current).toMatchObject({ rows: [], total: 0, loading: false, failed: true });
});
