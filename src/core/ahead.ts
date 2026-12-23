import type { AheadOutcome, RunRecord, Stroke } from "./types.ts";

/** Without a key for this long, the typist has lost the word and gets to see it again. */
export const PEEK_MS = 1000;

const FEWEST = 1;
const MOST = 8;
const START = 2;

/** A run this clean hides one letter more. */
const CLEAN = { accuracy: 0.95, peeked: 0.1 };
/** A run worse than this in either way hides one fewer. */
const LOST = { accuracy: 0.88, peeked: 0.3 };

/** Share of the words that had to be shown again: after a miss, or after a wait. */
export function peeked(strokes: readonly Stroke[], words: number): number {
  const shown = new Set<number>();
  let last = 0;
  for (const stroke of strokes) {
    const missed = stroke.kind === "char" && stroke.typed !== stroke.expected;
    if (missed || stroke.at - last >= PEEK_MS) shown.add(stroke.word);
    last = stroke.at;
  }
  return words === 0 ? 0 : shown.size / words;
}

/** What a run says about its number of hidden letters. */
export function verdict(accuracy: number, ahead: AheadOutcome): "more" | "same" | "fewer" {
  if (accuracy < LOST.accuracy || ahead.peeked > LOST.peeked) return "fewer";
  return accuracy >= CLEAN.accuracy && ahead.peeked <= CLEAN.peeked ? "more" : "same";
}

/** How many letters auto hides next. */
export function nextHidden(history: readonly RunRecord[]): number {
  const last = history.findLast((run) => run.ahead);
  if (!last?.ahead) return START;
  const step = { more: 1, same: 0, fewer: -1 }[verdict(last.accuracy, last.ahead)];
  return Math.min(MOST, Math.max(FEWEST, last.ahead.hidden + step));
}
