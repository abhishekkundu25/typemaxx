import { expect, test } from "vitest";
import { sampleRuns } from "./statistics.fixture.ts";
import {
  addDays,
  breaksOf,
  daysIn,
  daysOf,
  keepIn,
  levelThrough,
  lineThrough,
  midnight,
  modeOf,
  over,
  spanBefore,
  tame,
  thenAndNow,
} from "./statistics.ts";
import { ms, type RunRecord } from "./types.ts";

const at = (day: number, hour = 12): number => new Date(2026, 0, day, hour).getTime();
const run = (when: number, wpm: number, label = "time 30, english"): RunRecord => ({
  when,
  label,
  wpm,
  raw: wpm,
  accuracy: 0.95,
  consistency: 0.8,
  duration: ms(30_000),
});
const daily = (days: number, wpm: (day: number) => number, label?: string) =>
  Array.from({ length: days }, (_, i) => run(at(1 + i), wpm(i), label));

test("the first word of a label is the mode", () => {
  expect(
    ["drill", "ahead short, 3 hidden", "words 25, english"].map((label) => modeOf({ label })),
  ).toEqual(["drill", "ahead", "words"]);
});

test("practice is added up, the rest is averaged, and what was not measured is left out", () => {
  const runs = [run(at(1), 60), { ...run(at(2), 80), starts: 1.5 }];
  expect(over("speed", runs)).toBe(70);
  expect(over("practised", runs)).toBe(1);
  expect(over("starts", runs)).toBe(1.5);
  expect(over("starts", runs.slice(0, 1))).toBeUndefined();
  expect(over("speed", [])).toBeUndefined();
});

test("a day is from midnight to midnight, also when the clocks change", () => {
  const spring = new Date(2026, 2, 28).getTime();
  expect(daysIn({ from: spring, to: addDays(spring, 3) })).toBe(3);
  expect(new Date(addDays(spring, 3)).getHours()).toBe(0);
  const days = daysOf([run(at(3, 23), 60), run(at(4, 0), 61), run(at(3, 1), 62)]);
  expect(days.map((d) => d.runs.length)).toEqual([2, 1]);
});

test("five days without a run are a break, four are not, and the time since the last run counts", () => {
  const days = daysOf([run(at(1), 60), run(at(6), 60), run(at(12), 60)]);
  expect(breaksOf(days, midnight(at(14))).map(daysIn)).toEqual([5]);
  expect(breaksOf(days, midnight(at(20))).map(daysIn)).toEqual([5, 7]);
});

test("a stretch stays inside the history, and is compared only with one as long", () => {
  const whole = { from: midnight(at(1)), to: midnight(at(31)) };
  const span = (from: number, to: number) => ({ from: midnight(at(from)), to: midnight(at(to)) });
  expect(keepIn(whole, span(28, 38))).toEqual(span(21, 31));
  expect(keepIn(whole, span(-9, 1))).toEqual(span(1, 11));
  expect(keepIn(whole, span(-50, 90))).toEqual(whole);
  expect(spanBefore(whole, span(21, 31))).toEqual(span(11, 21));
  expect(spanBefore(whole, span(5, 15))).toBeUndefined();
});

test("the line follows the level, and stops at a break", () => {
  const marks = [
    ...daily(20, () => 70),
    ...daily(20, () => 80).map((r) => run(addDays(r.when, 30), 80)),
  ].map((r) => ({ at: r.when, value: r.wpm }));
  const breaks = breaksOf(daysOf(marks.map((m) => run(m.at, m.value))), midnight(at(51)));
  const line = lineThrough(marks, breaks);
  expect(line).toHaveLength(2);
  expect(line[0]?.at(-1)?.at).toBe(at(20));
  expect(line[1]?.[0]?.at).toBe(at(31));
  expect(line[0]?.[0]?.value).toBeCloseTo(70, 0);
  expect(line[1]?.at(-1)?.value).toBeCloseTo(80, 0);
  expect(lineThrough(marks.slice(0, 11), [])).toEqual([]);
});

test("one run at five hundred words a minute does not bend the line, and progress is not odd", () => {
  const marks = daily(200, (day) => 55 + day / 6 + (day % 5)).map((r) => ({
    at: r.when,
    value: r.wpm,
  }));
  expect(tame(marks)).toEqual(marks);
  const last = marks.at(-1)?.at ?? 0;
  const before = levelThrough(tame(marks))(last);
  const odd = [...marks, { at: last + 1, value: 500 }];
  expect(levelThrough(tame(odd))(last)).toBeLessThan(before + 15);
  expect(levelThrough(odd)(last)).toBeGreaterThan(before + 50);
  const alike = daily(20, () => 70).map((r) => ({ at: r.when, value: r.wpm }));
  expect(tame(alike)).toEqual(alike);
  expect(tame([])).toEqual([]);
});

test("then and now are two averages of the same kind of run", () => {
  const plain = daily(100, (day) => (day < 50 ? 60 : 80));
  const drills = daily(100, () => 20, "drill");
  const both = [...plain, ...drills].sort((a, b) => a.when - b.when);
  const answer = thenAndNow(both, at(101));
  expect(answer?.kind).toBe("time 30, english");
  expect(answer?.began?.wpm).toBe(60);
  expect(answer?.now).toBe(80);
  expect(answer?.days).toBe(42);
});

test("a short or thin history has a now and nothing to compare it with", () => {
  expect(thenAndNow([], at(1))).toBeUndefined();
  expect(thenAndNow([run(at(1), 50, "drill")], at(2))).toBeUndefined();
  expect(
    thenAndNow(
      daily(3, () => 66),
      at(4),
    ),
  ).toMatchObject({ now: 66 });
  expect(
    thenAndNow(
      daily(10, () => 66),
      at(11),
    )?.began,
  ).toBeUndefined();
  // Three weeks are two halves of ten days, and never the same run on both sides.
  const three = thenAndNow(
    daily(21, (day) => (day < 10 ? 50 : 60)),
    at(22),
  );
  expect(three?.began?.wpm).toBe(50);
  expect(three?.now).toBe(60);
});

test("the kind is the one of today, not the one of last year", () => {
  const old = daily(60, () => 50, "words 25, english");
  const recent = daily(30, () => 70).map((r) => ({ ...r, when: addDays(r.when, 200) }));
  expect(thenAndNow([...old, ...recent], at(232))?.kind).toBe("time 30, english");
});

test("nine months of a made-up typist climb", () => {
  const now = new Date(2026, 11, 24, 21).getTime();
  const answer = thenAndNow(sampleRuns(now), now);
  expect(answer?.now).toBeGreaterThan((answer?.began?.wpm ?? 99) + 20);
});
