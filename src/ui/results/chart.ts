/** Chart geometry. Positions are percentages of the plot, so nothing depends on its pixel size. */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Tick {
  readonly value: number;
  readonly pos: number;
}

export interface Axis {
  readonly ticks: readonly Tick[];
  /** Percent from the start of the axis. */
  at(value: number): number;
}

const STEPS = [1, 2, 5, 10] as const;

/** The smallest 1, 2 or 5 times a power of ten that covers `span` in at most `parts` steps. */
export function niceStep(span: number, parts: number): number {
  const rough = Math.max(span / parts, 1e-9);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = STEPS.find((s) => s * power >= rough * (1 - 1e-9)) ?? 10;
  return step * power;
}

/** Speed, from the bottom of the plot up. Ends on round numbers and is never narrower than 20. */
export function speedAxis(values: readonly number[]): Axis {
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const pad = Math.max(0, 20 - (highest - lowest)) / 2;
  const step = Math.max(5, niceStep(highest - lowest + 2 * pad, 3));
  const from = Math.max(0, Math.floor((lowest - pad) / step) * step);
  const to = Math.max(from + step, Math.ceil((highest + pad) / step) * step);
  const at = (value: number): number => ((value - from) / (to - from)) * 100;
  const count = Math.round((to - from) / step);
  return {
    at,
    ticks: Array.from({ length: count + 1 }, (_, i) => from + i * step).map((value) => ({
      value,
      pos: at(value),
    })),
  };
}

/** Seconds, left to right, from the first sample to the last. */
export function timeAxis(from: number, to: number): Axis {
  const span = Math.max(to - from, 1e-9);
  const at = (value: number): number => ((value - from) / span) * 100;
  const step = Math.max(1, niceStep(span, 5));
  const ticks: Tick[] = [];
  for (let value = Math.ceil(from / step) * step; value <= to + 1e-9; value += step) {
    ticks.push({ value, pos: at(value) });
  }
  return { at, ticks };
}

/**
 * An SVG path through every point that never rises or dips further than the points do
 * (monotone cubic), so a curve cannot invent a speed nobody typed.
 */
export function smoothPath(points: readonly Point[]): string {
  const [first] = points;
  if (!first) return "";
  const slope = (a: Point | undefined, b: Point | undefined): number =>
    a && b && b.x > a.x ? (b.y - a.y) / (b.x - a.x) : 0;
  const tangents = points.map((p, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    if (!before || !after) return before ? slope(before, p) : slope(p, after);
    const [l, r] = [slope(before, p), slope(p, after)];
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  });
  const n = (v: number): string => v.toFixed(2);
  let path = `M${n(first.x)} ${n(first.y)}`;
  for (const [i, p] of points.entries()) {
    const before = points[i - 1];
    if (!before) continue;
    const third = (p.x - before.x) / 3;
    const [out, into] = [tangents[i - 1] ?? 0, tangents[i] ?? 0];
    path += `C${n(before.x + third)} ${n(before.y + out * third)} ${n(p.x - third)} ${n(p.y - into * third)} ${n(p.x)} ${n(p.y)}`;
  }
  return path;
}

/** Index of the entry in sorted `positions` closest to `pos`. */
export function nearest(positions: readonly number[], pos: number): number {
  let best = 0;
  for (const [i, p] of positions.entries()) {
    if (Math.abs(p - pos) < Math.abs((positions[best] ?? p) - pos)) best = i;
  }
  return best;
}

/** The mean of each value and up to `size - 1` before it. */
export function rollingMean(values: readonly number[], size: number): readonly number[] {
  return values.map((_, i) => {
    const window = values.slice(Math.max(0, i - size + 1), i + 1);
    return window.reduce((sum, v) => sum + v, 0) / window.length;
  });
}
