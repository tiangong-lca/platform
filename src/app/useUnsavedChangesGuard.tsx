import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { useBlocker, type Blocker } from 'react-router';

const GuardContext = createContext<{ editors: Set<string>; blocker: Blocker } | null>(null);

// A data router supports one blocker. Nested sheets and full-page editors share it.
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [editors] = useState(() => new Set<string>());
  const blocker = useBlocker(useCallback(() => editors.size > 0, [editors]));
  return <GuardContext.Provider value={{ editors, blocker }}>{children}</GuardContext.Provider>;
}

export function useUnsavedChangesGuard(enabled: boolean) {
  const guard = useContext(GuardContext);
  const id = useId();
  const editors = guard?.editors;
  const release = useCallback(() => {
    editors?.delete(id);
  }, [editors, id]);

  useLayoutEffect(() => {
    if (enabled) editors?.add(id);
    return release;
  }, [editors, enabled, id, release]);

  const blocker = guard?.blocker;
  return {
    blocked: enabled && blocker?.state === 'blocked',
    stay: () => blocker?.reset?.(),
    leave: () => blocker?.proceed?.(),
    release,
  };
}
