import type { MetricId, ThenAndNow } from "../../core/statistics.ts";
import { niceStep } from "../results/chart.ts";
import { percent, tenth, whole } from "../results/wording.ts";
import { durationWords, monthWords } from "./dates.ts";

/** How a metric is written and drawn. What it is stands in core/statistics.ts. */
export interface Metric {
  readonly id: MetricId;
  readonly label: string;
  /** A value, as written large and on the line. */
  say(value: number): string;
  /** A value on the axis, where the unit stands only at the top. */
  tick(value: number): string;
  readonly unit: string;
  /** Values are compared in whole steps of what `say` shows, so words and numbers agree. */
  steps(value: number): number;
  gap(steps: number): string;
  readonly best: string;
  readonly lowerIsBetter?: true;
  /** The axis is never narrower than this. */
  readonly least: number;
  readonly most?: number;
}

const points = (n: number): string => `${tenth(n)} ${n === 1 ? "point" : "points"}`;

export const METRICS: readonly [Metric, ...Metric[]] = [
  {
    id: "speed",
    label: "speed",
    say: whole,
    tick: whole,
    unit: "wpm",
    steps: Math.round,
    gap: whole,
    best: "fastest first",
    least: 20,
  },
  {
    id: "accuracy",
    label: "accuracy",
    say: (n) => percent(n / 100),
    tick: (n) => `${tenth(n)}%`,
    unit: "",
    // `percent` rounds down: nobody is told 100% who made a mistake.
    steps: (n) => Math.floor(n * 10 + 1e-6),
    gap: (n) => points(n / 10),
    best: "best first",
    least: 5,
    most: 100,
  },
  {
    id: "consistency",
    label: "consistency",
    say: (n) => `${whole(n)}%`,
    tick: (n) => `${tenth(n)}%`,
    unit: "",
    steps: Math.round,
    gap: points,
    best: "best first",
    least: 5,
    most: 100,
  },
  {
    id: "starts",
    label: "word starts",
    say: (n) => `${n.toFixed(2)}×`,
    tick: (n) => `${tenth(n)}×`,
    unit: "",
    steps: (n) => Math.round(n * 100),
    gap: (n) => (n / 100).toFixed(2),
    best: "quickest first",
    lowerIsBetter: true,
    least: 0.4,
  },
  {
    id: "practised",
    label: "practised",
    say: durationWords,
    tick: tenth,
    unit: "min",
    // In seconds, but only as fine as `durationWords` says it.
    steps(n) {
      const seconds = Math.round(n * 60);
      return n > 0 && seconds < 60 ? Math.max(1, seconds) : Math.round(n) * 60;
    },
    gap(n) {
      const seconds = n % 60;
      const minutes = durationWords((n - seconds) / 60);
      return seconds === 0 ? minutes : n < 60 ? `${seconds} s` : `${minutes} ${seconds} s`;
    },
    best: "longest first",
    least: 5,
  },
];

/** "up 11 from 72" */
export function changeWords(m: Metric, before: number, now: number): string {
  const by = m.steps(now) - m.steps(before);
  if (by === 0) return `level with ${m.say(before)}`;
  return `${by > 0 ? "up" : "down"} ${m.gap(Math.abs(by))} from ${m.say(before)}`;
}

/** After six weeks without a run, a speed is no longer the one of today. */
const STALE = 42 * 86_400_000;

/** The first thing on the page, in sentences: how fast you are, against how fast you began. */
export function answerWords({ now, last, began }: ThenAndNow, today: number): readonly string[] {
  const speed = Math.round(now.wpm);
  const stale = today - last > STALE;
  const month = monthWords(now.at, today);
  const present = stale
    ? `In ${month} you typed ${speed} words a minute.`
    : `You type ${speed} words a minute.`;
  if (!began) return [present];
  const first = Math.round(began.wpm);
  const then = monthWords(began.at, today);
  if (then === month) return [present, `You began at ${first}.`];
  if (Math.abs(speed - first) < 2) return [present, `The same as in ${then}.`];
  return [present, `In ${then} it was ${first}.`];
}

export interface ValueAxis {
  readonly from: number;
  readonly to: number;
  readonly ticks: readonly number[];
}

/** The odd run that went wrong may leave the plot rather than flatten all the others. */
export function valueAxis(m: Metric, values: readonly number[]): ValueAxis {
  const sorted = [...values].sort((a, b) => a - b);
  const bars = m.id === "practised";
  const low = bars ? 0 : (sorted[Math.floor(sorted.length * 0.004)] ?? 0);
  const high = sorted[Math.ceil(sorted.length * 0.998) - 1] ?? 1;
  const pad = Math.max(0, m.least - (high - low)) / 2;
  const air = (high - low) * 0.06;
  const from = bars ? 0 : Math.max(0, low - pad - air);
  const to = Math.min(m.most ?? Number.POSITIVE_INFINITY, high + pad + air);
  const step = niceStep(to - from, 5);
  const first = Math.ceil(from / step - 1e-6);
  const count = Math.floor(to / step + 1e-6) - first + 1;
  return { from, to, ticks: Array.from({ length: count }, (_, i) => (first + i) * step) };
}
