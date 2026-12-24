import { expect, test } from "vitest";
import { addDays } from "../../core/statistics.ts";
import { dateTicks, durationWords, spanWords } from "./dates.ts";
import { answerWords, changeWords, METRICS, type Metric, valueAxis } from "./metrics.ts";

const day = (month: number, date: number, year = 2026): number =>
  new Date(year, month - 1, date).getTime();
const NOW = day(12, 24);
const HOUR = 3_600_000;
const metric = (id: Metric["id"]): Metric => {
  const found = METRICS.find((m) => m.id === id);
  if (!found) throw new Error(id);
  return found;
};

test("a stretch is said as people say it", () => {
  const words = (from: number, to: number) => spanWords({ from, to }, NOW);
  expect(words(day(12, 24), day(12, 25))).toBe("24 December");
  expect(words(day(12, 3), day(12, 25))).toBe("3 to 24 December");
  expect(words(day(9, 25), day(12, 25))).toBe("25 September to 24 December");
  expect(words(day(3, 1, 2025), day(4, 1, 2025))).toBe("1 to 31 March 2025");
  expect(words(day(12, 1, 2025), day(2, 1))).toBe("1 December 2025 to 31 January 2026");
});

test("time is said in the size it has", () => {
  expect([0, 0.005, 0.5, 0.995, 12, 60, 133].map(durationWords)).toEqual([
    "0 min",
    "1 s",
    "30 s",
    "1 min",
    "12 min",
    "1 h",
    "2 h 13 min",
  ]);
});

test("dates on the axis keep their distance, from hours to years", () => {
  for (const days of [1, 2, 9, 40, 200, 500, 4000]) {
    const span = { from: addDays(day(12, 25), -days), to: day(12, 25) };
    const apart = (days * 24 * HOUR) / 9;
    const ticks = dateTicks(span, apart);
    expect(ticks.length, `${days} days`).toBeGreaterThan(1);
    expect(ticks.length, `${days} days`).toBeLessThan(12);
    // A month may be two days shorter than its thirty.
    for (const [i, tick] of ticks.slice(1).entries()) {
      expect(tick.at - (ticks[i]?.at ?? 0)).toBeGreaterThan(apart * 0.92);
    }
  }
  const months = dateTicks({ from: day(11, 1, 2025), to: day(3, 1) }, 25 * 24 * HOUR);
  expect(months.map((t) => t.text)).toEqual(["Nov", "Dec", "Jan 2026", "Feb", "Mar"]);
});

test("an hour that the clocks skip has no second label", () => {
  const zone = process.env.TZ;
  process.env.TZ = "Europe/Berlin";
  try {
    const spring = new Date(2026, 2, 29).getTime();
    const ticks = dateTicks({ from: spring, to: addDays(spring, 1) }, HOUR);
    expect(ticks).toHaveLength(24);
    expect(new Set(ticks.map((t) => t.at)).size).toBe(24);
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test("a change is counted in what is shown, so words and numbers agree", () => {
  expect(changeWords(metric("speed"), 71.6, 83.4)).toBe("up 11 from 72");
  expect(changeWords(metric("speed"), 82.6, 83.4)).toBe("level with 83");
  expect(changeWords(metric("accuracy"), 93.48, 94.8)).toBe("up 1.4 points from 93.4%");
  expect(changeWords(metric("consistency"), 80, 79)).toBe("down 1 point from 80%");
  expect(changeWords(metric("starts"), 1.63, 1.48)).toBe("down 0.15 from 1.63×");
  expect(changeWords(metric("practised"), 95, 133)).toBe("up 38 min from 1 h 35 min");
  expect(changeWords(metric("practised"), 0.5, 0.75)).toBe("up 15 s from 30 s");
  expect(changeWords(metric("practised"), 0.4, 0.6)).toBe("up 12 s from 24 s");
  expect(changeWords(metric("practised"), 0.75, 1)).toBe("up 15 s from 45 s");
  expect(changeWords(metric("practised"), 2, 0.5)).toBe("down 1 min 30 s from 2 min");
  expect(changeWords(metric("practised"), 0.5, 1.5)).toBe("up 1 min 30 s from 30 s");
  expect(changeWords(metric("practised"), 0, 0.005)).toBe("up 1 s from 0 min");
  expect(changeWords(metric("practised"), 12.2, 11.8)).toBe("level with 12 min");
});

test("the answer says faster, slower, the same, and how long ago", () => {
  const base = { kind: "", days: 42, soon: false, now: { wpm: 86.2, at: NOW }, last: NOW };
  const say = (a: Partial<Parameters<typeof answerWords>[0]>) =>
    answerWords({ ...base, ...a }, NOW).join(" ");
  expect(say({})).toBe("You type 86 words a minute.");
  expect(say({ began: { wpm: 57, at: day(3, 29) } })).toBe(
    "You type 86 words a minute. In March it was 57.",
  );
  expect(say({ began: { wpm: 85, at: day(3, 29, 2025) } })).toBe(
    "You type 86 words a minute. The same as in March 2025.",
  );
  expect(say({ began: { wpm: 80, at: day(12, 2) } })).toBe(
    "You type 86 words a minute. You began at 80.",
  );
  expect(
    say({ now: { wpm: 86.2, at: day(6, 1) }, last: day(6, 20), began: { wpm: 90, at: day(2, 1) } }),
  ).toBe("In June you typed 86 words a minute. In February it was 90.");
});

test("the axis holds the runs, ends inside them and never pretends", () => {
  const speeds = Array.from({ length: 1000 }, (_, i) => 60 + (i % 30));
  const axis = valueAxis(metric("speed"), [...speeds, 3]);
  expect(axis.from).toBeGreaterThan(50);
  expect(axis.to).toBeGreaterThan(89);
  expect(axis.ticks.every((t) => t >= axis.from && t <= axis.to)).toBe(true);
  // Runs that are all alike are not blown up to a storm.
  const alike = valueAxis(metric("speed"), [80, 81, 80]);
  expect(alike.to - alike.from).toBeGreaterThanOrEqual(20);
  expect(valueAxis(metric("accuracy"), [99, 100, 100]).to).toBe(100);
  expect(valueAxis(metric("practised"), [3, 9]).from).toBe(0);
});
