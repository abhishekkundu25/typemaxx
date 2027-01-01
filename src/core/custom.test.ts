import { describe, expect, test } from "vitest";
import {
  CUSTOM_LIMIT,
  type CustomText,
  clean,
  NO_CUSTOM,
  type Passage,
  parseCustom,
  passage,
  wordsOf,
} from "./custom.ts";
import { createSession } from "./session.ts";

const PROSE =
  "The lamp went out. Nobody moved for a while, because nobody knew where the door was. Then " +
  'someone laughed. "Well," said the oldest of them, "that is that." She stood up, found the wall ' +
  "with one hand and walked along it until it stopped being a wall. Cold air came in. It smelled of " +
  "rain and of the river. One by one they followed her out, and the last of them closed the door. ";
const CODE = `
  export function clamp(value: number, low: number, high: number): number {
    if (low > high) throw new RangeError(\`bad range \${low}..\${high}\`);
    return Math.min(Math.max(value, low), high);
  }
`;

const custom = (text: string, at = 0): CustomText => ({ text: clean(text).text, at });

/** A repeatable stream of 0 ≤ n < 1. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

describe("cleaning", () => {
  test.each([
    [
      "white space of any kind is one space",
      " a\t b\r\n\r\n  c\u00a0d\u3000e\u2028f ",
      "a b c d e f",
    ],
    [
      "curly quotes",
      "\u201cIt\u2019s \u2018fine\u2019\u201d \u201eja\u201c \u00aboui\u00bb",
      '"It\'s \'fine\'" "ja" "oui"',
    ],
    ["primes", "6\u2032 2\u2033", "6' 2\""],
    ["a long dash between words", "one\u2014two \u2014 three", "one - two - three"],
    [
      "a long dash at a quote",
      "\u201cWait\u2014\u201d \u201c\u2014and then?\u201d",
      '"Wait -" "- and then?"',
    ],
    ["shorter dashes", "1914\u201318, well\u2011known, \u22125", "1914-18, well-known, -5"],
    ["an ellipsis", "well\u2026", "well..."],
    ["bullets", "\u2022 milk\n\u2022 eggs", "- milk - eggs"],
    [
      "accents, composed",
      "cafe\u0301 nai\u0308ve Zu\u0308rich",
      "caf\u00e9 na\u00efve Z\u00fcrich",
    ],
    ["letters joined by a PDF", "\ufb01nd the \ufb02oor", "find the floor"],
    ["letters styled for a post", "\u{1d5e7}\u{1d5f5}\u{1d5f6}\u{1d600} works", "This works"],
    [
      "European keyboards",
      "\u00bfQu\u00e9? 5 \u20ac \u00a712 20 \u00b0C",
      "\u00bfQu\u00e9? 5 \u20ac \u00a712 20 \u00b0C",
    ],
    [
      "Cyrillic",
      "\u041f\u0440\u0438\u0432\u0435\u0442, \u043c\u0438\u0440!",
      "\u041f\u0440\u0438\u0432\u0435\u0442, \u043c\u0438\u0440!",
    ],
    [
      "vowel signs that have their own keys",
      "\u0939\u093f\u0928\u094d\u0926\u0940",
      "\u0939\u093f\u0928\u094d\u0926\u0940",
    ],
    ["nothing", " \n ", ""],
  ])("%s", (_, raw, text) => {
    expect(clean(raw)).toEqual({ text, emoji: 0, rare: 0, invisible: 0, cut: false });
  });

  test("code keeps every character and loses only its layout", () => {
    const code = `if (a[i] !== "x" && b--) {\n\treturn \`\${a}\` ... /* -- */ ~c ^ d | e; # $HOME @x\n}`;
    expect(clean(code).text).toBe(
      `if (a[i] !== "x" && b--) { return \`\${a}\` ... /* -- */ ~c ^ d | e; # $HOME @x }`,
    );
  });

  test.each([
    [
      "emoji count as the pictures they are",
      "hi \u{1F44B}\u{1F3FD} \u{1F468}\u200D\u{1F469}\u200D\u{1F467} \u2764\uFE0F \u{1F1F3}\u{1F1F4} 1\uFE0F\u20E3 there",
      "hi there",
      { emoji: 5 },
    ],
    ["a symbol between two long dashes", "a\u2014\u2192\u2014b", "a - - b", { rare: 1 }],
    ["an emoji in a word", "nice\u{1F44D}.", "nice.", { emoji: 1 }],
    ["symbols without a key", "a \u2192 b \u2502 \u2605", "a b", { rare: 3 }],
    ["characters of two units", "\u{10330}x \u{20000}", "x", { rare: 2 }],
    ["accents with no letter of their own", "x\u0304 = 1", "x = 1", { rare: 1 }],
    ["zero width and control", "\ufeffso\u00adft\u200b \u0007bell", "soft bell", { invisible: 4 }],
    ["half a character", "a\ud83d b", "a b", { rare: 1 }],
  ])("%s", (_, raw, text, dropped) => {
    expect(clean(raw)).toEqual({ text, emoji: 0, rare: 0, invisible: 0, cut: false, ...dropped });
  });

  test("a text at the limit is whole, and a longer one is cut at a word", () => {
    const full = `${"word ".repeat(CUSTOM_LIMIT / 5 - 1)}words`;
    expect(full).toHaveLength(CUSTOM_LIMIT);
    expect(clean(full)).toMatchObject({ text: full, cut: false });
    const over = clean(`${full}!`);
    expect(over.cut).toBe(true);
    expect(over.text).toBe(full.slice(0, -6));
  });

  test("white space does not count towards the limit", () => {
    const code = `one${" ".repeat(CUSTOM_LIMIT)}two`;
    expect(clean(code)).toMatchObject({ text: "one two", cut: false });
  });

  test("one word longer than the limit is cut inside", () => {
    const { text, cut } = clean("x".repeat(CUSTOM_LIMIT + 1));
    expect(text).toHaveLength(CUSTOM_LIMIT);
    expect(cut).toBe(true);
  });

  test("whatever comes in, a session can ask for all of it, and cleaning again changes nothing", () => {
    const random = seeded(7);
    const code = () => Math.floor(random() * (random() < 0.5 ? 0x3000 : 0x20000));
    for (let round = 0; round < 300; round++) {
      const raw = Array.from({ length: 80 }, () => String.fromCodePoint(code())).join("");
      const { text } = clean(raw);
      expect(text).not.toMatch(/^\s|\s\s|\s$|[\t\n\u2013-\u2015\u2018-\u201f\u2026]/);
      expect([...text]).toHaveLength(text.length);
      expect(clean(text)).toEqual({ text, emoji: 0, rare: 0, invisible: 0, cut: false });
    }
  });
});

describe("what was stored", () => {
  test("comes back as it was, place included", () => {
    const kept = custom(PROSE, 12);
    expect(parseCustom(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });

  test.each([
    null,
    undefined,
    7,
    "text",
    [],
    {},
    { text: 5, at: 1 },
    { text: "", at: 3 },
    { text: "\u{1F44B}", at: 0 },
  ])("%j is no text", (raw) => {
    expect(parseCustom(raw)).toEqual(NO_CUSTOM);
  });

  test.each([-1, 1.5, 3, 1e9, Number.NaN, "1", null, undefined])(
    "a place of %j starts at the beginning",
    (at) => {
      expect(parseCustom({ text: "one two three", at })).toEqual({ text: "one two three", at: 0 });
    },
  );

  test("a text that did not come from here is cleaned like a paste", () => {
    expect(parseCustom({ text: "\u201cone\u201d\n\ntwo \u{1F44B}", at: 1 })).toEqual({
      text: '"one" two',
      at: 1,
    });
  });
});

/** Types through a text from the start, a passage at a time, until it is back at the start. */
function walk(text: string, count: number): Passage[] {
  const passages: Passage[] = [];
  let at = 0;
  do {
    const next = passage({ text, at }, count);
    passages.push(next);
    at = next.next;
  } while (at !== 0 && passages.length < 60_000);
  return passages;
}

describe("passages", () => {
  test.each([
    ["prose", PROSE.repeat(9)],
    ["code", CODE.repeat(12)],
    ["one long word", "x".repeat(400)],
    ["a text shorter than a passage", "Only this."],
    ["single letters", "a ".repeat(333)],
  ])("%s: every word once, numbered in order, none too long or a stump", (_, raw) => {
    const { text } = clean(raw);
    for (const count of [10, 25, 50, 100]) {
      const passages = walk(text, count);
      expect(passages.flatMap((p) => p.text.words)).toEqual(wordsOf(text));
      expect(passages.map((p) => p.part)).toEqual(passages.map((_, i) => i + 1));
      expect(passages.every((p) => p.of === passages.length)).toBe(true);
      const sizes = passages.map((p) => p.text.words.length);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(count * 1.25);
      expect(Math.min(...sizes.slice(0, -1), count)).toBeGreaterThanOrEqual(count * 0.75);
      if (sizes.length > 1) expect(sizes.at(-1)).toBeGreaterThanOrEqual(count * 0.45);
    }
  });

  test("a passage ends at the sentence end nearest to its length", () => {
    const { text } = clean(PROSE);
    const [first, second] = walk(text, 25);
    expect(first?.text.words.at(-1)).toBe('that."');
    expect(second?.text.words.at(-1)).toBe("in.");
  });

  test("a closing quote or bracket after the mark still ends the sentence", () => {
    const text = `${"a ".repeat(8)}end.") ${"b ".repeat(30)}`.trim();
    expect(passage({ text, at: 0 }, 10).text.words).toHaveLength(9);
  });

  test("without a sentence end the length decides", () => {
    expect(passage(custom("a ".repeat(200)), 25).text.words).toHaveLength(25);
  });

  test("another length in the middle keeps the place, and the numbering still adds up", () => {
    const text = clean((PROSE + CODE).repeat(8)).text;
    const total = wordsOf(text).length;
    for (const count of [10, 25, 50, 100]) {
      const whole = passage({ text, at: 0 }, count).of;
      for (let at = 1; at < total; at += 7) {
        const here = passage({ text, at }, count);
        expect(here.text.words[0]).toBe(wordsOf(text)[at]);
        expect(here.of).toBe(whole);
        expect(here.part).toBeGreaterThanOrEqual(1);
        expect(here.part).toBeLessThanOrEqual(whole);
        if (here.next === 0) expect(here.part).toBe(whole);
        else expect(passage({ text, at: here.next }, count).part).toBe(here.part + 1);
      }
    }
  });

  test("no text gives no words", () => {
    expect(passage(NO_CUSTOM, 25)).toEqual({
      text: { words: [], limit: { kind: "text" }, targets: [] },
      part: 0,
      of: 0,
      next: 0,
    });
  });

  test("a pasted text can be typed to its end", () => {
    const { words } = passage(
      custom("\u201cNa\u00efve\u201d \u2014 \u{1F44B} he said\u2026"),
      10,
    ).text;
    const session = createSession(words);
    [...words.join(" ")].forEach((key, i) => {
      session.type(key, i * 100);
    });
    expect(session.phase).toBe("done");
    expect(session.tally()).toMatchObject({ incorrect: 0, extra: 0, missed: 0 });
  });
});
