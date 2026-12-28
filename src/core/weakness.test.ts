import { describe, expect, test } from "vitest";
import english1k from "../data/words/english-1k.txt?raw";
import { DEFAULTS, type Settings } from "../settings/schema.ts";
import { WORDS } from "./text.fixture.ts";
import { createText, type Library, type Random } from "./text.ts";
import { type GramStat, ms, type Stroke, type WeaknessModel } from "./types.ts";
import { seeded, type Typist, typeAs } from "./weakness.fixture.ts";
import { EMPTY_MODEL, learn, parseModel, pinpoint, rank, stillLearning } from "./weakness.ts";

const LIBRARY: Library = { words: WORDS, vocabulary: WORDS, quotes: [] };
const PLAIN: Settings = { ...DEFAULTS, mode: "words", count: 100 };
const ADAPT: Settings = { ...PLAIN, mode: "adapt", count: 50 };

function practise(
  model: WeaknessModel,
  settings: Settings,
  typist: Typist,
  runs: number,
  random: Random,
  library = LIBRARY,
): WeaknessModel {
  let now = model;
  for (let i = 0; i < runs; i++) {
    const { words } = createText(settings, library, now, random);
    now = learn(now, words, typeAs(typist, words, random));
  }
  return now;
}

/** Keys of one text by hand: [key, milliseconds since the one before], "<" erases. */
function strokesOf(words: readonly string[], keys: readonly (readonly [string, number])[]) {
  const strokes: Stroke[] = [];
  let [at, word, pos] = [0, 0, 0];
  for (const [typed, wait] of keys) {
    at += wait;
    if (typed === "<") {
      pos--;
      strokes.push({ kind: "erase", at: ms(at), word, pos });
      continue;
    }
    const expected = words[word]?.[pos] ?? " ";
    strokes.push({ kind: "char", at: ms(at), word, pos, expected, typed });
    if (typed === " ") [word, pos] = [word + 1, 0];
    else pos++;
  }
  return strokes;
}
const learned = (words: readonly string[], keys: readonly (readonly [string, number])[]) =>
  learn(EMPTY_MODEL, words, strokesOf(words, keys)).grams;

const stat = (pace: number, missRate = 0, seen = 20): GramStat => ({
  seen,
  missRate,
  pace: ms(pace),
});
/** A typist at 200 ms a key whose every other gram is typical. */
const typicalWith = (grams: Record<string, GramStat>): WeaknessModel => ({
  version: 1,
  grams: {
    ...Object.fromEntries([..."abcdefghij"].map((c) => [c, stat(200)])),
    ...Object.fromEntries(["th", "is", "wo", "an", "he", "ma"].map((c) => [c, stat(200)])),
    ...Object.fromEntries(["tha", "ist", "wor", "ant", "hem"].map((c) => [c, stat(400)])),
    ...grams,
  },
});
const heatOf = (model: WeaknessModel, gram: string) =>
  rank(model).find((s) => s.gram === gram)?.heat;

describe("learning from a run", () => {
  test("the wait before a key that ends a pause is nobody's pace", () => {
    const keys = [
      ["t", 0],
      ["h", 100],
      ["a", 100],
      ["t", 100],
    ] as const;
    const strokes = strokesOf(["that"], keys).map((stroke, i) =>
      i === 2 && stroke.kind === "char" ? { ...stroke, resumed: true as const } : stroke,
    );
    const { grams } = learn(EMPTY_MODEL, ["that"], strokes);
    expect(grams.th?.pace).toBe(100);
    expect(grams.ha).toMatchObject({ seen: 1, missRate: 0, pace: 0 });
    expect(grams.tha?.pace).toBe(0);
    expect(grams.hat?.pace).toBe(0);
    expect(grams.at?.pace).toBe(100);
  });

  test("a gram's pace is the sum of its own transitions", () => {
    const grams = learned(
      ["the"],
      [
        ["t", 0],
        ["h", 100],
        ["e", 140],
      ],
    );
    expect(grams.th?.pace).toBe(100);
    expect(grams.he?.pace).toBe(140);
    expect(grams.the?.pace).toBe(240);
    expect(grams.e?.pace).toBe(140);
    expect(Object.keys(grams).sort()).toEqual(["e", "h", "he", "t", "th", "the"]);
  });

  test("the first letter of a word teaches misses but no pace", () => {
    const words = ["at", "at"];
    const grams = learned(words, [
      ["a", 0],
      ["t", 100],
      [" ", 100],
      ["x", 900],
      ["t", 100],
    ]);
    expect(grams.a).toEqual({ seen: 2, missRate: 0.5, pace: 0 });
  });

  test("only the first stroke at a position teaches", () => {
    const grams = learned(
      ["at"],
      [
        ["a", 0],
        ["x", 100],
        ["<", 100],
        ["t", 100],
      ],
    );
    expect(grams.t).toEqual({ seen: 1, missRate: 1, pace: 0 });
    expect(grams.at).toEqual({ seen: 1, missRate: 1, pace: 0 });
    expect(grams.a?.missRate).toBe(0);
  });

  test("a miss belongs to the grams ending there, and voids both transitions around it", () => {
    const grams = learned(
      ["then"],
      [
        ["t", 0],
        ["x", 100],
        ["e", 100],
        ["n", 100],
      ],
    );
    expect(grams.th?.missRate).toBe(1);
    expect(grams.h?.missRate).toBe(1);
    expect(grams.the).toEqual({ seen: 1, missRate: 0, pace: 0 });
    expect(grams.he).toEqual({ seen: 1, missRate: 0, pace: 0 });
    expect(grams.en?.pace).toBe(100);
    expect(grams.hen?.pace).toBe(0);
  });

  test("a pause and a transition across an erase are not pace", () => {
    const paused = learned(
      ["the"],
      [
        ["t", 0],
        ["h", 1500],
        ["e", 1499],
      ],
    );
    expect(paused.th?.pace).toBe(0);
    expect(paused.the?.pace).toBe(0);
    expect(paused.he?.pace).toBe(1499);

    const erased = learned(
      ["the"],
      [
        ["t", 0],
        ["h", 100],
        ["<", 100],
        ["h", 100],
        ["e", 100],
      ],
    );
    expect(erased.th?.pace).toBe(100);
    expect(erased.he?.pace).toBe(0);
  });

  test("letters fold to lower case; extras and separators do not teach", () => {
    const grams = learned(
      ["At", "a"],
      [
        ["A", 0],
        ["t", 100],
        ["z", 100],
        [" ", 100],
        ["a", 100],
      ],
    );
    expect(Object.keys(grams).sort()).toEqual(["a", "at", "t"]);
    expect(grams.a?.seen).toBe(2);
  });

  test("the first model is left untouched and startPace is kept once there is evidence", () => {
    const words = ["at", "at", "at"];
    const steady = (wait: number) =>
      learnRun(
        words.flatMap(() => [
          ["a", wait],
          ["t", wait],
          [" ", wait],
        ]),
      );
    const learnRun = (keys: (readonly [string, number])[]) => strokesOf(words, keys);
    const once = learn(EMPTY_MODEL, words.slice(0, 2), steady(300).slice(0, 6));
    expect(once.grams.at?.startPace).toBeUndefined();
    const twice = learn(once, words, steady(300));
    expect(twice.grams.at?.startPace).toBe(300);
    const later = learn(twice, words, steady(150));
    expect(later.grams.at?.startPace).toBe(300);
    expect(later.grams.at?.pace).toBeLessThan(300);
    expect(EMPTY_MODEL.grams).toEqual({});
    expect(once.grams.at?.seen).toBe(2);
  });

  test("recent runs count more than old ones", () => {
    const bad = { missRate: 0, misses: { ou: 1 } };
    const good = { missRate: 0 };
    const words = WORDS.filter((w) => w.includes("ou")).slice(0, 20);
    const after = (order: Typist[]) =>
      order.reduce((m, t) => learn(m, words, typeAs(t, words, seeded(3))), EMPTY_MODEL).grams.ou;
    expect(after([bad, good])?.missRate).toBeLessThan(0.4);
    expect(after([good, bad])?.missRate).toBeGreaterThan(0.6);
  });

  test("a slow day does not change who is weak, even for grams that did not come up", () => {
    const random = seeded(11);
    const model = practise(EMPTY_MODEL, PLAIN, { slow: { ou: 1.9 } }, 5, random);
    const words = WORDS.filter((w) => !w.includes("ou")).slice(0, 80);
    const tired = learn(model, words, typeAs({ pace: 180 * 1.4 }, words, random));
    expect(tired.grams.ou?.pace).toBeGreaterThan((model.grams.ou?.pace ?? 0) * 1.25);
    expect(heatOf(tired, "ou")).toBeCloseTo(heatOf(model, "ou") ?? 0, 0);
    expect(rank(tired, { length: 2, limit: 5 }).map((s) => s.gram)).toContain("ou");
  });
});

describe("ranking", () => {
  test("typical grams are cold, slow ones warm, often missed ones hot", () => {
    const model = typicalWith({ ou: stat(320), ck: stat(200, 0.5), ee: stat(150) });
    expect(rank(model, { limit: 2 }).map((s) => s.gram)).toEqual(["ck", "ou"]);
    expect(heatOf(model, "th")).toBe(0);
    expect(heatOf(model, "ee")).toBe(0);
    expect(heatOf(model, "ou")).toBeGreaterThan(0.3);
    expect(heatOf(model, "ck")).toBeGreaterThan(0.7);
    expect(heatOf(model, "ck")).toBeLessThan(1);
    expect(rank(model).at(-1)?.drag).toBeLessThan(0);
  });

  test("heat is the same for a fast and a slow typist with the same weakness", () => {
    const model = typicalWith({ ou: stat(320), ck: stat(200, 0.5) });
    const slower: WeaknessModel = {
      version: 1,
      grams: Object.fromEntries(
        Object.entries(model.grams).map(([k, s]) => [k, { ...s, pace: ms(s.pace * 2) }]),
      ),
    };
    for (const gram of ["ou", "ck"]) {
      expect(heatOf(slower, gram)).toBeCloseTo(heatOf(model, gram) ?? 0);
    }
  });

  test("the same slowness counts for less with less evidence", () => {
    const model = typicalWith({ ou: stat(320), ow: stat(320, 0, 4), oy: stat(320, 0, 2) });
    expect(heatOf(model, "ow")).toBeLessThan((heatOf(model, "ou") ?? 0) * 0.7);
    expect(heatOf(model, "oy")).toBeUndefined();
  });

  test("one finger moving between two keys is allowed to be slower", () => {
    const model = typicalWith({ ed: stat(240), ek: stat(240) });
    expect(heatOf(model, "ed")).toBe(0);
    expect(heatOf(model, "ek")).toBeGreaterThan(0.1);
  });

  test("length and limit narrow the list without changing the heat", () => {
    const model = practise(EMPTY_MODEL, PLAIN, { slow: { ou: 1.9 } }, 3, seeded(5));
    const all = rank(model);
    const pairs = rank(model, { length: 2, limit: 7 });
    expect(pairs).toEqual(all.filter((s) => s.gram.length === 2).slice(0, 7));
  });

  test("a model without a single timed letter ranks nothing", () => {
    expect(rank(EMPTY_MODEL)).toEqual([]);
    expect(rank({ version: 1, grams: { a: stat(0, 1) } })).toEqual([]);
  });

  test("one slip in an otherwise clean run does not reach the top three", () => {
    const top = (model: WeaknessModel) => rank(model, { limit: 3 }).map((s) => s.gram);
    let reached = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const random = seeded(seed);
      const { words } = createText(PLAIN, LIBRARY, EMPTY_MODEL, random);
      const strokes = typeAs({ missRate: 0 }, words, random);
      const letters = strokes.filter((s) => s.kind === "char" && s.expected !== " ");
      const slip = letters[Math.floor(random() * letters.length)];
      const model = learn(
        EMPTY_MODEL,
        words,
        strokes.map((s) => (s === slip && s.kind === "char" ? { ...s, typed: "#" } : s)),
      );
      const forgiven: WeaknessModel = {
        version: 1,
        grams: Object.fromEntries(
          Object.entries(model.grams).map(([k, s]) => [k, { ...s, missRate: 0 }]),
        ),
      };
      const onPaceAlone = top(forgiven);
      expect(Object.values(model.grams).some((s) => s.missRate > 0)).toBe(true);
      // A gram slow enough to be on top anyway may stay there; the miss must not lift it.
      reached += top(model).filter(
        (gram) => (model.grams[gram]?.missRate ?? 0) > 0 && !onPaceAlone.includes(gram),
      ).length;
    }
    expect(reached).toBe(0);
  });
});

describe("simulated typists, slow at two pairs and missing one triple", () => {
  const WEAK = ["ou", "ec", "ing"];
  const weak: Typist = { slow: { ou: 1.9, ec: 1.9 }, misses: { ing: 0.45 } };
  // Forty of them, because any single seed can be lucky or unlucky.
  const typists = Array.from({ length: 40 }, (_, i) => {
    const random = seeded(i + 1);
    return { random, model: practise(EMPTY_MODEL, PLAIN, weak, 5, random) };
  });
  const shareOf = (found: (typist: (typeof typists)[number], gram: string) => boolean) =>
    typists.flatMap((t) => WEAK.filter((g) => found(t, g))).length / typists.length / WEAK.length;
  const targetsOf = (model: WeaknessModel, random: Random) =>
    createText(ADAPT, LIBRARY, model, random).targets as readonly string[];

  test("after five plain runs the three rank in the top ten", () => {
    const found = shareOf(({ model }, gram) =>
      rank(model, { limit: 10 }).some((s) => s.gram === gram),
    );
    expect(found).toBeGreaterThan(0.9);
  });

  test("adapt targets them and holds them at least three times as often as plain text", () => {
    expect(
      shareOf(({ model, random }, gram) => targetsOf(model, random).includes(gram)),
    ).toBeGreaterThan(0.85);
    const share = (settings: Settings, gram: string) => {
      const words = typists.flatMap(({ model, random }) =>
        [1, 2, 3].flatMap(() => createText(settings, LIBRARY, model, random).words),
      );
      return words.filter((w) => w.includes(gram)).length / words.length;
    };
    for (const gram of WEAK) {
      expect(share(ADAPT, gram), gram).toBeGreaterThan(3 * share(PLAIN, gram));
    }
  });

  test("once they improve, the three cool and leave the targets within a few runs", () => {
    const better = typists.map(({ model, random }) => ({
      random,
      before: model,
      model: practise(model, ADAPT, {}, 5, random),
    }));
    for (const gram of WEAK) {
      const heat = (models: readonly WeaknessModel[]) =>
        models.reduce((sum, m) => sum + (heatOf(m, gram) ?? 0), 0) / models.length;
      const targeted = better.filter((t) => targetsOf(t.model, t.random).includes(gram));
      expect(heat(better.map((t) => t.model))).toBeLessThan(heat(better.map((t) => t.before)) / 2);
      expect(targeted.length).toBeLessThan(better.length / 4);
    }
  });
});

describe("simulated typists, 20 runs of 50 words", () => {
  const PLANTED: Typist = {
    slow: { th: 1.7, er: 1.7, in: 1.7 },
    misses: { ing: 0.25, ion: 0.25 },
  };
  const planted = ["th", "er", "in", "ing", "ion"];
  const words = english1k.trim().split(" ");
  const library: Library = { words, vocabulary: words, quotes: [] };
  // Three times the twenty of the spec: groups of twenty differ too much to say anything.
  const targetsOf = (typist: Typist) =>
    Array.from({ length: 60 }, (_, i) => {
      const random = seeded(i + 1);
      const model = practise(EMPTY_MODEL, { ...PLAIN, count: 50 }, typist, 20, random, library);
      return createText(ADAPT, library, model, random).targets as readonly string[];
    });

  test("with no weakness, at least 80% get no target at all", () => {
    const calm = targetsOf({}).filter((targets) => targets.length === 0);
    expect(calm.length / 60).toBeGreaterThanOrEqual(0.8);
  });

  test("with five, at least 85% of the targets are among them and four are found", () => {
    const targets = targetsOf(PLANTED).flat();
    const right = targets.filter((gram) => planted.includes(gram));
    expect(right.length / targets.length).toBeGreaterThanOrEqual(0.85);
    expect(right.length / 60).toBeGreaterThanOrEqual(4);
  });
});

describe("parsing a stored model", () => {
  test("a learned model survives storage unchanged", () => {
    const model = practise(EMPTY_MODEL, PLAIN, { slow: { ou: 1.9 } }, 3, seeded(1));
    expect(parseModel(JSON.parse(JSON.stringify(model)))).toEqual(model);
  });

  test("a model stored by version 0.2 parses, ranks and gives its targets", () => {
    const stored = JSON.parse(
      `{"version":1,"grams":{
        "t":{"seen":96,"missRate":0.0214,"pace":176.4,"startPace":188.1},
        "h":{"seen":61,"missRate":0.0301,"pace":243.9,"startPace":251},
        "e":{"seen":131,"missRate":0.0118,"pace":171.2,"startPace":180.5},
        "o":{"seen":88,"missRate":0.0202,"pace":180.3},
        "a":{"seen":40,"missRate":0,"pace":0},
        "th":{"seen":38,"missRate":0.0402,"pace":331.7,"startPace":340.2},
        "he":{"seen":35,"missRate":0,"pace":172.8,"startPace":175},
        "to":{"seen":14,"missRate":0,"pace":181.9,"startPace":184},
        "sh":{"seen":9,"missRate":0,"pace":178.8,"startPace":179},
        "the":{"seen":29,"missRate":0.0113,"pace":505.6,"startPace":520.3},
        "hot":{"seen":2,"missRate":0.5,"pace":361}}}`,
    );
    const model = parseModel(stored);
    expect(model).toEqual(stored);
    const ranked = rank(model);
    expect(ranked).toHaveLength(10);
    expect(pinpoint(ranked, 6).map((s) => s.gram)).toEqual(["th"]);
  });

  test.each([
    undefined,
    null,
    3,
    "x",
    [],
    {},
    { version: 2, grams: { a: stat(1) } },
    { version: 1 },
    { version: 1, grams: [stat(100)] },
    { version: 1, grams: null },
  ])("junk gives an empty model: %j", (raw) => {
    expect(parseModel(raw)).toEqual(EMPTY_MODEL);
  });

  test("malformed grams are dropped and the good ones stay", () => {
    const good = { seen: 4, missRate: 0.25, pace: 180, startPace: 200 };
    const raw = {
      version: 1,
      grams: {
        th: { ...good, extra: true },
        "": good,
        four: good,
        TH: good,
        "a b": good,
        a: null,
        b: { ...good, seen: 0 },
        c: { ...good, seen: 1.5 },
        d: { ...good, missRate: 1.1 },
        e: { ...good, pace: Number.NaN },
        f: { ...good, pace: -1 },
        g: { ...good, pace: 1e9 },
        h: { ...good, seen: "4" },
        i: { ...good, startPace: "soon" },
      },
    };
    expect(parseModel(raw).grams).toEqual({ th: good, i: { seen: 4, missRate: 0.25, pace: 180 } });
  });

  test("hostile keys do not reach a prototype", () => {
    const raw = JSON.parse(
      '{"version":1,"grams":{"__proto__":{"seen":9,"missRate":1,"pace":9},"constructor":{"seen":9,"missRate":1,"pace":9},"a":{"__proto__":{"seen":9},"missRate":1,"pace":9}}}',
    );
    const model = parseModel(raw);
    expect(Object.keys(model.grams)).toEqual([]);
    expect(Object.getPrototypeOf(model.grams)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).seen).toBeUndefined();
  });
});

test("nothing found means nothing weak only after two thousand letters", () => {
  const seen = (e: number, t: number) =>
    rank(typicalWith({ e: stat(200, 0, e), t: stat(200, 0, t), th: stat(200, 0, 5000) }));
  const others = seen(0, 0).reduce((n, s) => n + (s.gram.length === 1 ? s.stat.seen : 0), 0);
  expect(stillLearning([])).toBe(true);
  expect(stillLearning(seen(1000, 999 - others))).toBe(true);
  expect(stillLearning(seen(1000, 1000 - others))).toBe(false);
});

describe("pinpointing", () => {
  const named = (grams: Record<string, GramStat>, limit = 5) =>
    pinpoint(rank(typicalWith(grams)), limit).map((s) => s.gram);
  /** A hundred typical pairs. */
  const many = Object.fromEntries(
    [..."abcdefghijklmnopqrst"].flatMap((a) => [..."abcde"].map((b) => [`${a}${b}`, stat(200)])),
  );

  test("a slow pair is named once, not as its letters and triples too", () => {
    expect(
      named({
        the: stat(590, 0, 25),
        th: stat(360, 0, 60),
        oth: stat(580, 0, 9),
        tha: stat(585, 0, 12),
        h: stat(310, 0, 90),
        sh: stat(200),
      }),
    ).toEqual(["th"]);
  });

  test("weaknesses with nothing in common all get their place, up to the limit", () => {
    const three = { br: stat(360), ou: stat(350), ck: stat(340) };
    expect(named(three).sort()).toEqual(["br", "ck", "ou"]);
    expect(named(three, 2)).toHaveLength(2);
  });

  test("a common gram with less drag comes before a rare one with more", () => {
    const model = typicalWith({ in: stat(330), zz: stat(480) });
    const ranked = rank(model, { limit: 2 });
    expect(ranked.map((s) => s.gram)).toEqual(["zz", "in"]);
    expect(pinpoint(rank(model), 5).map((s) => s.gram)).toEqual(["in", "zz"]);
  });

  test("a costly gram is not lost behind many rare ones that are worse", () => {
    const rare = Object.fromEntries(
      [..."bcdfghjklm"].flatMap((a) => [..."xqzv"].map((b) => [`${a}${b}`, stat(600)])),
    );
    expect(named({ ...many, ...rare, in: stat(340) })[0]).toBe("in");
  });

  test("a symbol English does not use can still be a weakness", () => {
    expect(named({ "()": stat(420, 0.2) })).toEqual(["()"]);
    expect(named({ "=": stat(0, 0.4) })).toEqual(["="]);
  });

  test("a gram that is no slower than others, or met too rarely to say, is no weakness", () => {
    expect(named({ ou: stat(180), re: stat(210) })).toEqual([]);
    expect(named({ ou: stat(230) })).toEqual([]);
    expect(named({ ou: stat(500, 0.5, 4) })).toEqual([]);
  });

  test("the more grams compete, the more evidence one of them needs", () => {
    expect(named({ ou: stat(300, 0, 15) })).toEqual(["ou"]);
    expect(named({ ...many, ou: stat(300, 0, 15) })).toEqual([]);
    expect(named({ ...many, ou: stat(300, 0, 40) })).toEqual(["ou"]);
  });

  test("a letter is timed only after another one, so a slow start proves nothing", () => {
    const slow = { j: stat(330, 0, 40) };
    expect(named({ ...slow, oj: stat(330, 0, 3) })).toEqual([]);
    expect(named({ ...slow, oj: stat(330, 0, 12), ej: stat(330, 0, 12) })).toEqual(["j"]);
  });
});
