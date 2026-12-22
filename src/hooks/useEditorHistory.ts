import { useCallback, useRef, useState } from 'react';

const MAX_HISTORY = 100;
/** Edits of the same field closer than this are one undo step. */
const COALESCE_MS = 1500;

export function useEditorHistory<T>(initial: T) {
  const historyRef = useRef<T[]>([initial]);
  const indexRef = useRef(0);
  const lastRef = useRef<{ key: string; at: number } | null>(null);
  const [state, setState] = useState({ canUndo: false, canRedo: false });

  const sync = useCallback(() => {
    const canUndo = indexRef.current > 0;
    const canRedo = indexRef.current < historyRef.current.length - 1;
    setState((prev) => (prev.canUndo === canUndo && prev.canRedo === canRedo ? prev : { canUndo, canRedo }));
  }, []);

  /**
   * `key` identifies what is being edited (block + field): typing a sentence or dragging a
   * color picker is one undo step, while moving on to another field starts a new one.
   */
  const push = useCallback((snapshot: T, key?: string) => {
    const now = Date.now();
    const last = lastRef.current;
    const merges = Boolean(key && last && last.key === key && now - last.at < COALESCE_MS);
    const past = historyRef.current.slice(0, indexRef.current + (merges ? 0 : 1));
    historyRef.current = [...past, snapshot].slice(-MAX_HISTORY);
    indexRef.current = historyRef.current.length - 1;
    lastRef.current = key ? { key, at: now } : null;
    sync();
  }, [sync]);

  const go = useCallback((step: 1 | -1) => {
    const next = indexRef.current + step;
    if (next < 0 || next >= historyRef.current.length) return null;
    indexRef.current = next;
    lastRef.current = null;
    sync();
    return historyRef.current[next];
  }, [sync]);

  const undo = useCallback(() => go(-1), [go]);
  const redo = useCallback(() => go(1), [go]);

  const reset = useCallback((snapshot: T) => {
    historyRef.current = [snapshot];
    indexRef.current = 0;
    lastRef.current = null;
    sync();
  }, [sync]);

  return { push, undo, redo, reset, ...state };
}
