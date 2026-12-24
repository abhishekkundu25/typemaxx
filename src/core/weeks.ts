import { mergeGrown } from "./merge.ts";
import type { WeakSpot } from "./types.ts";
import { pinpoint } from "./weakness.ts";

/** What was slow at one moment. The model only knows the first pace and the one now. */
export interface Week {
  readonly when: number;
  /** Milliseconds over the typist's typical gram, misses included, for every gram that ever was a weak spot. */
  readonly over: Readonly<Record<string, number>>;
}

const WEEK = 7 * 86_400_000;
/** New weak spots noted in one week. */
const MOST_NEW = 20;
/** Grams followed at the same time. With 52 weeks this is about 40 KB a year. */
const MOST = 80;
/** Ten years. */
const KEPT = 520;

/**
 * Notes the weak spots once a week. A gram that was noted before is noted again, so that the week
 * in which it stopped being slow can be found. Gives the same array back when there is nothing to add.
 */
export function noteWeek(
  weeks: readonly Week[],
  ranked: readonly WeakSpot[],
  now: number,
): readonly Week[] {
  // A clock that was once too far ahead must not stop the notes until then.
  const last = weeks.findLast((week) => week.when <= now);
  if (last && now - last.when < WEEK) return weeks;
  const names = new Set([
    ...pinpoint(ranked, MOST_NEW).map((s) => s.gram as string),
    ...Object.keys(last?.over ?? {}),
  ]);
  const over = ranked
    .filter((s) => names.has(s.gram))
    .slice(0, MOST)
    .map((s) => [s.gram, Math.round(s.drag)]);
  if (over.length === 0) return weeks;
  return [...weeks, { when: now, over: Object.fromEntries(over) }].slice(-KEPT);
}

export const mergeWeeks = mergeGrown<Week>(KEPT);

/** Storage and import boundary: broken weeks and numbers are dropped, the rest are kept in order. */
export function parseWeeks(raw: unknown): readonly Week[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((week): Week[] => {
      if (typeof week !== "object" || week === null) return [];
      const { when, over } = week as Record<string, unknown>;
      if (typeof when !== "number" || !Number.isFinite(when)) return [];
      if (typeof over !== "object" || over === null) return [];
      const known = Object.entries(over).filter(
        ([gram, ms]) => gram.length <= 3 && typeof ms === "number" && Number.isFinite(ms),
      );
      return [{ when, over: Object.fromEntries(known) }];
    })
    .slice(-KEPT);
}
