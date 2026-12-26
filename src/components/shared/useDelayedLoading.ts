import { useEffect, useState } from 'react';

export const DEFAULT_SKELETON_DELAY_MS = 300;

export function useDelayedLoading(loading: boolean, delayMs = DEFAULT_SKELETON_DELAY_MS): boolean {
  const [elapsed, setElapsed] = useState<number | null>(null);
  useEffect(() => {
    setElapsed(null);
    if (!loading || delayMs <= 0) return;
    const timer = window.setTimeout(() => setElapsed(delayMs), delayMs);
    return () => window.clearTimeout(timer);
  }, [loading, delayMs]);
  return loading && (delayMs <= 0 || elapsed === delayMs);
}

// Only reveal replacements of a visible skeleton. Clear the class once the
// animation ends so later edits, tab switches and fast requests don't replay it.
export function useLoadingSurface(loading: boolean, delayMs?: number) {
  const showSkeleton = useDelayedLoading(loading, delayMs);
  const [wasShown, setWasShown] = useState(false);
  useEffect(() => {
    if (loading) {
      setWasShown(showSkeleton);
    } else if (wasShown) {
      const timer = window.setTimeout(() => setWasShown(false), 160);
      return () => window.clearTimeout(timer);
    }
  }, [loading, showSkeleton, wasShown]);
  return { showSkeleton, reveal: !loading && wasShown };
}
