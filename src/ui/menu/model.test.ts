import { expect, test } from "vitest";
import { DEFAULTS, type SettingKey, type Settings } from "../../settings/schema.ts";
import {
  actionRows,
  applies,
  choose,
  closest,
  elsewhere,
  modesFor,
  type Row,
  search,
  settingRows,
  step,
} from "./model.ts";

const run = (): void => {};
const ACTIONS = actionRows([
  { id: "practise", label: "practise weak spots", keywords: "train drill", run },
  { id: "weak", label: "weak spots", keywords: "ngram bigram", run },
  { id: "restart", label: "restart", run },
]);
const inMode = (mode: Settings["mode"]): Row[] => [
  ...settingRows({ ...DEFAULTS, mode }).filter((row) => applies(row.id, mode)),
  ...ACTIONS,
];

/** Where a query lands, as "row" or "row: option". */
function landing(query: string, rows: readonly Row[] = inMode("time")): string | undefined {
  const hit = closest(search(rows, query));
  if (!hit) return undefined;
  const option = hit.options[0];
  return hit.row.kind === "setting" && option !== undefined
    ? `${hit.row.id}: ${hit.row.options[option]}`
    : hit.row.id;
}

test.each([
  ["nord", "theme: nord"],
  ["1k", "words: english 1k"],
  ["60", "seconds: 60"],
  ["thock", "sound: thock"],
  ["creamy", "sound: creamy"],
  ["rose pine", "theme: rose pine"],
  ["theme nord", "theme: nord"],
  ["punct on", "punctuation: on"],
  ["  NORD ", "theme: nord"],
  ["adapt", "mode: adapt"],
  ["10k", "words: english 10k"],
  ["push", "mode: push"],
  ["custom", "mode: custom"],
])("%s lands on the option %s", (query, expected) => {
  expect(landing(query)).toBe(expected);
});

test.each([
  ["punct", "punctuation"],
  ["time", "seconds"],
  ["caret", "caret"],
  ["keyboard", "keyboard"],
  ["restart", "restart"],
  ["weak spots", "weak"],
  ["bigram", "weak"],
  ["train", "practise"],
])("%s lands on the row %s", (query, expected) => {
  expect(landing(query)).toBe(expected);
});

test.each([
  ["words", "adapt", "mode: words"],
  ["words", "time", "mode: words"],
  ["time", "words", "mode: time"],
  ["words", "words", "count"],
  ["time", "time", "seconds"],
] as const)("%s in %s mode lands on %s", (query, mode, expected) => {
  expect(landing(query, inMode(mode))).toBe(expected);
});

test("a query finds every option it fits", () => {
  const [hit] = search(inMode("time"), "mono");
  expect(hit?.row.id).toBe("font");
  expect(hit?.options).toHaveLength(4);
});

test("nothing typed and nothing found are both empty", () => {
  expect(search(inMode("time"), "  ")).toEqual([]);
  expect(search(inMode("time"), "zzz")).toEqual([]);
  expect(landing("nord zzz")).toBeUndefined();
});

test("each mode shows only the settings it reads", () => {
  const shown = (mode: Settings["mode"]): SettingKey[] =>
    (["seconds", "count", "quoteLength", "words", "punctuation"] as const).filter((key) =>
      applies(key, mode),
    );
  expect(shown("time")).toEqual(["seconds", "words", "punctuation"]);
  expect(shown("words")).toEqual(["count", "words", "punctuation"]);
  expect(shown("quote")).toEqual(["quoteLength"]);
  expect(shown("adapt")).toEqual(["count", "words", "punctuation"]);
  expect(shown("push")).toEqual(["count", "words", "punctuation"]);
  expect(shown("custom")).toEqual(["count"]);
  expect(shown("ahead")).toEqual(["quoteLength"]);
  expect(landing("auto", inMode("ahead"))).toBe("hidden: auto");
  expect(landing("hidden", inMode("ahead"))).toBe("hidden");
  expect(modesFor("hidden")).toBe("ahead");
  expect(modesFor("hide")).toBe("time, words, quote or custom");
  expect(landing("60", inMode("words"))).toBeUndefined();
  expect(modesFor("seconds")).toBe("time");
  expect(modesFor("words")).toBe("time, words, adapt or push");
});

test.each([
  ["hidden", "adapt", "time, words, quote, ahead or custom"],
  ["hidden 3", "push", "time, words, quote, ahead or custom"],
  ["auto", "push", "time, words, quote, ahead or custom"],
  // Ahead mode cannot switch them off.
  ["hidden off", "adapt", "time, words, quote or custom"],
  ["60", "quote", "time"],
  ["quote length", "adapt", "quote or ahead"],
  ["zzz", "adapt", undefined],
] as const)("%s, asked for in %s mode, is in %s", (query, mode, expected) => {
  expect(elsewhere(query, { ...DEFAULTS, mode })).toBe(expected);
});

test("stepping goes round at both ends", () => {
  expect(step([0, 1, 2], 0, 1)).toBe(1);
  expect(step([0, 1, 2], 2, 1)).toBe(0);
  expect(step([0, 1, 2], 0, -1)).toBe(2);
});

test("stepping through matches skips what does not match", () => {
  expect(step([3, 7], 3, 1)).toBe(7);
  expect(step([3, 7], 5, 1)).toBe(3);
  expect(step([3, 7], 5, -1)).toBe(7);
  expect(step([], 5, 1)).toBe(5);
});

test("choosing gives settings of the right type", () => {
  expect(choose(DEFAULTS, "seconds", 2).seconds).toBe(60);
  expect(choose(DEFAULTS, "punctuation", 1).punctuation).toBe(true);
  expect(choose(DEFAULTS, "theme", 10).theme).toBe("nord");
  expect(choose(DEFAULTS, "seconds", 99)).toBe(DEFAULTS);
});

test("a row knows which option is in force", () => {
  const rows = settingRows({ ...DEFAULTS, numbers: true, seconds: 120 });
  const current = (id: SettingKey): string | undefined => {
    const row = rows.find((r) => r.id === id);
    return row?.options[row.current];
  };
  expect(current("numbers")).toBe("on");
  expect(current("seconds")).toBe("120");
});
