import { expect, test } from "vitest";
import { clean } from "../../core/custom.ts";
import { amount, lossWords } from "./wording.ts";

test.each([
  ["nothing \u2014 lost", ""],
  ["\u{1F389}", "Left out: 1 emoji."],
  ["\u{1F389} \u{1F389} \u{1F389}", "Left out: 3 emoji."],
  ["a \u2192 b", "Left out: 1 character no keyboard has."],
  [
    "\u{1F389} \u2192 \u2605 \u200b",
    "Left out: 1 emoji, 2 characters no keyboard has and 1 invisible character.",
  ],
  [`\u{1F389} ${"word ".repeat(11_000)}`, "Left out: 1 emoji. Cut at 50,000 characters."],
])("%.20s", (raw, words) => {
  expect(lossWords(clean(raw), false)).toBe(words);
});

test("a full field says so, unless the cut already does", () => {
  expect(lossWords(clean("short"), true)).toBe("The field is full, so the end may be missing.");
  expect(lossWords(clean("word ".repeat(11_000)), true)).toBe("Cut at 50,000 characters.");
});

test("amounts read as numbers do", () => {
  expect(amount(1, "word")).toBe("1 word");
  expect(amount(12_480, "word")).toBe("12,480 words");
});
