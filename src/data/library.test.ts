import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { SCHEMA, type WordListId } from "../settings/schema.ts";
import { ENGLISH, loadQuotes, loadWords } from "./library.ts";

const ENGLISH_SIZES = [
  ["english", 200],
  ["english 1k", 1000],
  ["english 5k", 5000],
  ["english 10k", 10000],
] as const satisfies readonly (readonly [WordListId, number])[];
const CODE = ["javascript", "python", "rust"] as const;

function readRules(name: string): (word: string) => boolean {
  const url = new URL(`../../scripts/build-words/${name}`, import.meta.url);
  const entries = readFileSync(url, "utf8")
    .replace(/#.*/g, "")
    .split(/\s+/)
    .filter((entry) => entry !== "");
  const stems = entries.filter((e) => e.endsWith("*")).map((e) => e.slice(0, -1));
  return (word) => entries.includes(word) || stems.some((stem) => word.startsWith(stem));
}

const isBlocked = readRules("blocked.txt");

describe("English lists", () => {
  test.each(ENGLISH_SIZES)("%s holds %i different words", async (id, size) => {
    const words = await loadWords(id);
    expect(words).toHaveLength(size);
    expect(new Set(words).size).toBe(size);
  });

  test("each shorter list begins the longest one", async () => {
    const longest = await loadWords("english 10k");
    for (const [id, size] of ENGLISH_SIZES) {
      expect(await loadWords(id)).toEqual(longest.slice(0, size));
    }
  });

  test("the bundled list is the 200 most common words", async () => {
    expect(await loadWords("english")).toBe(ENGLISH);
    expect(ENGLISH.slice(0, 3)).toEqual(["the", "to", "and"]);
  });

  test("every word is lower-case letters, and only a and i stand alone", async () => {
    const words = await loadWords("english 10k");
    expect(words.filter((word) => !/^[a-z]+$/.test(word))).toEqual([]);
    expect(words.filter((word) => word.length === 1).sort()).toEqual(["a", "i"]);
  });

  test("no split contractions, names or film talk", async () => {
    const words = new Set(await loadWords("english 10k"));
    const unwanted =
      "ll ve re didn don isn wasn yeah gonna wanna okay hmm mr john london french tv";
    expect(unwanted.split(" ").filter((word) => words.has(word))).toEqual([]);
    expect([...words].filter(readRules("unfit.txt"))).toEqual([]);
  });

  test("nothing on the blocklist", async () => {
    expect((await loadWords("english 10k")).filter(isBlocked)).toEqual([]);
  });

  test("the blocklist spares innocent words with the same beginning", () => {
    const innocent = ["farther", "arsenal", "spicy", "condominium", "injunction", "class", "grape"];
    expect(innocent.filter(isBlocked)).toEqual([]);
    expect(["shitty", "raped", "sexual"].every(isBlocked)).toBe(true);
  });
});

describe("code lists", () => {
  test.each(CODE)("%s has 120 to 250 different entries typeable on a US keyboard", async (id) => {
    const words = await loadWords(id);
    expect(words.length).toBeGreaterThanOrEqual(120);
    expect(words.length).toBeLessThanOrEqual(250);
    expect(new Set(words).size).toBe(words.length);
    expect(words.filter((word) => !/^[!-~]+$/.test(word))).toEqual([]);
  });
});

test("every list in the settings loads, and only once", async () => {
  for (const id of SCHEMA.words.options) {
    expect((await loadWords(id)).length).toBeGreaterThan(0);
    expect(await loadWords(id)).toBe(await loadWords(id));
  }
});

describe("quotes", () => {
  test("at least 60, all different, with a dozen or more of each length", async () => {
    const texts = (await loadQuotes()).map((quote) => quote.text);
    expect(texts.length).toBeGreaterThanOrEqual(60);
    expect(new Set(texts).size).toBe(texts.length);
    const short = texts.filter((text) => text.length < 120).length;
    const long = texts.filter((text) => text.length > 300).length;
    expect(Math.min(short, texts.length - short - long, long)).toBeGreaterThanOrEqual(12);
  });

  test("each names its author and work", async () => {
    for (const { source } of await loadQuotes()) expect(source).toMatch(/^\S.*\S, \S.*\S$/);
  });

  test("whole sentences in plain keyboard characters and single spaces", async () => {
    for (const { text } of await loadQuotes()) {
      expect(text).toMatch(/^["A-Z][!-~]*(?: [!-~]+)*[.!?]"?$/);
      expect(text.split('"').length % 2, text).toBe(1);
    }
  });

  test("nothing on the blocklist", async () => {
    const words = (await loadQuotes()).flatMap(({ text }) => text.toLowerCase().split(/[^a-z]+/));
    expect(words.filter(isBlocked)).toEqual([]);
  });
});
