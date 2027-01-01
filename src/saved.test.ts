import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import pack from "../package.json" with { type: "json" };
import { NO_CUSTOM, parseCustom } from "./core/custom.ts";
import type { RunRecord } from "./core/types.ts";
import { EMPTY_MODEL, mergeModel, parseModel } from "./core/weakness.ts";
import { parseWeeks } from "./core/weeks.ts";
import { importProfile, keepRun, mergeHistory, parseHistory } from "./profile.ts";
import { DEFAULTS, mergeSettings, parseSettings, SCHEMA } from "./settings/schema.ts";

/**
 * What each version left in the browser of somebody who used all of it, recorded from the real
 * thing by scripts/record-saved.mjs. When a test here fails, visitors would lose that data: teach
 * the parser the old form. Do not change the samples.
 */
interface Saved {
  readonly options: Readonly<Record<string, readonly unknown[]>>;
  readonly storage: Readonly<Record<string, string>>;
  readonly file: string;
}
const DIR = new URL("../tests/saved/", import.meta.url);
const samples = new Map(
  readdirSync(DIR).map((name): [string, Saved] => [
    name.replace(".json", ""),
    JSON.parse(readFileSync(new URL(name, DIR), "utf8")),
  ]),
);
const now = `v${pack.version.replace(/\.0$/, "")}`;

test("this version has a sample, with every option it offers", () => {
  const offered = Object.fromEntries(
    Object.entries(SCHEMA).map(([k, s]) => [k, s.kind === "toggle" ? [true, false] : s.options]),
  );
  const help = `run: node scripts/record-saved.mjs, and add tests/saved/${now}.json`;
  expect(samples.get(now)?.options, help).toEqual(offered);
});

describe.each([...samples])("what %s saved", (_name, { options, storage, file }) => {
  const stored = (key: string) => JSON.parse(storage[`fettle:${key}`] ?? "null");

  test("every option it offered is still understood", () => {
    const lost = Object.entries(options).flatMap(([key, all]) =>
      all.filter((o) => (parseSettings({ [key]: o }) as Record<string, unknown>)[key] !== o),
    );
    expect(lost).toEqual([]);
  });

  test("the settings, runs, weak spots, custom text and weeks are all kept", () => {
    expect(parseSettings(stored("settings"))).toEqual({ ...DEFAULTS, ...stored("settings") });
    expect(stored("history").length).toBeGreaterThan(3);
    expect(parseHistory(stored("history"))).toEqual(stored("history"));
    expect(Object.keys(stored("model").grams).length).toBeGreaterThan(100);
    expect(parseModel(stored("model"))).toEqual(stored("model"));
    expect(parseCustom(stored("custom"))).toEqual(stored("custom") ?? NO_CUSTOM);
    expect(parseWeeks(stored("weeks"))).toEqual(stored("weeks") ?? []);
  });

  test("its export file imports to the same, and says nothing about what it did not have", () => {
    expect(importProfile(file)).toStrictEqual({
      settings: parseSettings(stored("settings")),
      model: stored("model"),
      history: stored("history"),
      ...("fettle:custom" in storage && { custom: stored("custom") }),
      ...("fettle:weeks" in storage && { weeks: stored("weeks") }),
    });
  });
});

describe("what a newer version saved, in a tab still open on this one", () => {
  const [run] = parseHistory(JSON.parse(samples.get(now)?.storage["fettle:history"] ?? "[]"));
  const add = (stored: unknown[], to: readonly RunRecord[]) =>
    run && mergeHistory(stored, to, keepRun(to, run));

  test("a changed setting leaves unknown ones and unknown options alone", () => {
    const stored = { ...DEFAULTS, mode: "zen", rhythm: "slow", theme: "moss" };
    const read = parseSettings(stored);
    expect(mergeSettings(stored, read, { ...read, sound: "creamy" })).toEqual({
      ...stored,
      sound: "creamy",
    });
    expect(mergeSettings(stored, read, { ...read, mode: "quote" })).toMatchObject({
      mode: "quote",
      rhythm: "slow",
    });
    expect(mergeSettings(stored, read, DEFAULTS)).toBe(DEFAULTS);
    expect(mergeSettings(null, DEFAULTS, read)).toBe(read);
  });

  test("a finished run is added to runs it cannot read, and an import replaces them", () => {
    const stored = [{ ...run, mood: "calm" }, { from: "the future" }];
    const read = parseHistory(stored);
    expect(add(stored, read)).toEqual([...stored, run]);
    expect(add([stored[1]], [])).toEqual([stored[1], run]);
    const imported = parseHistory([run, run, run]);
    expect(mergeHistory(stored, read, imported)).toBe(imported);
    expect(mergeHistory(stored, read, [])).toEqual([]);
  });

  test("history does not outgrow its limit", () => {
    const full = parseHistory(Array.from({ length: 10_000 }, () => run));
    expect(add([...full], full)).toHaveLength(10_000);
  });

  test("weak spots in a later form are not overwritten, only erased", () => {
    const later = { version: 2, letters: {} };
    const learned = parseModel(JSON.parse(samples.get(now)?.storage["fettle:model"] ?? "null"));
    expect(mergeModel(later, EMPTY_MODEL, learned)).toBe(later);
    expect(mergeModel(later, learned, EMPTY_MODEL)).toBe(EMPTY_MODEL);
    expect(mergeModel(learned, EMPTY_MODEL, learned)).toBe(learned);
  });
});
