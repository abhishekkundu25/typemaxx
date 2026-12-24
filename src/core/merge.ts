/**
 * What to store after a change to a list that grows at its end. A new entry is added to what is
 * stored, readable by this version or not, so a tab left open does not drop what a newer one wrote.
 * Any other change, an import or an erase, replaces it all.
 */
export const mergeGrown =
  <T>(kept: number) =>
  (stored: unknown, prev: readonly T[], next: readonly T[]): readonly unknown[] => {
    const added = next.length > 0 && next.at(-2) === prev.at(-1);
    return added && Array.isArray(stored) ? [...stored, next.at(-1)].slice(-kept) : next;
  };
