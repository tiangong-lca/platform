import { useCallback, useRef, useState } from 'react';

export interface FlowSnapshot<TNodes, TEdges> {
  nodes: TNodes;
  edges: TEdges;
}

export interface FlowHistoryController<TNodes, TEdges> {
  canUndo: boolean;
  canRedo: boolean;
  pastLength: number;
  futureLength: number;
  push: (snapshot: FlowSnapshot<TNodes, TEdges>) => void;
  undo: (current: FlowSnapshot<TNodes, TEdges>) => FlowSnapshot<TNodes, TEdges> | null;
  redo: (current: FlowSnapshot<TNodes, TEdges>) => FlowSnapshot<TNodes, TEdges> | null;
  clear: () => void;
}

const DEFAULT_MAX_HISTORY = 50;

export function useFlowHistory<TNodes, TEdges>(
  maxSize = DEFAULT_MAX_HISTORY,
): FlowHistoryController<TNodes, TEdges> {
  const [state, setState] = useState<{
    past: FlowSnapshot<TNodes, TEdges>[];
    future: FlowSnapshot<TNodes, TEdges>[];
  }>({ past: [], future: [] });

  const stateRef = useRef(state);
  stateRef.current = state;

  const commit = useCallback(
    (next: { past: FlowSnapshot<TNodes, TEdges>[]; future: FlowSnapshot<TNodes, TEdges>[] }) => {
      stateRef.current = next;
      setState(next);
    },
    [],
  );

  const push = useCallback(
    (snapshot: FlowSnapshot<TNodes, TEdges>) => {
      const prev = stateRef.current;
      commit({
        past: [...prev.past.slice(-(maxSize - 1)), snapshot],
        future: [],
      });
    },
    [commit, maxSize],
  );

  const undo = useCallback(
    (current: FlowSnapshot<TNodes, TEdges>): FlowSnapshot<TNodes, TEdges> | null => {
      const prev = stateRef.current;
      if (prev.past.length === 0) return null;
      const restored = prev.past[prev.past.length - 1];
      commit({
        past: prev.past.slice(0, -1),
        future: [current, ...prev.future.slice(0, maxSize - 1)],
      });
      return restored;
    },
    [commit, maxSize],
  );

  const redo = useCallback(
    (current: FlowSnapshot<TNodes, TEdges>): FlowSnapshot<TNodes, TEdges> | null => {
      const prev = stateRef.current;
      if (prev.future.length === 0) return null;
      const restored = prev.future[0];
      commit({
        past: [...prev.past.slice(-(maxSize - 1)), current],
        future: prev.future.slice(1),
      });
      return restored;
    },
    [commit, maxSize],
  );

  const clear = useCallback(() => {
    commit({ past: [], future: [] });
  }, [commit]);

  return {
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    pastLength: state.past.length,
    futureLength: state.future.length,
    push,
    undo,
    redo,
    clear,
  };
}
