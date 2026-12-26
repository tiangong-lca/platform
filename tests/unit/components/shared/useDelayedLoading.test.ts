import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  DEFAULT_SKELETON_DELAY_MS,
  useDelayedLoading,
  useLoadingSurface,
} from '@/components/shared/useDelayedLoading';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it('waits for a full uninterrupted delay and resets immediately when stopped', () => {
  expect(DEFAULT_SKELETON_DELAY_MS).toBe(300);
  const { result, rerender, unmount } = renderHook((loading) => useDelayedLoading(loading), {
    initialProps: false,
  });
  expect(result.current).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  rerender(true);
  act(() => vi.advanceTimersByTime(299));
  expect(result.current).toBe(false);
  rerender(false);
  expect(vi.getTimerCount()).toBe(0);
  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe(false);
  rerender(true);
  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe(true);
  rerender(false);
  expect(result.current).toBe(false);
  rerender(true);
  expect(result.current).toBe(false);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('replaces an in-flight delay and skips timers for nonpositive values', () => {
  const { result, rerender } = renderHook((delay) => useDelayedLoading(true, delay), {
    initialProps: 100,
  });
  act(() => vi.advanceTimersByTime(90));
  rerender(200);
  act(() => vi.advanceTimersByTime(199));
  expect(result.current).toBe(false);
  act(() => vi.advanceTimersByTime(1));
  expect(result.current).toBe(true);
  rerender(500);
  expect(result.current).toBe(false);
  for (const value of [0, -1]) {
    rerender(value);
    expect(result.current).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  }
});

it('only reveals after a visible skeleton, for one swap', () => {
  const { result, rerender } = renderHook((loading) => useLoadingSurface(loading), {
    initialProps: true,
  });
  rerender(false);
  expect(result.current.reveal).toBe(false);
  rerender(true);
  act(() => vi.advanceTimersByTime(300));
  rerender(false);
  expect(result.current.reveal).toBe(true);
  act(() => vi.advanceTimersByTime(160));
  expect(result.current.reveal).toBe(false);
});
