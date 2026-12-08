import { type RefObject, useCallback, useEffect, useId, useRef, useState } from 'react';

export type WorkspaceTocEntry = {
  id: string;
  label: string;
  hasError: boolean;
};

function normalizeLabel(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/^\s*\*\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findDirectChildByClass(el: HTMLElement, className: string): HTMLElement | null {
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i];
    if (child instanceof HTMLElement && child.classList.contains(className)) {
      return child;
    }
  }
  return null;
}

function findDirectSectionBody(el: HTMLElement): HTMLElement | null {
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i];
    if (
      child instanceof HTMLElement &&
      child.getAttribute('data-workspace-section-body') === 'true'
    ) {
      return child;
    }
  }
  return null;
}

function getDirectCardTitleElement(card: HTMLElement): HTMLElement | null {
  const head = findDirectChildByClass(card, 'ant-card-head');
  return head?.querySelector<HTMLElement>('.ant-card-head-title') ?? null;
}

function hasTitledCardAncestor(card: HTMLElement, boundary: HTMLElement): boolean {
  let node = card.parentElement;
  while (node && node !== boundary) {
    if (node.classList.contains('ant-card') && getDirectCardTitleElement(node) !== null) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function hasSectionError(el: HTMLElement): boolean {
  return Boolean(el.querySelector('.ant-form-item-has-error, [data-workspace-error="true"]'));
}

function isSectionVisible(el: HTMLElement): boolean {
  if (typeof window !== 'undefined' && window.getComputedStyle(el).display === 'none') {
    return false;
  }

  // Fallback for test environments (e.g. JSDOM) that do not evaluate CSS :has() rules.
  const body = findDirectSectionBody(el);
  if (body) {
    const children = Array.from(body.children).filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    );
    if (
      children.length > 0 &&
      children.every((child) => child.getAttribute('data-workspace-optional-hidden') === 'true') &&
      !hasSectionError(el)
    ) {
      return false;
    }
  }

  return true;
}

function collectEntries(
  containerEl: HTMLElement,
  prefix: string,
  elementMap: Map<string, HTMLElement>,
): WorkspaceTocEntry[] {
  elementMap.clear();
  const nextEntries: WorkspaceTocEntry[] = [];

  const formSections = Array.from(
    containerEl.querySelectorAll<HTMLElement>('[data-workspace-toc-section="true"]'),
  );

  if (formSections.length > 0) {
    let index = 0;
    for (const el of formSections) {
      if (!isSectionVisible(el)) {
        continue;
      }
      const labelEl = el.querySelector<HTMLElement>('[data-workspace-toc-label="true"]');
      const label = normalizeLabel(labelEl?.textContent);
      if (!label) {
        continue;
      }
      if (!el.id) {
        el.id = `ws-toc-${prefix}-${index}`;
      }
      elementMap.set(el.id, el);
      nextEntries.push({
        id: el.id,
        label,
        hasError: hasSectionError(el),
      });
      index += 1;
    }
    return nextEntries;
  }

  // Read-only *View fallback: discover top-level titled AntD Cards while skipping outer wrappers and nested cards.
  const cards = Array.from(containerEl.querySelectorAll<HTMLElement>('.ant-card'));
  let index = 0;
  for (const card of cards) {
    if (typeof window !== 'undefined' && window.getComputedStyle(card).display === 'none') {
      continue;
    }
    if (hasTitledCardAncestor(card, containerEl)) {
      continue;
    }
    const titleEl = getDirectCardTitleElement(card);
    const label = normalizeLabel(titleEl?.textContent);
    if (!label) {
      continue;
    }
    if (!card.id) {
      card.id = `ws-toc-${prefix}-${index}`;
    }
    elementMap.set(card.id, card);
    nextEntries.push({
      id: card.id,
      label,
      hasError: hasSectionError(card),
    });
    index += 1;
  }

  return nextEntries;
}

function areEntriesEqual(prev: WorkspaceTocEntry[], next: WorkspaceTocEntry[]): boolean {
  if (prev.length !== next.length) {
    return false;
  }
  for (let i = 0; i < prev.length; i += 1) {
    if (
      prev[i].id !== next[i].id ||
      prev[i].label !== next[i].label ||
      prev[i].hasError !== next[i].hasError
    ) {
      return false;
    }
  }
  return true;
}

function findScrollContainer(el: HTMLElement): HTMLElement | Window {
  // Called only by the committed DOM effect; server rendering never enters it.
  let node = el.parentElement;
  while (node) {
    const overflowY = window.getComputedStyle(node).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
      return node;
    }
    node = node.parentElement;
  }
  return window;
}

export function useInPageToc({
  containerRef,
  enabled,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  enabled: boolean;
}): {
  entries: WorkspaceTocEntry[];
  activeId: string | null;
  scrollToEntry: (id: string) => void;
} {
  const reactId = useId();
  const idPrefix = reactId.replace(/[^a-zA-Z0-9_-]/g, '') || 'toc';
  const [entries, setEntries] = useState<WorkspaceTocEntry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const entriesRef = useRef<WorkspaceTocEntry[]>([]);
  const elementMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const clickLockUntilRef = useRef<number>(0);
  const syncEntriesRef = useRef<(() => void) | null>(null);
  const mutationObserverRef = useRef<MutationObserver | null>(null);

  useEffect(() => {
    if (!enabled) {
      elementMapRef.current.clear();
      entriesRef.current = [];
      syncEntriesRef.current = null;
      setEntries((prev) => (prev.length === 0 ? prev : []));
      setActiveId((prev) => (prev === null ? prev : null));
      return;
    }

    const containerEl = containerRef.current;
    if (!containerEl) {
      return;
    }

    let disposed = false;
    let pendingSync = false;
    const scrollTarget = findScrollContainer(containerEl);

    const updateActiveFromScroll = () => {
      if (disposed || Date.now() < clickLockUntilRef.current) {
        return;
      }
      const currentEntries = entriesRef.current;
      if (currentEntries.length < 2) {
        return;
      }
      if (containerEl.getBoundingClientRect().height === 0 && containerEl.offsetParent === null) {
        return;
      }

      if (
        scrollTarget instanceof HTMLElement &&
        scrollTarget.scrollHeight > scrollTarget.clientHeight + 4 &&
        scrollTarget.scrollTop + scrollTarget.clientHeight >= scrollTarget.scrollHeight - 4
      ) {
        const lastId = currentEntries[currentEntries.length - 1].id;
        setActiveId((prev) => (prev === lastId ? prev : lastId));
        return;
      }

      const containerTop =
        scrollTarget instanceof HTMLElement ? scrollTarget.getBoundingClientRect().top : 0;

      let candidateId = currentEntries[0].id;
      for (const entry of currentEntries) {
        // collectEntries synchronously publishes entries and their element map together.
        const target = elementMapRef.current.get(entry.id)!;
        const offsetTop = target.getBoundingClientRect().top - containerTop;
        if (offsetTop <= 48) {
          candidateId = entry.id;
        } else {
          break;
        }
      }

      setActiveId((prev) => (prev === candidateId ? prev : candidateId));
    };

    const syncEntries = () => {
      if (disposed) {
        return;
      }
      const nextEntries = collectEntries(containerEl, idPrefix, elementMapRef.current);
      if (!areEntriesEqual(entriesRef.current, nextEntries)) {
        entriesRef.current = nextEntries;
        setEntries(nextEntries);
      }

      if (nextEntries.length < 2) {
        setActiveId((prev) => (prev === null ? prev : null));
      } else {
        setActiveId((prev) =>
          prev && nextEntries.some((entry) => entry.id === prev) ? prev : nextEntries[0].id,
        );
      }

      updateActiveFromScroll();
    };

    syncEntriesRef.current = syncEntries;

    const scheduleSync = () => {
      if (disposed || pendingSync) {
        return;
      }
      pendingSync = true;
      Promise.resolve().then(() => {
        pendingSync = false;
        syncEntries();
      });
    };

    syncEntries();

    const mutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            scheduleSync();
          })
        : null;

    mutationObserverRef.current = mutationObserver;
    mutationObserver?.observe(containerEl, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'data-workspace-optional-hidden', 'data-workspace-error'],
    });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncEntries();
          })
        : null;
    resizeObserver?.observe(containerEl);

    const handleScroll = () => {
      updateActiveFromScroll();
    };

    scrollTarget.addEventListener('scroll', handleScroll, { passive: true });
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleScroll, { passive: true });
    }

    return () => {
      disposed = true;
      syncEntriesRef.current = null;
      mutationObserverRef.current = null;
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      scrollTarget.removeEventListener('scroll', handleScroll);
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleScroll);
      }
    };
  }, [containerRef, enabled, idPrefix]);

  // Sync synchronously inside React's commit/act window when children re-render, and discard
  // duplicate records queued on MutationObserver from the same DOM commit.
  useEffect(() => {
    if (!enabled) {
      return;
    }
    syncEntriesRef.current?.();
    mutationObserverRef.current?.takeRecords?.();
  });

  const scrollToEntry = useCallback((id: string) => {
    const target =
      elementMapRef.current.get(id) ??
      (typeof document !== 'undefined' ? document.getElementById(id) : null);
    setActiveId(id);
    clickLockUntilRef.current = Date.now() + 350;
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  return {
    entries,
    activeId,
    scrollToEntry,
  };
}
