/** A value you can read, replace and watch. */
export interface Store<T> {
  get(): T;
  set(next: T): void;
  /** Runs on every change, not on subscribe. Returns the unsubscribe. */
  watch(fn: (next: T, prev: T) => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const watchers = new Set<(next: T, prev: T) => void>();
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return;
      const prev = value;
      value = next;
      for (const fn of watchers) fn(next, prev);
    },
    watch(fn) {
      watchers.add(fn);
      return () => watchers.delete(fn);
    },
  };
}

/**
 * A store backed by one localStorage key. `parse` is the trust boundary: it gets whatever was
 * stored, or null. Storage that is missing, full or blocked degrades to memory only. A change
 * made in another tab arrives here, so the last tab to finish a run does not undo the others.
 */
export function createSavedStore<T>(key: string, parse: (raw: unknown) => T): Store<T> {
  const read = (): T => {
    let raw: unknown = null;
    try {
      raw = JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {}
    return parse(raw);
  };
  const store = createStore(read());
  store.watch((next) => {
    try {
      const text = JSON.stringify(next);
      if (text !== localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch {}
  });
  addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) store.set(read());
  });
  return store;
}
