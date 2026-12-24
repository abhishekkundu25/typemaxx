import { expect, test } from "vitest";
import { WORDS } from "./text.fixture.ts";
import { seeded, typeAs } from "./weakness.fixture.ts";
import { EMPTY_MODEL, learn, pinpoint, rank } from "./weakness.ts";
import { noteWeek, parseWeeks } from "./weeks.ts";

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
