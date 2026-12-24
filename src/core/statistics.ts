import { median } from "./median.ts";
import type { RunRecord } from "./types.ts";

const DAY = 86_400_000;

// ── Runs ─────────────────────────────────────────────────────────────────────

/** "time", "words", "quote", "adapt", "push", "ahead", "custom" or "drill". */
export const modeOf = (run: Pick<RunRecord, "label">): string => run.label.split(/[ ,]/)[0] ?? "";

/** Runs whose speed says how fast somebody types. The others are slower or faster by design. */
export const PLAIN: readonly string[] = ["time", "words", "quote"];

/** Fewer runs than this are dots, not a line. */
export const LINE_NEEDS = 12;

export type MetricId = "speed" | "accuracy" | "consistency" | "starts" | "practised";

/** A run's value on the scale its metric is shown on. Undefined when it was not measured. */
export const VALUE: Readonly<Record<MetricId, (run: RunRecord) => number | undefined>> = {
  speed: (r) => r.wpm,
  accuracy: (r) => r.accuracy * 100,
  consistency: (r) => r.consistency * 100,
  starts: (r) => r.starts,
  /** In minutes. */
  practised: (r) => r.duration / 60_000,
};

export const mean = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length;

/** The metric over some runs: a sum for practice, an average for the rest. */
export function over(metric: MetricId, runs: readonly RunRecord[]): number | undefined {
  const values = runs.flatMap((r) => VALUE[metric](r) ?? []);
  if (metric === "practised") return values.reduce((sum, v) => sum + v, 0);
  return values.length === 0 ? undefined : mean(values);
}

// ── Days. All of them local: a day is what the typist calls one. ─────────────

/** From one midnight up to, not including, another. */
export interface Span {
  readonly from: number;
  readonly to: number;
}

export const midnight = (at: number): number => new Date(at).setHours(0, 0, 0, 0);
/** The start of the day so many days later, by the calendar. */
export function addDays(at: number, days: number): number {
  const date = new Date(at);
  // Back to midnight: where the clocks change at midnight, one day of the year begins at one.
  return midnight(date.setDate(date.getDate() + days));
}
export const daysIn = ({ from, to }: Span): number => Math.round((to - from) / DAY);
export const within = ({ from, to }: Span, at: number): boolean => at >= from && at < to;

export interface Day {
  readonly at: number;
  readonly runs: readonly RunRecord[];
}

export function daysOf(runs: readonly RunRecord[]): readonly Day[] {
  const days = new Map<number, RunRecord[]>();
  for (const run of runs) {
    const at = midnight(run.when);
    const day = days.get(at);
    if (day) day.push(run);
    else days.set(at, [run]);
  }
  return [...days].map(([at, list]) => ({ at, runs: list })).sort((a, b) => a.at - b.at);
}

/** This many days without any run is a break, and the line breaks with it. */
const BREAK_DAYS = 5;

export function breaksOf(days: readonly Day[], end: number): readonly Span[] {
  return days
    .map((day, i) => ({ from: addDays(day.at, 1), to: days[i + 1]?.at ?? end }))
    .filter((gap) => daysIn(gap) >= BREAK_DAYS);
}

/** Moves a span into the whole, and shortens it when it is longer. */
export function keepIn(whole: Span, span: Span): Span {
  const days = Math.min(daysIn(span), daysIn(whole));
  if (span.from < whole.from) return { from: whole.from, to: addDays(whole.from, days) };
  if (span.to > whole.to) return { from: addDays(whole.to, -days), to: whole.to };
  return span;
}

/** The span of the same length before it, unless that would start before the first run. */
export function spanBefore(whole: Span, span: Span): Span | undefined {
  const before = { from: addDays(span.from, -daysIn(span)), to: span.from };
  return before.from >= whole.from ? before : undefined;
}

// ── The line ─────────────────────────────────────────────────────────────────

export interface Mark {
  readonly at: number;
  readonly value: number;
}

const LINE_POINTS = 500;

/** In median distances from the median. A year of getting faster stays well inside. */
const ODD = 6;
/** The least such distance, as a share of the median: where all runs are alike there is none. */
const LEAST_SPREAD = 0.02;

/** A run typed by a cat, or by a script, is a dot like any other but may not bend the line. */
export function tame(marks: readonly Mark[]): readonly Mark[] {
  if (marks.length === 0) return marks;
  const middle = median(marks.map((m) => m.value));
  const spread = median(marks.map((m) => Math.abs(m.value - middle)));
  const reach = ODD * Math.max(spread, middle * LEAST_SPREAD);
  const limit = (value: number): number =>
    Math.min(middle + reach, Math.max(middle - reach, value));
  return marks.map((m) => ({ at: m.at, value: limit(m.value) }));
}

/** The average around a moment: near runs weigh most. Fewer runs, wider average. Needs one. */
export function levelThrough(marks: readonly Mark[]): (at: number) => number {
  const span = (marks.at(-1)?.at ?? 0) - (marks[0]?.at ?? 0);
  const sigma = Math.max(DAY, (span / 45) * Math.max(1, 70 / marks.length));
  return (at) => {
    let sum = 0;
    let weights = 0;
    for (const mark of marks) {
      const far = (mark.at - at) / sigma;
      const weight = Math.exp(-(far * far) / 2);
      sum += mark.value * weight;
      weights += weight;
    }
    return weights === 0 ? (marks.at(-1)?.value ?? 0) : sum / weights;
  };
}

/** The line through the marks, oldest first, in one piece for every time without a break. */
export function lineThrough(
  marks: readonly Mark[],
  breaks: readonly Span[],
): readonly (readonly Mark[])[] {
  const [first, last] = [marks[0], marks.at(-1)];
  if (!first || !last || marks.length < LINE_NEEDS) return [];
  const level = levelThrough(marks);
  const stride = Math.max(1, (last.at - first.at) / LINE_POINTS);
  const starts = [Number.NEGATIVE_INFINITY, ...breaks.map((gap) => gap.to)];
  return starts.flatMap((start, i) => {
    const piece = marks.filter((m) => m.at >= start && m.at < (starts[i + 1] ?? Infinity));
    const [from, to] = [piece[0]?.at, piece.at(-1)?.at];
    if (from === undefined || to === undefined || from === to) return [];
    const steps = Math.ceil((to - from) / stride);
    return [
      Array.from({ length: steps + 1 }, (_, n) => {
        const at = from + ((to - from) * n) / steps;
        return { at, value: level(at) };
      }),
    ];
  });
}

// ── Then and now ─────────────────────────────────────────────────────────────

/** An average, and the middle of the time it was typed in. */
export interface Average {
  readonly wpm: number;
  readonly at: number;
}

export interface ThenAndNow {
  /** The label both speeds are about: runs of different kinds are not comparable. */
  readonly kind: string;
  readonly now: Average;
  /** When the latest of these runs was. */
  readonly last: number;
  /** Undefined when there is too little to compare. */
  readonly began?: Average;
  /** Days each of the two is the average of. */
  readonly days: number;
  /** There is nothing to compare yet, but practising on will change that. */
  readonly soon: boolean;
}

const SIX_WEEKS = 42;
const LATELY = 90;
const ENOUGH_RUNS = 5;

/** The plain kind that was run most lately, or most of all when little was. */
function usualKind(runs: readonly RunRecord[], now: number): string {
  const plain = runs.filter((r) => PLAIN.includes(modeOf(r)));
  const lately = plain.filter((r) => r.when > now - LATELY * DAY);
  const count = new Map<string, number>();
  for (const { label } of lately.length >= 2 * ENOUGH_RUNS ? lately : plain) {
    count.set(label, (count.get(label) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

/** How fast somebody types, against how fast they began. Undefined without a plain run. */
export function thenAndNow(runs: readonly RunRecord[], now: number): ThenAndNow | undefined {
  const kind = usualKind(runs, now);
  const same = runs.filter((r) => r.label === kind);
  const [first, last] = [same[0], same.at(-1)];
  if (!first || !last) return undefined;
  // Six weeks at either end, or the two halves of a shorter time.
  const days = Math.min(SIX_WEEKS, (last.when - first.when) / DAY / 2);
  const sixWeeks = first.when + SIX_WEEKS * DAY;
  const early = same.filter((r) => r.when < first.when + days * DAY);
  const late = same.filter((r) => r.when > last.when - days * DAY);
  const average = (list: readonly RunRecord[]): Average => ({
    wpm: mean(list.map((r) => r.wpm)),
    at: median(list.map((r) => r.when)),
  });
  const fair = days >= 7 && early.length >= ENOUGH_RUNS && late.length >= ENOUGH_RUNS;
  return {
    kind,
    now: average(fair ? late : same.slice(-10)),
    last: last.when,
    ...(fair && { began: average(early) }),
    days: Math.floor(days),
    // The first six weeks do not come back. Too few runs in them stay too few.
    soon: !fair && (now < sixWeeks || same.filter((r) => r.when < sixWeeks).length >= ENOUGH_RUNS),
  };
}
