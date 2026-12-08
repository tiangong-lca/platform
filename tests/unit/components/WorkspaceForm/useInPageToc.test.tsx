import { useInPageToc } from '@/components/WorkspaceForm/useInPageToc';
import { act, renderHook } from '@testing-library/react';
import * as React from 'react';

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useId: jest.fn(jest.requireActual('react').useId),
}));

const rect = (top = 0, height = 100): DOMRect => ({
  top,
  height,
  bottom: top + height,
  left: 0,
  right: 100,
  width: 100,
  x: 0,
  y: top,
  toJSON: () => ({}),
});
const section = (id: string, label: string, body = '') =>
  `<section id="${id}" data-workspace-toc-section="true"><h4 data-workspace-toc-label="true">${label}</h4><div data-workspace-section-body="true">${body}</div></section>`;
let host: HTMLDivElement;
let container: HTMLDivElement;

beforeEach(() => {
  jest.mocked(React.useId).mockImplementation(jest.requireActual('react').useId);
  host = document.createElement('div');
  container = document.createElement('div');
  host.append(container);
  document.body.append(host);
  jest.spyOn(container, 'getBoundingClientRect').mockReturnValue(rect());
});

afterEach(() => {
  host.remove();
  jest.restoreAllMocks();
});

function mount(enabled = true) {
  const containerRef = { current: container as HTMLDivElement | null };
  return {
    containerRef,
    ...renderHook(({ enabled }) => useInPageToc({ containerRef, enabled }), {
      initialProps: { enabled },
    }),
  };
}

const settle = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe('useInPageToc', () => {
  it('handles disabled and absent containers and clears entries when disabled', () => {
    container.innerHTML = section('a', 'A') + section('b', 'B');
    const { result, rerender, containerRef } = mount(false);
    expect(result.current.entries).toEqual([]);
    containerRef.current = null;
    rerender({ enabled: true });
    expect(result.current.entries).toEqual([]);
    rerender({ enabled: false });
    containerRef.current = container;
    rerender({ enabled: true });
    expect(result.current.activeId).toBe('b');
    rerender({ enabled: false });
    expect(result.current.entries).toEqual([]);
    expect(result.current.activeId).toBeNull();
  });

  it('collects visible labeled sections and follows label, error, identity and membership mutations', async () => {
    container.innerHTML =
      section('', ' *  First   section ', '<svg></svg><div>Visible</div>') +
      section('b', 'B') +
      section('hidden', 'Hidden') +
      section('optional', 'Optional', '<div data-workspace-optional-hidden="true"></div>') +
      section('blank', '   ') +
      '<section data-workspace-toc-section="true"><svg></svg></section>';
    container.querySelector<HTMLElement>('#hidden')!.style.display = 'none';
    const { result, rerender } = mount();
    expect(result.current.entries.map((entry) => entry.label)).toEqual(['First section', 'B']);
    expect(result.current.entries[0].id).toMatch(/^ws-toc-/);
    rerender({ enabled: true });
    expect(result.current.entries).toHaveLength(2);

    const first = container.querySelector('section')!;
    first.querySelector('h4')!.textContent = 'Renamed';
    await settle();
    expect(result.current.entries[0].label).toBe('Renamed');
    first.querySelector('div')!.setAttribute('data-workspace-error', 'true');
    await settle();
    expect(result.current.entries[0].hasError).toBe(true);
    first.id = 'changed';
    rerender({ enabled: true });
    expect(result.current.entries[0].id).toBe('changed');
    container.querySelector('#b')!.remove();
    await settle();
    expect(result.current.activeId).toBeNull();
    expect(result.current.entries).toHaveLength(1);
    first.remove();
    await settle();
    expect(result.current.entries).toEqual([]);
  });

  it('discovers titled cards through untitled wrappers while skipping hidden and nested titled cards', () => {
    container.innerHTML = `<div class="ant-card"><svg></svg><div class="ant-card-body"><div class="ant-card" id="preset"><svg></svg><div class="ant-card-head"><span class="ant-card-head-title"> * Card one </span></div><div><div class="ant-card"><div class="ant-card-head"><span class="ant-card-head-title">Nested</span></div></div></div></div></div></div><div class="ant-card"><div class="ant-card-head"><span class="ant-card-head-title">Card two</span></div></div><div class="ant-card" style="display:none"><div class="ant-card-head"><span class="ant-card-head-title">Hidden</span></div></div>`;
    const { result } = mount();
    expect(result.current.entries.map(({ label }) => label)).toEqual(['Card one', 'Card two']);
    expect(result.current.entries[0].id).toBe('preset');
    expect(result.current.entries[1].id).toMatch(/^ws-toc-/);
  });

  it.each(['auto', 'scroll', 'overlay'])(
    'tracks scrolling within an overflow:%s ancestor and locks a clicked entry briefly',
    (overflowY) => {
      host.style.overflowY = overflowY;
      container.innerHTML = section('a', 'A') + section('b', 'B');
      jest.spyOn(host, 'getBoundingClientRect').mockReturnValue(rect(10));
      const first = container.querySelector<HTMLElement>('#a')!;
      const second = container.querySelector<HTMLElement>('#b')!;
      jest.spyOn(first, 'getBoundingClientRect').mockReturnValue(rect(10));
      const secondRect = jest.spyOn(second, 'getBoundingClientRect').mockReturnValue(rect(200));
      let now = 1000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      const { result } = mount();
      expect(result.current.activeId).toBe('a');
      secondRect.mockReturnValue(rect(20));
      act(() => host.dispatchEvent(new Event('scroll')));
      expect(result.current.activeId).toBe('b');
      act(() => host.dispatchEvent(new Event('scroll')));
      expect(result.current.activeId).toBe('b');
      const scroll = jest.fn();
      second.scrollIntoView = scroll;
      act(() => result.current.scrollToEntry('b'));
      expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
      secondRect.mockReturnValue(rect(200));
      act(() => host.dispatchEvent(new Event('scroll')));
      expect(result.current.activeId).toBe('b');
      now += 351;
      act(() => window.dispatchEvent(new Event('resize')));
      expect(result.current.activeId).toBe('a');
      Object.defineProperties(host, {
        scrollHeight: { configurable: true, value: 1000 },
        clientHeight: { configurable: true, value: 100 },
        scrollTop: { configurable: true, value: 900 },
      });
      act(() => host.dispatchEvent(new Event('scroll')));
      expect(result.current.activeId).toBe('b');
      act(() => host.dispatchEvent(new Event('scroll')));
      expect(result.current.activeId).toBe('b');
    },
  );

  it('tracks window scrolling and ignores a hidden container', () => {
    container.innerHTML = section('a', 'A') + section('b', 'B');
    const secondRect = jest
      .spyOn(container.querySelector('#b')!, 'getBoundingClientRect')
      .mockReturnValue(rect(200));
    const containerRect = jest.mocked(container.getBoundingClientRect);
    const { result } = mount();
    expect(result.current.activeId).toBe('a');
    containerRect.mockReturnValue(rect(0, 0));
    secondRect.mockReturnValue(rect(0));
    act(() => window.dispatchEvent(new Event('scroll')));
    expect(result.current.activeId).toBe('a');
    containerRect.mockReturnValue(rect());
    act(() => window.dispatchEvent(new Event('scroll')));
    expect(result.current.activeId).toBe('b');
  });

  it('falls back to document targets and tolerates missing targets or scrollIntoView', () => {
    container.innerHTML = section('a', 'A') + section('b', 'B');
    const outside = document.createElement('div');
    outside.id = 'external';
    outside.scrollIntoView = jest.fn();
    host.append(outside);
    const { result } = mount();
    const initialEntries = result.current.entries;
    act(() => result.current.scrollToEntry('external'));
    expect(outside.scrollIntoView).toHaveBeenCalledTimes(1);
    act(() => result.current.scrollToEntry('missing'));
    expect(result.current.entries).toBe(initialEntries);
    container.id = 'no-scroll-method';
    act(() => result.current.scrollToEntry(container.id));
    expect(result.current.entries).toBe(initialEntries);
  });

  it('coalesces observer notifications, handles resize and ignores callbacks after disposal', async () => {
    let mutate!: MutationCallback;
    let resize!: ResizeObserverCallback;
    const disconnectMutation = jest.fn();
    const disconnectResize = jest.fn();
    jest.spyOn(globalThis, 'MutationObserver').mockImplementation((callback) => {
      mutate = callback;
      return { observe: jest.fn(), disconnect: disconnectMutation, takeRecords: jest.fn(() => []) };
    });
    jest.spyOn(globalThis, 'ResizeObserver').mockImplementation((callback) => {
      resize = callback;
      return { observe: jest.fn(), unobserve: jest.fn(), disconnect: disconnectResize };
    });
    container.innerHTML = section('a', 'A') + section('b', 'B');
    const { result, unmount } = mount();
    container.querySelector('h4')!.textContent = 'Changed';
    await act(async () => {
      mutate([], {} as MutationObserver);
      mutate([], {} as MutationObserver);
    });
    expect(result.current.entries[0].label).toBe('Changed');
    container.querySelector('h4')!.textContent = 'Resized';
    act(() => resize([], {} as ResizeObserver));
    expect(result.current.entries[0].label).toBe('Resized');
    await act(async () => {
      mutate([], {} as MutationObserver);
      unmount();
      await Promise.resolve();
      mutate([], {} as MutationObserver);
      resize([], {} as ResizeObserver);
    });
    expect(disconnectMutation).toHaveBeenCalledTimes(1);
    expect(disconnectResize).toHaveBeenCalledTimes(1);
  });

  it('works without browser observer APIs', () => {
    jest.mocked(React.useId).mockReturnValue(':::');
    const mutationDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'MutationObserver')!;
    const resizeDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver')!;
    Object.defineProperty(globalThis, 'MutationObserver', { configurable: true, value: undefined });
    Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: undefined });
    try {
      container.innerHTML = section('a', 'A');
      const { result, unmount } = mount();
      expect(result.current.entries.map(({ label }) => label)).toEqual(['A']);
      expect(result.current.activeId).toBeNull();
      unmount();
    } finally {
      Object.defineProperty(globalThis, 'MutationObserver', mutationDescriptor);
      Object.defineProperty(globalThis, 'ResizeObserver', resizeDescriptor);
    }
  });
});
