/**
 * @author 黄斌杰
 * @date 2026-11-20
 * @description Publish derived render state only to blocks whose snapshot changed.
 */
import { isEqual } from 'es-toolkit';
import {
  useCallback,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';

export class BlockRenderState<T> {
  private listeners = new Map<string, Set<() => void>>();

  constructor(private values: ReadonlyMap<string, T>) {}

  get(id: string) {
    return this.values.get(id);
  }

  subscribe(id: string, listener: () => void) {
    const listeners = this.listeners.get(id) ?? new Set();
    this.listeners.set(id, listeners);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) this.listeners.delete(id);
    };
  }

  replace(entries: ReadonlyMap<string, T>) {
    if (this.values === entries) return;
    const previous = this.values;
    const next = new Map(entries);
    const changed = new Set([...previous.keys(), ...next.keys()]);
    for (const id of changed) {
      const value = previous.get(id);
      if (isEqual(value, next.get(id))) {
        if (value !== undefined) next.set(id, value);
        changed.delete(id);
      }
    }
    this.values = next;
    for (const id of changed)
      this.listeners.get(id)?.forEach(notify => notify());
  }
}

export function useBlockRenderState<T>(values: ReadonlyMap<string, T>) {
  const [store] = useState(() => new BlockRenderState(values));
  useLayoutEffect(() => store.replace(values), [store, values]);
  return store;
}

export function useBlockRenderValue<T>(
  store: BlockRenderState<T> | null,
  id: string,
) {
  const subscribe = useCallback(
    (listener: () => void) => store?.subscribe(id, listener) ?? (() => {}),
    [store, id],
  );
  const getSnapshot = useCallback(() => store?.get(id), [store, id]);
  return useSyncExternalStore(subscribe, getSnapshot);
}
