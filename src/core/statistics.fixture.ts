/** A made-up typist: nine months, breaks and bad evenings included. The same every time. */

import { ms, type RunRecord } from "./types.ts";
import { seeded } from "./weakness.fixture.ts";

const DAY = 86_400_000;
const LABELS: readonly (readonly [string, number, number])[] = [
  // Label, how often, how much faster or slower than usual.
  ["time 30, english 1k", 30, 0],
  ["time 60, english 1k", 9, -3],
  ["words 25, english", 14, 5],
  ["words 50, english 1k, punctuation", 8, -7],
  ["quote medium", 9, -4],
  ["adapt 50, english 1k", 16, -5],
  ["push 50, english 1k", 8, 3],
  ["ahead medium, 3 hidden", 5, -14],
  ["ahead medium, 5 hidden", 3, -19],
  ["drill", 7, -9],
  ["custom 100", 3, -11],
];

export function sampleRuns(now: number, days = 270): readonly RunRecord[] {
  const random = seeded(12);
  const pick = () => {
    let at = random() * LABELS.reduce((sum, [, weight]) => sum + weight, 0);
    return LABELS.find(([, weight]) => {
      at -= weight;
      return at < 0;
    });
  };
  const today = new Date(now).setHours(0, 0, 0, 0);
  const runs: RunRecord[] = [];
  for (let d = days; d >= 0; d--) {
    const t = 1 - d / days;
    // Two weeks away in the third month, a few days in the seventh.
    if ((d > 176 && d < 191) || (d > 58 && d < 64)) continue;
    if (d > 0 && random() > 0.62 + 0.15 * Math.sin(t * 9)) continue;
    const evening = random() < 0.7;
    let when = today - d * DAY + (evening ? 19 + random() * 3.4 : 7.4 + random() * 2) * 3_600_000;
    const form = (random() - 0.5) * 7;
    const count = 1 + Math.floor(random() ** 1.6 * 9);
    for (let i = 0; i < count; i++) {
      const [label, , shift] = pick() ?? ["", 0, 0];
      const level = 52 + 34 * t ** 0.75 - (d > 160 && d < 176 ? 4 : 0);
      const wpm = level + shift + form + Math.min(i, 3) * 0.8 + (random() + random() - 1) * 8;
      const accuracy = Math.min(1, 0.925 + 0.035 * t + (random() - 0.6) * 0.06);
      const size = Number(/\d+/.exec(label)?.[0] ?? 40);
      const duration = label.startsWith("time") ? size * 1000 : (size * 60_000) / wpm;
      const goal = level + 6;
      if (when > now) break;
      runs.push({
        when,
        label,
        wpm,
        raw: wpm / (0.88 + accuracy * 0.12) + random() * 3,
        accuracy,
        consistency: Math.min(0.97, 0.66 + 0.12 * t + random() * 0.14),
        duration: ms(duration),
        ...(d < 230 && { starts: 1.85 - 0.45 * t + (random() - 0.5) * 0.24 }),
        ...(label.startsWith("push") && { push: { goal, reached: wpm > goal } }),
        ...(label.startsWith("ahead") && {
          ahead: { hidden: Number(/(\d) hidden/.exec(label)?.[1] ?? 3), peeked: random() * 0.18 },
        }),
      });
      when += duration + 9000 + random() * 50_000;
    }
  }
  return runs;
}
