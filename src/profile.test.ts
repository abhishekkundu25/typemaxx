import { describe, expect, test } from "vitest";
import { NO_CUSTOM } from "./core/custom.ts";
import { ms, type RunRecord } from "./core/types.ts";
import { EMPTY_MODEL } from "./core/weakness.ts";
import { exportProfile, importProfile, keepRun, parseHistory } from "./profile.ts";
import { DEFAULTS } from "./settings/schema.ts";

const run = (when: number): RunRecord => ({
  when,
  label: "time 30, english",
  wpm: 80,
  raw: 84,
  accuracy: 0.97,
  consistency: 0.8,
  duration: ms(30_000),
});

test("an export comes back as it was", () => {
  const profile = {
    settings: { ...DEFAULTS, theme: "moss" as const },
    model: EMPTY_MODEL,
    history: [run(1), run(2)],
    custom: { text: "One two three.", at: 1 },
    weeks: [{ when: 5, over: { th: 142 } }],
  };
  expect(importProfile(exportProfile(profile))).toEqual(profile);
});

test("an export of somebody who has nothing yet comes back too", () => {
  const empty = {
    settings: DEFAULTS,
    model: EMPTY_MODEL,
    history: [],
    custom: NO_CUSTOM,
    weeks: [],
  };
  expect(importProfile(exportProfile(empty))).toEqual(empty);
});

test("what older versions did not export yet is left open, not emptied", () => {
  const first = { settings: DEFAULTS, model: EMPTY_MODEL, history: [run(1)] };
  const fettle = { app: "fettle", version: 1, ...first };
  expect(importProfile(JSON.stringify(fettle))).toStrictEqual(first);
  const custom = { text: "One two three.", at: 1 };
  expect(importProfile(JSON.stringify({ ...fettle, custom }))).toStrictEqual({ ...first, custom });
});

test("files that are not ours are refused", () => {
  for (const text of [
    "",
    "nope",
    "null",
    "[]",
    "{}",
    '{"app":"typemaxx","version":9}',
    '{"app":"other","version":1}',
  ]) {
    expect(importProfile(text)).toBeUndefined();
  }
});

describe("a file that would lose something is refused as a whole", () => {
  const stat = { seen: 9, missRate: 0.1, pace: 180, startPace: 200 };
  const whole = {
    app: "typemaxx",
    version: 1,
    settings: DEFAULTS,
    model: { version: 1, grams: { th: stat } },
    history: [run(1), run(2)],
    custom: { text: "One two three.", at: 1 },
    weeks: [{ when: 5, over: { th: 142 } }],
  };
  const grams = (th: unknown) => ({ model: { version: 1, grams: { th } } });

  test("the file these are made from is fine, in any order", () => {
    expect(importProfile(JSON.stringify(whole))).toBeDefined();
    const turned = (v: unknown): unknown =>
      typeof v !== "object" || v === null || Array.isArray(v)
        ? v
        : Object.fromEntries(
            Object.entries(v)
              .reverse()
              .map(([k, part]) => [k, turned(part)]),
          );
    expect(importProfile(JSON.stringify(turned(whole)))).toBeDefined();
  });

  test.each<[string, object]>([
    ["no settings", { settings: undefined }],
    ["settings that are none", { settings: null }],
    ["settings in a list", { settings: [] }],
    ["no weak spots", { model: undefined }],
    ["weak spots that are none", { model: 5 }],
    ["weak spots of a newer version", { model: { version: 2, grams: {} } }],
    ["a weak spot that is broken", grams({ ...stat, pace: "180" })],
    ["a weak spot whose first pace is broken", grams({ ...stat, startPace: -1 })],
    ["no runs", { history: undefined }],
    ["runs that are no list", { history: {} }],
    ["runs under names", { history: { a: 1 } }],
    ["a run that is broken", { history: [run(1), { ...run(2), wpm: null }] }],
    ["a run whose push is broken", { history: [{ ...run(1), push: { goal: 62 } }] }],
    ["a run that says more than can be read", { history: [{ ...run(1), mood: "calm" }] }],
    ["more runs than are kept", { history: Array.from({ length: 10_001 }, () => run(1)) }],
    ["a text that is none", { custom: null }],
    ["a text that is a number", { custom: { text: 5, at: 0 } }],
    ["a text that would lose a letter", { custom: { text: "One \u2192 two.", at: 0 } }],
    ["a text that says more than can be read", { custom: { text: "One two.", at: 0, by: "me" } }],
    ["weeks that are none", { weeks: null }],
    ["weeks that are no list", { weeks: {} }],
    ["a week that is broken", { weeks: [{ when: 5, over: { th: 142 } }, { when: 6 }] }],
    ["a week with a broken number", { weeks: [{ when: 5, over: { th: "142" } }] }],
    ["a part nobody knows", { friends: [] }],
  ])("%s", (_what, change) => {
    expect(importProfile(JSON.stringify({ ...whole, ...change }))).toBeUndefined();
  });

  test.each([
    [1, 1],
    [5, 0],
  ])(
    "but a text with two spaces in a row, as exported up to 0.10.2, is fine at word %i",
    (at, now) => {
      const custom = { text: "alpha -  - beta", at };
      expect(importProfile(JSON.stringify({ ...whole, custom }))?.custom).toEqual({
        text: "alpha - - beta",
        at: now,
      });
    },
  );

  test("but options it does not know fall back", () => {
    const settings = { ...DEFAULTS, theme: "gone", count: 10, rhythm: "slow" };
    expect(importProfile(JSON.stringify({ ...whole, settings }))?.settings).toEqual({
      ...DEFAULTS,
      count: 10,
    });
  });
});

test("broken runs are dropped and the good ones kept", () => {
  expect(
    parseHistory([run(1), null, { ...run(2), wpm: "80" }, { ...run(3), accuracy: 7 }]),
  ).toEqual([run(1)]);
  expect(parseHistory({ length: 3 })).toEqual([]);
});

test("a run needs a date that is one, but it may be a wrong one", () => {
  expect(parseHistory([run(4e12), run(1e16)])).toEqual([run(4e12)]);
});

test("how a push went is kept, and dropped alone when it is broken", () => {
  const push = { goal: 62, reached: true };
  expect(parseHistory([{ ...run(1), push }])).toEqual([{ ...run(1), push }]);
  for (const broken of [null, 62, { goal: "62", reached: true }, { goal: 62 }]) {
    expect(parseHistory([{ ...run(1), push: broken }])).toEqual([run(1)]);
  }
});

test("how a run with hidden letters went is kept, and dropped alone when it is broken", () => {
  const ahead = { hidden: 3, peeked: 0.1 };
  expect(parseHistory([{ ...run(1), ahead, starts: 1.4 }])).toEqual([
    { ...run(1), ahead, starts: 1.4 },
  ]);
  for (const broken of [null, 3, { hidden: "3", peeked: 0 }, { hidden: 3, peeked: 7 }]) {
    expect(parseHistory([{ ...run(1), ahead: broken, starts: "x" }])).toEqual([run(1)]);
  }
});

test("history forgets its oldest runs, not its newest", () => {
  const full = Array.from({ length: 10_000 }, (_, i) => run(i));
  const kept = keepRun(full, run(99_999));
  expect(kept).toHaveLength(10_000);
  expect(kept.at(-1)?.when).toBe(99_999);
  expect(kept[0]?.when).toBe(1);
});
