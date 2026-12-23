import { expect, test } from "vitest";
import { DEFAULTS, parseSettings } from "./schema.ts";
import { createStore } from "./store.ts";

test("nothing stored gives the defaults", () => {
  expect(parseSettings(null)).toEqual(DEFAULTS);
  expect(parseSettings("junk")).toEqual(DEFAULTS);
});

test("good values survive, bad ones fall back, unknown keys are dropped", () => {
  const got = parseSettings({ mode: "adapt", seconds: 31, punctuation: "yes", evil: 1 });
  expect(got).toEqual({ ...DEFAULTS, mode: "adapt" });
});

test("a store tells its watchers about real changes only", () => {
  const s = createStore(1);
  const seen: number[][] = [];
  const stop = s.watch((next, prev) => seen.push([next, prev]));
  s.set(1);
  s.set(2);
  stop();
  s.set(3);
  expect(seen).toEqual([[2, 1]]);
});
