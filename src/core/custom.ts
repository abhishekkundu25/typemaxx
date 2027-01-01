import type { TestText } from "./types.ts";

/** A text of the typist's own and the place reached in it. */
export interface CustomText {
  /** As `clean` leaves it: words with single spaces between them, "" when there is no text. */
  readonly text: string;
  /** Index of the word the current passage starts with. */
  readonly at: number;
}

export const NO_CUSTOM: CustomText = { text: "", at: 0 };

/** The most characters a custom text keeps. */
export const CUSTOM_LIMIT = 50_000;

/** What could be kept of a text, and how much of it could not. */
export interface Cleaned {
  readonly text: string;
  readonly emoji: number;
  /** Characters that show but no keyboard has: arrows, box lines, stacked accents. */
  readonly rare: number;
  /** Control and zero-width characters. */
  readonly invisible: number;
  /** The text went on past `CUSTOM_LIMIT`. Nothing after the cut was looked at. */
  readonly cut: boolean;
}

export interface Passage {
  readonly text: TestText;
  /** This passage is number `part` of `of`. Both are 0 without a text. */
  readonly part: number;
  readonly of: number;
  /** Where the passage after this one starts: the next `at`, 0 after the last. */
  readonly next: number;
}

export const wordsOf = (text: string): readonly string[] => (text === "" ? [] : text.split(" "));

// ── Cleaning ─────────────────────────────────────────────────────────────────

/** A zero-width no-break space counts as white space in JavaScript, but separates nothing. */
const WORD = /[\S\uFEFF]+/g;
const ASCII = /^[!-~]+$/;

/** One picture is one match, however many code points draw it. */
const EMOJI =
  /\p{RI}{2}|(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F|\p{Emoji_Modifier_Base})(?:\p{Emoji_Modifier}|[\uFE0F\u20E3]|[\u{E0020}-\u{E007F}])*(?:\u200D\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)*)*/gu;
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/** Joined letters from PDFs and the "bold" ones from social posts are ordinary letters inside. */
const STYLED = /[\uFB00-\uFB06\u{1D400}-\u{1D7FF}]/gu;
const PLAIN: readonly (readonly [RegExp, string])[] = [
  // A long dash gets its spaces, but not between it and the quote it opens or closes.
  [/[\u2014\u2015]+(?=["'\u201D\u2019)\].,;:?!]*$)/, " -"],
  [/(?<=^["'\u201C\u2018([]*)[\u2014\u2015]+/, "- "],
  [/[\u2014\u2015]+/g, " - "],
  [/[\u2018-\u201B\u2032\u2039\u203A\u02BC\u00B4]/g, "'"],
  [/[\u201C-\u201F\u2033\u00AB\u00BB]/g, '"'],
  [/[\u2010-\u2013\u2212\u2022]/g, "-"],
  [/\u2026/g, "..."],
];

/**
 * Letters, digits and punctuation of any script stay, and so does all of Latin-1, which European
 * keyboards reach. Above U+FFFF one character is two units, and a session counts in units.
 */
const RARE = /[^ -~\u00A1-\u00FF\p{L}\p{M}\p{Nd}\p{P}\p{Sc}]|[\u{10000}-\u{10FFFF}]/gu;
/** What NFC could not join to its letter. Vowel signs of other scripts have keys and stay. */
const LOOSE_ACCENT = /[\u0300-\u036F\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]/g;

/** Turns anything pasted into words a session can ask for. A clean text comes back unchanged. */
export function clean(raw: string): Cleaned {
  const left = { emoji: 0, rare: 0, invisible: 0 };
  const drop = (kind: keyof typeof left) => () => {
    left[kind]++;
    return "";
  };
  const typeable = (word: string): string => {
    if (ASCII.test(word)) return word;
    let plain = word
      .replace(EMOJI, drop("emoji"))
      .replace(INVISIBLE, drop("invisible"))
      .replace(STYLED, (c) => c.normalize("NFKC"))
      .normalize("NFC");
    for (const [odd, usual] of PLAIN) plain = plain.replace(odd, usual);
    return (
      plain
        .replace(RARE, drop("rare"))
        .replace(LOOSE_ACCENT, drop("rare"))
        // Parts of one letter can stand side by side only now.
        .normalize("NFC")
        // So can the spaces of two long dashes.
        .replace(/ +/g, " ")
        .trim()
    );
  };

  // Word by word, so a paste far over the limit costs no more than one at the limit.
  const kept: string[] = [];
  let length = 0;
  for (const [found] of raw.matchAll(WORD)) {
    const word = typeable(found);
    if (word === "") continue;
    const longer = length + (length > 0 ? 1 : 0) + word.length;
    if (longer > CUSTOM_LIMIT) {
      if (length === 0) kept.push(word.slice(0, CUSTOM_LIMIT).trimEnd());
      return { text: kept.join(" "), ...left, cut: true };
    }
    kept.push(word);
    length = longer;
  }
  return { text: kept.join(" "), ...left, cut: false };
}

/** Storage and import boundary: anything that is not a custom text of ours is no text. */
export function parseCustom(raw: unknown): CustomText {
  if (typeof raw !== "object" || raw === null) return NO_CUSTOM;
  const { text: stored, at } = raw as Record<string, unknown>;
  const text = typeof stored === "string" ? clean(stored).text : "";
  if (text === "") return NO_CUSTOM;
  const real = typeof at === "number" && Number.isInteger(at) && at > 0;
  return { text, at: real && at < wordsOf(text).length ? at : 0 };
}

// ── Passages ─────────────────────────────────────────────────────────────────

const SENTENCE_END = /[.?!]["')\]]*$/;

/**
 * The passage of about `count` words that starts at `custom.at`. Only the text, the place and
 * the count decide it, so the same three always give the same passage.
 */
export function passage(custom: CustomText, count: number): Passage {
  const words = wordsOf(custom.text);
  const end = passageEnd(words, custom.at, count);
  // Counted from the end. A later start never needs more passages, so the part stays within the
  // whole and goes up by one each time, also from a place that another count left behind.
  const of = passagesFrom(words, 0, count);
  const left = passagesFrom(words, custom.at, count);
  return {
    text: { words: words.slice(custom.at, end), limit: { kind: "text" }, targets: [] },
    part: of === 0 ? 0 : of - left + 1,
    of,
    next: end < words.length ? end : 0,
  };
}

function passagesFrom(words: readonly string[], from: number, count: number): number {
  let passages = 0;
  for (let at = from; at < words.length; at = passageEnd(words, at, count)) passages++;
  return passages;
}

/** The sentence end nearest to `count` words on, within a quarter of it, or else `count` itself. */
function passageEnd(words: readonly string[], from: number, count: number): number {
  const slack = Math.floor(count / 4);
  const aim = from + count;
  if (words.length <= aim + slack) return words.length;
  // Leaves the last passage about half of `count`, which is the most that always works out.
  const latest = Math.min(aim + slack, words.length - (2 * slack + 1));
  for (let off = 0; off <= slack; off++) {
    for (const end of [aim - off, aim + off]) {
      if (end <= latest && SENTENCE_END.test(words[end - 1] ?? "")) return end;
    }
  }
  return Math.min(aim, latest);
}
