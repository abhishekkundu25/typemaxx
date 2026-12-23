import { describe, expect, test } from "vitest";
import { DEFAULTS, SCHEMA, type Settings } from "../settings/schema.ts";
import { WORDS } from "./text.fixture.ts";
import { createDrill, createText, type Library, type Turn } from "./text.ts";
import { type GramStat, gram, ms, type TestText, type WeaknessModel } from "./types.ts";
import { seeded } from "./weakness.fixture.ts";
import { EMPTY_MODEL } from "./weakness.ts";

const CODE = [
  ..."const let function return async await import export default class extends new this null".split(
    " ",
  ),
  ..."undefined true false typeof map filter reduce forEach push slice Promise console.log".split(
    " ",
  ),
];
const QUOTES = [
  { text: "Brevity is the soul of wit.", source: "Hamlet, William Shakespeare" },
  { text: "It was a dark night and ".repeat(8).trim(), source: "Medium" },
  { text: "It was the best of times and ".repeat(15).trim(), source: "Long" },
];
const LIBRARY: Library = { words: WORDS.slice(0, 200), vocabulary: WORDS, quotes: QUOTES };
const CODE_LIBRARY: Library = { ...LIBRARY, words: CODE };

const settings = (over: Partial<Settings>): Settings => ({ ...DEFAULTS, ...over });
const ADAPT = settings({ mode: "adapt", count: 50 });
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

const stat = (pace: number, missRate = 0, seen = 20): GramStat => ({
  seen,
  missRate,
  pace: ms(pace),
});
/** Every letter typical at 200 ms, apart from the given grams. */
const modelWith = (grams: Record<string, GramStat>): WeaknessModel => ({
  version: 1,
  grams: {
    ...Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].map((c) => [c, stat(200)])),
    ...Object.fromEntries(
      ["is", "wo", "an", "ma", "to", "at", "li", "re", "st", "en", "or", "al"].map((c) => [
        c,
        stat(200),
      ]),
    ),
    ...Object.fromEntries(["wor", "and", "man", "lin", "sta"].map((c) => [c, stat(400)])),
    ...grams,
  },
});
const WEAK = modelWith({
  ou: stat(420),
  ec: stat(360),
  ing: stat(400, 0.5),
  ck: stat(300),
  pl: stat(330),
  v: stat(290),
  ev: stat(285),
  iv: stat(285),
  wh: stat(280),
});

const holds = (word: string, targets: readonly string[]) =>
  targets.some((t) => word.toLowerCase().includes(t));
/** The words behind punctuation, compounds split. */
const bare = (words: readonly string[]) =>
  words.flatMap((w) => w.split("-")).map((w) => w.replace(/[^a-z0-9]/gi, "").toLowerCase());

function expectNoRepeats(words: readonly string[], within = 4) {
  for (const [i, word] of words.entries()) {
    expect(words.slice(Math.max(0, i - within), i), `"${word}" at ${i}`).not.toContain(word);
  }
}
/** The first words and three more batches, as one run. */
const longRun = (text: TestText) => [
  ...text.words,
  ...[1, 2, 3].flatMap(() => [...(text.more?.() ?? [])]),
];

describe("plain texts", () => {
  test.each(SCHEMA.count.options)("words mode gives exactly %i words from the list", (count) => {
    const text = createText(settings({ mode: "words", count }), LIBRARY, WEAK, seeded(1));
    expect(text.words).toHaveLength(count);
    expect(text.limit).toEqual({ kind: "text" });
    expect(text.more).toBeUndefined();
    expect(text.targets).toEqual([]);
    for (const word of text.words) expect(LIBRARY.words).toContain(word);
  });

  test("time mode gives a first screen, a clock and more words that keep the no-repeat window", () => {
    for (const seed of SEEDS) {
      const text = createText(settings({ seconds: 60 }), LIBRARY, WEAK, seeded(seed));
      expect(text.words).toHaveLength(60);
      expect(text.limit).toEqual({ kind: "clock", ms: 60_000 });
      const words = longRun(text);
      expect(words).toHaveLength(240);
      expectNoRepeats(words);
    }
  });

  test("the same seed gives the same text, another seed another", () => {
    const make = (seed: number) =>
      createText(settings({ punctuation: true, numbers: true }), LIBRARY, WEAK, seeded(seed));
    expect(longRun(make(4))).toEqual(longRun(make(4)));
    expect(make(4).words).not.toEqual(make(5).words);
  });

  test("a list shorter than the window still gives a full text", () => {
    const tiny: Library = { words: ["the", "of", "and"], vocabulary: ["the"], quotes: [] };
    for (const mode of SCHEMA.mode.options) {
      const { words } = createText(settings({ mode }), tiny, WEAK, seeded(1));
      expect(words.length).toBeGreaterThanOrEqual(25);
      expectNoRepeats(words, 1);
    }
  });

  test("numbers come now and then, never two in a row", () => {
    const text = createText(settings({ numbers: true }), LIBRARY, WEAK, seeded(2));
    const words = longRun(text);
    const numbers = words.filter((w) => /^(0|[1-9]\d{0,3})$/.test(w));
    expect(numbers.length / words.length).toBeGreaterThan(0.04);
    expect(numbers.length / words.length).toBeLessThan(0.18);
    expect(words.filter((w) => /\d/.test(w))).toEqual(numbers);
    expect(words.join(" ")).not.toMatch(/\d \d/);
  });
});

describe("punctuation in English", () => {
  const prose = settings({ punctuation: true, numbers: true });

  test("every sentence starts with a capital and nothing else but I has one", () => {
    for (const seed of SEEDS) {
      const words = longRun(createText(prose, LIBRARY, WEAK, seeded(seed)));
      let start = true;
      for (const word of words) {
        if (start) expect(word).toMatch(/^"?[A-Z]/);
        else expect(word).toMatch(/^("?[a-z\d]|"?I\b)/);
        start = /[.?!]"?$/.test(word);
      }
    }
  });

  test("a text that ends, ends its sentence, and no sentence is a stump", () => {
    for (const seed of SEEDS) {
      for (const count of SCHEMA.count.options) {
        const { words } = createText(
          { ...prose, mode: "words", count },
          LIBRARY,
          WEAK,
          seeded(seed),
        );
        expect(words).toHaveLength(count);
        expect(words.at(-1)).toMatch(/[.?!]"?$/);
        for (const sentence of words.join(" ").split(/(?<=[.?!]"?) (?=")?/)) {
          expect(sentence.split(" ").length, sentence).toBeGreaterThanOrEqual(4);
        }
      }
    }
  });

  test("commas, quotes, hyphens and semicolons all come up, and quotes close", () => {
    const words = SEEDS.flatMap((seed) => {
      const run = createText({ ...prose, mode: "words", count: 100 }, LIBRARY, WEAK, seeded(seed));
      expect((run.words.join("").match(/"/g) ?? []).length % 2).toBe(0);
      return run.words;
    });
    const share = (pattern: RegExp) => words.filter((w) => pattern.test(w)).length / words.length;
    expect(share(/,"?$/)).toBeGreaterThan(0.04);
    expect(share(/,"?$/)).toBeLessThan(0.15);
    for (const rare of [/^"/, /^\W*\w+-\w+/, /;$/]) {
      expect(share(rare)).toBeGreaterThan(0.005);
      expect(share(rare)).toBeLessThan(0.08);
    }
  });
});

describe("punctuation in code lists", () => {
  test.each(["javascript", "python", "rust"] as const)(
    "%s gets brackets and operators",
    (words) => {
      const run = settings({ words, punctuation: true });
      const all = SEEDS.flatMap((seed) =>
        longRun(createText(run, CODE_LIBRARY, WEAK, seeded(seed))),
      );
      const text = all.join(" ");
      expect(text).toMatch(/\w\(\)/);
      expect(text).toMatch(/ [=+\-<>]+ /);
      expect(text).toMatch(words === "python" ? /:/ : /;/);
      expect(text).not.toMatch(/ [^\w\s]+ [^\w\s]+ /);
      expect(text).not.toMatch(/\w[.?]( |$)/);
      const named = (w: string) => CODE.some((name) => w.startsWith(name));
      expect(all.some((w) => /^[A-Z]/.test(w) && !named(w))).toBe(false);
      for (const pair of ["()", "[]", "{}"]) {
        expect(text.split(pair.charAt(0)).length).toBe(text.split(pair.charAt(1)).length);
      }
    },
  );
});

describe("quotes", () => {
  test.each([
    ["short", "Hamlet, William Shakespeare"],
    ["medium", "Medium"],
    ["long", "Long"],
  ] as const)("a %s quote comes with its words and source", (quoteLength, source) => {
    const text = createText(settings({ mode: "quote", quoteLength }), LIBRARY, WEAK, seeded(1));
    expect(text.source).toBe(source);
    expect(text.words.join(" ")).toBe(QUOTES.find((q) => q.source === source)?.text);
    expect(text.limit).toEqual({ kind: "text" });
  });

  test("punctuation and numbers leave a quote alone", () => {
    const plain = settings({ mode: "quote", quoteLength: "short" });
    const both = { ...plain, punctuation: true, numbers: true };
    expect(createText(both, LIBRARY, WEAK, seeded(1))).toEqual(
      createText(plain, LIBRARY, WEAK, seeded(1)),
    );
  });
});

const variants = [false, true].flatMap((punctuation) =>
  [false, true].map((numbers) => ({ punctuation, numbers })),
);

describe("adapt", () => {
  test.each(variants)("70%% of words hold a target and each target appears, %o", (over) => {
    for (const library of [LIBRARY, CODE_LIBRARY]) {
      const words = library === LIBRARY ? "english" : "javascript";
      for (const seed of SEEDS) {
        for (const count of SCHEMA.count.options) {
          const run = createText({ ...ADAPT, ...over, words, count }, library, WEAK, seeded(seed));
          expect(run.words).toHaveLength(count);
          expect(run.targets).toHaveLength(6);
          const held = run.words.filter((w) => holds(w, run.targets));
          expect(held.length / count).toBeGreaterThanOrEqual(0.7);
          for (const target of run.targets) {
            expect(
              run.words.some((w) => holds(w, [target])),
              target,
            ).toBe(true);
          }
        }
      }
    }
  });

  test("no word comes twice within four", () => {
    for (const seed of SEEDS) {
      const run = { ...ADAPT, count: 100 } as const;
      expectNoRepeats(createText(run, LIBRARY, WEAK, seeded(seed)).words);
      const { words } = createText({ ...run, punctuation: true }, LIBRARY, WEAK, seeded(seed));
      expectNoRepeats(bare(words));
    }
  });

  test("hotter targets get more turns", () => {
    const words = SEEDS.flatMap((s) => createText(ADAPT, LIBRARY, WEAK, seeded(s)).words);
    const turns = (g: string) => words.filter((w) => w.includes(g)).length;
    expect(turns("ing")).toBeGreaterThan(turns("ou"));
    expect(turns("ou")).toBeGreaterThan(turns("ec"));
    expect(turns("ec")).toBeGreaterThan(turns("ck"));
    expect(turns("ing")).toBeGreaterThan(2 * turns("ck"));
  });

  test("common words come more often than rare ones", () => {
    const words = SEEDS.flatMap((s) => createText(ADAPT, LIBRARY, WEAK, seeded(s)).words);
    const place = (w: string) => WORDS.indexOf(w);
    const withOu = words.filter((w) => w.includes("ou")).map(place);
    const every = WORDS.filter((w) => w.includes("ou")).map(place);
    const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
    expect(mean(withOu)).toBeLessThan(mean(every) * 0.75);
  });

  test("targets come most costly in English first, at most six, and only grams that words hold", () => {
    const model = modelWith({
      qz: stat(900, 0.8),
      "()": stat(900, 0.8),
      7: stat(900, 0.8),
      ...WEAK.grams,
      sh: stat(260),
    });
    const { targets } = createText(ADAPT, LIBRARY, model, seeded(1));
    expect(targets).toEqual(["ing", "ou", "v", "ec", "pl", "ck"]);
  });

  test("grams that travel together share a slot", () => {
    const targets = (grams: Record<string, GramStat>) =>
      createText(ADAPT, LIBRARY, modelWith(grams), seeded(1)).targets;
    // The pair is slow wherever it comes, so the triples around it only inherit that.
    expect(
      targets({ th: stat(400, 0, 200), the: stat(620, 0, 90), oth: stat(610, 0, 30) }),
    ).toEqual(["th"]);
    // The triple is the trouble; the pair and letter inside it look bad only because of it.
    expect(
      targets({ ing: stat(400, 0.6, 60), ng: stat(200, 0.35, 80), g: stat(200, 0.2, 150) }),
    ).toEqual(["ing"]);
    // The letter is slow only after a t, however often it also starts a word.
    expect(
      targets({ th: stat(400, 0, 60), h: stat(330, 0, 150), sh: stat(200), ch: stat(205) }),
    ).toEqual(["th"]);
    // Slow after everything: the letter is the cause.
    expect(
      targets({ th: stat(330, 0, 60), h: stat(320, 0, 150), sh: stat(325), ch: stat(320) }),
    ).toEqual(["h"]);
    // Both are weak, and the pair mostly outside the triple. It is also the more common one.
    expect(targets({ our: stat(400, 0.6, 20), ou: stat(400, 0, 200) })).toEqual(["ou", "our"]);
  });

  test("with too little evidence it gives varied words from the list and no targets", () => {
    const young = { ou: stat(500, 0.5, 5), o: stat(200, 0, 40) };
    for (const model of [EMPTY_MODEL, { version: 1, grams: young } as const]) {
      const { words, targets } = createText(ADAPT, LIBRARY, model, seeded(1));
      expect(targets).toEqual([]);
      expect(words).toHaveLength(50);
      expect(new Set(words).size).toBeGreaterThan(35);
    }
  });
});

describe("what a text without targets is for", () => {
  const calm = modelWith({});
  const seenOften = (model: WeaknessModel): WeaknessModel => ({
    version: 1,
    grams: Object.fromEntries(
      Object.entries(model.grams).map(([k, s]) => [k, { ...s, seen: s.seen * 10 }]),
    ),
  });
  const make = (over: Partial<Settings>, model: WeaknessModel, turn?: Turn) =>
    createText(settings({ count: 50, ...over }), LIBRARY, model, seeded(7), turn);

  test("still learning, nothing stands out, an ordinary turn, or no note with targets", () => {
    expect(make({ mode: "adapt" }, EMPTY_MODEL).note).toBe("learning");
    expect(make({ mode: "adapt" }, calm).note).toBe("learning");
    expect(make({ mode: "adapt" }, seenOften(calm)).note).toBe("steady");
    expect(make({ mode: "adapt" }, WEAK, "ordinary").note).toBe("ordinary");
    const focus = make({ mode: "adapt" }, WEAK, "focus");
    expect(focus.targets).toHaveLength(6);
    expect(focus).not.toHaveProperty("note");
  });

  test.each(variants)("each of them is exactly the text of words mode, %o", (over) => {
    for (const model of [EMPTY_MODEL, seenOften(calm)]) {
      const words = make({ ...over, mode: "words" }, model);
      const { note, ...text } = make({ ...over, mode: "adapt" }, model);
      expect(text).toEqual(words);
    }
    const words = make({ ...over, mode: "words" }, WEAK);
    expect(make({ ...over, mode: "adapt" }, WEAK, "ordinary")).toEqual({
      ...words,
      note: "ordinary",
    });
  });

  test("push gives the text of words mode, and says when the turn is ordinary", () => {
    const words = make({ mode: "words" }, WEAK);
    expect(make({ mode: "push" }, WEAK)).toEqual(words);
    expect(make({ mode: "push" }, WEAK, "ordinary")).toEqual({ ...words, note: "ordinary" });
  });

  test.each(["time", "words", "quote", "custom"] as const)("%s has no turns", (mode) => {
    const [focus, ordinary] = (["focus", "ordinary"] as const).map((turn) => {
      const { more, ...text } = make({ mode }, WEAK, turn);
      return text;
    });
    expect(ordinary).toEqual(focus);
    expect(ordinary).not.toHaveProperty("note");
  });
});

describe("drill", () => {
  test("each gram in turn: once bare, then three words that hold it", () => {
    const grams = ["ou", "ing"].map(gram);
    const { words, targets, limit, more, note } = createDrill(grams, LIBRARY, 24, seeded(1));
    expect(words).toHaveLength(24);
    expect(targets).toEqual(grams);
    expect(limit).toEqual({ kind: "text" });
    expect(more).toBeUndefined();
    expect(note).toBeUndefined();
    for (let block = 0; block < 6; block++) {
      const target = grams[block % 2] ?? "";
      const [bare, ...held] = words.slice(block * 4, block * 4 + 4);
      expect(bare).toBe(target);
      expect(new Set(held).size).toBe(3);
      for (const word of held) {
        expect(word).toContain(target);
        expect(word).not.toBe(target);
      }
    }
  });

  test("a gram no word holds is drilled bare, digits and punctuation included", () => {
    const { words } = createDrill(["7", "();", "qz"].map(gram), LIBRARY, 10, seeded(1));
    expect(words).toEqual(["7", "();", "qz"].flatMap((g) => Array(4).fill(g)));
  });

  test("words from a code list serve grams English does not have", () => {
    const { words } = createDrill([gram("e.l")], CODE_LIBRARY, 5, seeded(1));
    expect(words).toContain("console.log");
  });

  test("every picked gram is drilled, even when that takes more than the asked length", () => {
    const grams = ["th", "he", "in", "er", "an"].map(gram);
    const { words } = createDrill(grams, LIBRARY, 10, seeded(1));
    expect(words).toHaveLength(20);
    for (const g of grams) expect(words).toContain(g);
    expect(createDrill([], LIBRARY, 10, seeded(1)).words).toEqual([]);
  });
});
