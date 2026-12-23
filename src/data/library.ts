import type { Quote } from "../core/text.ts";
import type { WordListId } from "../settings/schema.ts";

/** Common English, bundled so the first test needs no request. Most common first. */
export const ENGLISH: readonly string[] = ["the", "of", "and"];

/** Lists other than "english" are their own chunk, fetched once. */
export function loadWords(_id: WordListId): Promise<readonly string[]> {
  throw new Error("ticket 04");
}

export function loadQuotes(): Promise<readonly Quote[]> {
  throw new Error("ticket 04");
}
