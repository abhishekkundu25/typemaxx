import { expect, test } from "vitest";
import { nextHidden, peeked, verdict } from "./ahead.ts";
import { createSession } from "./session.ts";
import { type AheadOutcome, ms, type RunRecord } from "./types.ts";

const run = (accuracy: number, ahead?: AheadOutcome): RunRecord => ({
  when: 1,
  label: ahead ? "ahead medium, 3 hidden" : "words 25, english",
  wpm: 60,
  raw: 62,
  accuracy,
  consistency: 0.8,
  duration: ms(20_000),
  ...(ahead && { ahead }),
});

test("auto starts at three letters and follows the last run of its kind", () => {
  expect(nextHidden([])).toBe(3);
  expect(nextHidden([run(1)])).toBe(3);
  expect(nextHidden([run(0.97, { hidden: 3, peeked: 0.05 }), run(0.5)])).toBe(4);
  expect(nextHidden([run(0.92, { hidden: 3, peeked: 0.05 })])).toBe(3);
  expect(nextHidden([run(0.97, { hidden: 3, peeked: 0.2 })])).toBe(3);
  expect(nextHidden([run(0.8, { hidden: 3, peeked: 0.05 })])).toBe(2);
  expect(nextHidden([run(0.97, { hidden: 3, peeked: 0.5 })])).toBe(2);
});

test("auto stays between one and eight", () => {
  expect(nextHidden([run(1, { hidden: 8, peeked: 0 })])).toBe(8);
  expect(nextHidden([run(0.5, { hidden: 1, peeked: 1 })])).toBe(1);
});

test("the edges count as good enough", () => {
  expect(verdict(0.95, { hidden: 3, peeked: 0.1 })).toBe("more");
  expect(verdict(0.88, { hidden: 3, peeked: 0.3 })).toBe("same");
});

test("a word is peeked at once, however often it was missed or waited on", () => {
  const session = createSession(["one", "two", "three", "four"]);
  let at = 0;
  const type = (text: string, gap = 100) => {
    for (const char of text) {
      at += gap;
      session.type(char, at);
    }
  };
  type("one ");
  type("txx ");
  type("t");
  type("h", 1000);
  type("r", 1200);
  type("ee four");
  expect(peeked(session.strokes, 4)).toBe(0.5);
  expect(peeked([], 0)).toBe(0);
});
