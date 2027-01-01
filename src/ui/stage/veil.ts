import { PEEK_MS } from "../../core/ahead.ts";
import type { Session } from "../../core/session.ts";

/**
 * Marks the letters right after the cursor and hides them once the run is under way, so the
 * typist has to have read them already. In a word the typist loses they show again, still marked,
 * until that word is left.
 */
export interface Veil {
  /** After every key, and after the letters have been drawn again. */
  follow(): void;
  remove(): void;
}

export interface VeilOptions {
  readonly session: Session;
  /** Letters after the cursor. The spaces between them do not count. */
  readonly hidden: number;
  /** The drawn letter, or undefined when its line is not drawn. */
  readonly letter: (word: number, pos: number) => HTMLElement | undefined;
}

export function createVeil({ session, hidden, letter }: VeilOptions): Veil {
  let marked = new Set<HTMLElement>();
  /** The word the typist lost, if it is the one under the cursor. */
  let lost = -1;
  let waiting = 0;

  const mark = () => {
    const next = new Set<HTMLElement>();
    let { word, pos } = session.cursor;
    let left = session.phase === "done" ? 0 : hidden;
    while (left > 0 && word < session.words.length) {
      if (pos >= (session.words[word]?.length ?? 0)) {
        word++;
        pos = 0;
        continue;
      }
      const node = letter(word, pos);
      if (node) next.add(node);
      pos++;
      left--;
    }
    const state = session.phase === "running" && session.cursor.word !== lost ? "hidden" : "shown";
    for (const node of marked) if (!next.has(node)) delete node.dataset.veil;
    for (const node of next) if (node.dataset.veil !== state) node.dataset.veil = state;
    marked = next;
  };

  return {
    follow() {
      clearTimeout(waiting);
      const last = session.strokes.at(-1);
      if (last?.kind === "char" && last.typed !== last.expected) lost = last.word;
      // A space too early is a miss as well, and has left the word.
      if (session.cursor.word !== lost) lost = -1;
      mark();
      if (session.phase !== "running") return;
      waiting = window.setTimeout(() => {
        lost = session.cursor.word;
        mark();
      }, PEEK_MS);
    },
    remove() {
      clearTimeout(waiting);
      for (const node of marked) delete node.dataset.veil;
    },
  };
}
