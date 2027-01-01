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
 *
 * That other tab may run a newer version and store what this one cannot read. So what arrives is
 * never written back, and `merge` gets what is stored, to keep the parts this version does not know.
 * `onFull` hears of a change that found no room, and what is stored instead.
 */
export function createSavedStore<T>(
  key: string,
  parse: (raw: unknown) => T,
  merge: (stored: unknown, prev: T, next: T) => unknown = (_stored, _prev, next) => next,
  onFull: (next: T, stored: unknown) => void = () => {},
): Store<T> {
  const stored = (): unknown => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {
      return null;
    }
  };
  const store = createStore(parse(stored()));
  let arriving = false;
  store.watch((next, prev) => {
    if (arriving) return;
    try {
      localStorage.setItem(key, JSON.stringify(merge(stored(), prev, next)));
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError") {
        onFull(next, stored());
      }
    }
  });
  addEventListener("storage", (event) => {
    if (event.key !== key && event.key !== null) return;
    arriving = true;
    try {
      store.set(parse(stored()));
    } finally {
      arriving = false;
    }
  });
  return store;
}
