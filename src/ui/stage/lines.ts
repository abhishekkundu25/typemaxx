/** The letters `from`..`to` (exclusive) of one word that share a line. Most words are one piece. */
export interface Piece {
  readonly word: number;
  readonly from: number;
  readonly to: number;
}
export type Line = readonly Piece[];

/**
 * Breaks words into lines, starting at letter `from` of word `first`. A word that is wider than a
 * whole line is cut to fit, so the reader sees all of it before typing it.
 */
export function breakLines(
  words: readonly string[],
  start: { readonly word: number; readonly from: number },
  width: number,
  advance: (char: string) => number,
): Line[] {
  const lines: Line[] = [];
  let line: Piece[] = [];
  let x = 0;
  const wrap = () => {
    lines.push(line);
    line = [];
    x = 0;
  };

  for (let w = start.word; w < words.length; w++) {
    const word = words[w] ?? "";
    let from = w === start.word ? start.from : 0;
    let rest = 0;
    for (let i = from; i < word.length; i++) rest += advance(word[i] ?? "");
    if (line.length > 0 && x + rest > width) wrap();

    while (rest > width && word.length - from > 1) {
      let to = from;
      let used = 0;
      do {
        used += advance(word[to] ?? "");
        to++;
      } while (to < word.length - 1 && used + advance(word[to] ?? "") <= width);
      line.push({ word: w, from, to });
      wrap();
      from = to;
      rest -= used;
    }
    line.push({ word: w, from, to: word.length });
    x += rest + advance(" ");
  }
  if (line.length > 0) lines.push(line);
  return lines;
}
