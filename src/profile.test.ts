import { expect, test } from "vitest";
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

test("an export from fettle, before custom texts, still imports", () => {
  const old = { app: "fettle", version: 1, settings: DEFAULTS, model: EMPTY_MODEL, history: [] };
  expect(importProfile(JSON.stringify(old))?.custom).toEqual(NO_CUSTOM);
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
