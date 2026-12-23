import type { Library } from "./core/text.ts";
import { ENGLISH, loadQuotes, loadWords } from "./data/library.ts";
import type { Settings } from "./settings/schema.ts";

/** The first visit types from here, with nothing to wait for. */
const BUNDLED: Library = { words: ENGLISH, vocabulary: ENGLISH, quotes: [] };

export const needsVocabulary = (mode: Settings["mode"] | "drill"): boolean =>
  mode === "adapt" || mode === "drill";

/** What a text in this mode draws from. A plain value when it is all in the first bundle. */
export function libraryFor(
  mode: Settings["mode"] | "drill",
  list: Settings["words"],
): Library | Promise<Library> {
  if (mode === "quote" || mode === "ahead")
    return loadQuotes().then((quotes) => ({ ...BUNDLED, quotes }));
  if (list === "english" && !needsVocabulary(mode)) return BUNDLED;
  return Promise.all([
    loadWords(list),
    needsVocabulary(mode) ? loadWords("english 10k") : ENGLISH,
  ]).then(([words, vocabulary]) => ({ words, vocabulary, quotes: [] }));
}

export const FALLBACK = BUNDLED;
