import type { Quote } from "../core/text.ts";
import type { WordListId } from "../settings/schema.ts";
import english from "./words/english.txt?raw";

const parse = (text: string): readonly string[] => text.trim().split(/\s+/);

/** Common English, bundled so the first test needs no request. Most common first. */
export const ENGLISH: readonly string[] = parse(english);

const FILES: Record<Exclude<WordListId, "english">, () => Promise<{ default: string }>> = {
  "english 1k": () => import("./words/english-1k.txt?raw"),
  "english 5k": () => import("./words/english-5k.txt?raw"),
  "english 10k": () => import("./words/english-10k.txt?raw"),
  javascript: () => import("./words/javascript.txt?raw"),
  python: () => import("./words/python.txt?raw"),
  rust: () => import("./words/rust.txt?raw"),
};

/** Keeps the first success. A failed request is forgotten, so the next call tries again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    pending ??= load().catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
}

const list = (id: keyof typeof FILES) => once(async () => parse((await FILES[id]()).default));

const LISTS: Record<WordListId, () => Promise<readonly string[]>> = {
  english: () => Promise.resolve(ENGLISH),
  "english 1k": list("english 1k"),
  "english 5k": list("english 5k"),
  "english 10k": list("english 10k"),
  javascript: list("javascript"),
  python: list("python"),
  rust: list("rust"),
};

/** Lists other than "english" are their own chunk, fetched once. */
export function loadWords(id: WordListId): Promise<readonly string[]> {
  return LISTS[id]();
}

export const loadQuotes: () => Promise<readonly Quote[]> = once(async () => {
  const { default: quotes } = await import("./quotes.json");
  return quotes.map(({ text, author, work }) => ({ text, source: `${author}, ${work}` }));
});
