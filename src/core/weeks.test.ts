import { expect, test } from "vitest";
import { WORDS } from "./text.fixture.ts";
import { seeded, typeAs } from "./weakness.fixture.ts";
import { EMPTY_MODEL, learn, pinpoint, rank } from "./weakness.ts";
import { mergeWeeks, noteWeek, parseWeeks } from "./weeks.ts";

const DAY = 86_400_000;
function learned(slow: Readonly<Record<string, number>>, model = EMPTY_MODEL, runs = 30) {
  const random = seeded(2);
  let next = model;
  for (let i = 0; i < runs; i++) {
    const words = Array.from(
      { length: 50 },
      () => WORDS[Math.floor(random() * WORDS.length)] ?? "",
    );
    next = learn(next, words, typeAs({ slow }, words, random));
  }
  return next;
}

test("weak spots are noted once a week, and followed after they are cured", () => {
  const slow = learned({ th: 2.4 });
  const first = noteWeek([], rank(slow), 0);
  expect(first).toHaveLength(1);
  expect(first[0]?.over.th).toBeGreaterThan(50);
  expect(noteWeek(first, rank(slow), 6 * DAY)).toBe(first);

  const cured = rank(learned({}, slow, 40));
  expect(pinpoint(cured, 9).map((s) => s.gram as string)).not.toContain("th");
  const second = noteWeek(first, cured, 7 * DAY);
  expect(second).toHaveLength(2);
  expect(second[1]?.over.th).toBeLessThan((first[0]?.over.th ?? 0) / 2);
});

test("without a weak spot there is nothing to note", () => {
  const none: never[] = [];
  expect(noteWeek(none, rank(EMPTY_MODEL), 0)).toBe(none);
});

test("a clock that was once set too far ahead does not stop the notes", () => {
  const ranked = rank(learned({ th: 2.4 }));
  const ahead = noteWeek([], ranked, 2000 * DAY);
  const back = noteWeek(ahead, ranked, 100 * DAY);
  expect(back).toHaveLength(2);
  expect(noteWeek(back, ranked, 103 * DAY)).toBe(back);
  expect(noteWeek(back, ranked, 107 * DAY)).toHaveLength(3);
});

test("a new week is added to what a later version stored, whatever it looks like", () => {
  const stored = [{ when: 1, over: { th: 5, tion: 9 }, mood: "calm" }, { from: "the future" }];
  const read = parseWeeks(stored);
  const next = [...read, { when: 8 * DAY, over: { th: 4 } }];
  expect(mergeWeeks(stored, read, next)).toEqual([...stored, next.at(-1)]);
  const imported = [{ when: 2, over: {} }];
  expect(mergeWeeks(stored, read, imported)).toBe(imported);
  expect(mergeWeeks(stored, read, [])).toEqual([]);
});

test("a year of it is small, and ten years are the limit", () => {
  const ranked = rank(learned({ th: 2.4, er: 2, ou: 2, st: 2, an: 2, in: 2 }));
  let weeks = noteWeek([], ranked, 0);
  for (let i = 1; i < 52; i++) weeks = noteWeek(weeks, ranked, i * 7 * DAY);
  expect(JSON.stringify(weeks).length).toBeLessThan(45_000);
  for (let i = 52; i < 600; i++) weeks = noteWeek(weeks, ranked, i * 7 * DAY);
  expect(weeks).toHaveLength(520);
  expect(weeks.at(-1)?.when).toBe(599 * 7 * DAY);
});

test("what comes from storage or a file is checked", () => {
  const good = { when: 1, over: { th: 142, ing: -3 } };
  expect(parseWeeks([good, null, 7, { when: "x", over: {} }, { when: 2 }])).toEqual([good]);
  expect(parseWeeks([{ when: 1, over: { th: "142", four: 4, an: 5 } }])).toEqual([
    { when: 1, over: { an: 5 } },
  ]);
  expect(parseWeeks({ length: 1 })).toEqual([]);
  expect(parseWeeks(null)).toEqual([]);
});
