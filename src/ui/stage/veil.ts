import { PEEK_MS } from "../../core/ahead.ts";
import type { Session } from "../../core/session.ts";

/**
 * Hides the letters right after the cursor, so the typist has to have read them already. In a
 * word the typist loses, nothing is hidden until that word is left.
 */
export interface Veil {
  /** After every key, and after the letters have been drawn again. */
  follow(): void;
  remove(): void;
}

export interface VeilOptions {
  readonly session: Session;
  /** Characters after the cursor, separators included. */
  readonly hidden: number;
  /** The drawn letter, or undefined when its line is not drawn. */
  readonly letter: (word: number, pos: number) => HTMLElement | undefined;
}

export function createVeil({ session, hidden, letter }: VeilOptions): Veil {
  let covered = new Set<HTMLElement>();
  /** The word the typist lost, if it is the one under the cursor. */
  let lost = -1;
  let waiting = 0;

  const uncover = () => {
    for (const node of covered) delete node.dataset.veiled;
    covered = new Set();
  };

  const cover = () => {
    const next = new Set<HTMLElement>();
    let { word, pos } = session.cursor;
    for (let left = word === lost ? 0 : hidden; left > 0 && word < session.words.length; left--) {
      if (pos >= (session.words[word]?.length ?? 0)) {
        word++;
        pos = 0;
        continue;
      }
      const node = letter(word, pos);
      if (node) next.add(node);
      pos++;
    }
    for (const node of covered) if (!next.has(node)) delete node.dataset.veiled;
    for (const node of next) if (!covered.has(node)) node.dataset.veiled = "";
    covered = next;
  };

  const giveBack = () => {
    lost = session.cursor.word;
    uncover();
  };

  return {
    follow() {
      clearTimeout(waiting);
      if (session.phase !== "running") {
        uncover();
        return;
      }
      const last = session.strokes.at(-1);
      if (last?.kind === "char" && last.typed !== last.expected) lost = session.cursor.word;
      else if (session.cursor.word !== lost) lost = -1;
      cover();
      waiting = window.setTimeout(giveBack, PEEK_MS);
    },
    remove() {
      clearTimeout(waiting);
      uncover();
    },
  };
}
