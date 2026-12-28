import { median } from "./median.ts";
import type { Session } from "./session.ts";
import { ms, type Sample, type Stroke, type TestResult } from "./types.ts";

const SECOND = 1000;

/** Net words per minute: five correct characters, spaces included, are one word. */
export function speed(correctChars: number, elapsedMs: number): number {
  return elapsedMs > 0 ? correctChars / 5 / (elapsedMs / 60_000) : 0;
}

/**
 * The characters that count towards net speed: correct words that have been left, each with its
 * separator, and the correct prefix of the word the cursor is still in.
 */
export function netChars(session: Pick<Session, "words" | "cursor" | "typed">): number {
  const { words, cursor } = session;
  let n = 0;
  for (let w = 0; w < cursor.word; w++) {
    const word = words[w] ?? "";
    if (session.typed(w) === word) n += word.length + 1;
  }
  const word = words[cursor.word] ?? "";
  const got = session.typed(cursor.word);
  let prefix = 0;
  while (prefix < word.length && got[prefix] === word[prefix]) prefix++;
  return n + prefix;
}

/** A word the clock cut short is not lost while it is right so far. */
function lostWords({ words, cursor, typed }: Session): number {
  const lost = (word: string, w: number): boolean =>
    w === cursor.word ? !word.startsWith(typed(w)) : typed(w) !== word;
  return words.slice(0, cursor.word + 1).filter(lost).length;
}

/** The result of a run that is done. */
export function measure(session: Session): TestResult {
  const { strokes } = session;
  const duration = session.elapsed(0);
  const samples = sample(session, duration);
  let chars = 0;
  let wrong = 0;
  for (const s of strokes) {
    if (s.kind === "erase") continue;
    chars++;
    if (s.typed !== s.expected) wrong++;
  }
  const starts = wordStarts(strokes);
  return {
    ...(starts !== undefined && { starts }),
    wpm: speed(netChars(session), duration),
    raw: speed(chars, duration),
    accuracy: chars === 0 ? 0 : (chars - wrong) / chars,
    consistency: steadiness(samples.map((s) => s.raw)),
    duration,
    chars: session.tally(),
    lost: lostWords(session),
    samples,
  };
}

/**
 * Bucket ends, one per second. A tail under half a second joins the bucket before it: a rate over
 * a few milliseconds would be a spike that says nothing about the typist.
 */
function bucketEnds(duration: number): number[] {
  if (duration <= 0) return [];
  const ends: number[] = [];
  for (let end = SECOND; end + SECOND / 2 <= duration; end += SECOND) ends.push(end);
  if (ends.at(-1) !== duration) ends.push(duration);
  return ends;
}

/** Replays the strokes, since the net speed at a moment depends on what had been erased by then. */
function sample(session: Session, duration: number): Sample[] {
  const { words, strokes } = session;
  const typed: string[] = [];
  const cursor = { word: 0, pos: 0 };
  const replay = { words, cursor, typed: (w: number) => typed[w] ?? "" };
  const samples: Sample[] = [];
  let next = 0;
  let start = 0;

  for (const end of bucketEnds(duration)) {
    let chars = 0;
    let errors = 0;
    for (; next < strokes.length; next++) {
      const s = strokes[next];
      if (!s || (s.at >= end && end !== duration)) break;
      cursor.word = s.word;
      if (s.kind === "erase") {
        typed[s.word] = replay.typed(s.word).slice(0, s.pos);
        continue;
      }
      chars++;
      if (s.typed !== s.expected) errors++;
      if (s.typed === " ") cursor.word++;
      else typed[s.word] = replay.typed(s.word) + s.typed;
    }
    samples.push({
      at: ms(end),
      wpm: speed(netChars(replay), end),
      raw: speed(chars, end - start),
      errors,
    });
    start = end;
  }
  return samples;
}

/** Longer than this is a pause to think, not a start. */
const PAUSE = 1500;
/** Fewer clean starts than this say nothing. */
const FEWEST_STARTS = 8;

/** Only steps from one right key to the next count, so a mistake and its repair do not. */
function wordStarts(strokes: readonly Stroke[]): number | undefined {
  const into: number[] = [];
  const within: number[] = [];
  strokes.forEach((stroke, i) => {
    const before = strokes[i - 1];
    if (stroke.kind === "erase" || stroke.resumed || before?.kind !== "char") return;
    if (stroke.typed !== stroke.expected || before.typed !== before.expected) return;
    const gap = stroke.at - before.at;
    if (gap >= PAUSE || stroke.expected === " ") return;
    (stroke.pos === 0 ? into : within).push(gap);
  });
  const letter = median(within);
  if (into.length < FEWEST_STARTS || letter === 0) return undefined;
  return Math.round((median(into) / letter) * 100) / 100;
}

/**
 * 1 for an even pace, falling towards 0 as the spread nears the mean. The curve is tanh of a
 * series, so ordinary typing lands in a range where differences show.
 */
function steadiness(rates: readonly number[]): number {
  const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
  if (!(mean > 0)) return 0;
  const variance = rates.reduce((a, r) => a + (r - mean) ** 2, 0) / rates.length;
  const cv = Math.sqrt(variance) / mean;
  return 1 - Math.tanh(cv + cv ** 3 / 3 + cv ** 5 / 5);
}
