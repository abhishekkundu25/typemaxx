import type { Change, Session } from "../../core/session.ts";
import type { Gram, TestText } from "../../core/types.ts";
import type { Settings } from "../../settings/schema.ts";
import type { Store } from "../../settings/store.ts";
import { CARET, createGlide, SCROLL } from "./glide.ts";
import { breakLines, type Line, type Piece } from "./lines.ts";
import { createMarker, type Marker, type Place } from "./marker.ts";
import { createVeil, type Veil } from "./veil.ts";

/**
 * The words, the caret and the pace marker. Character widths are read from the page once per
 * font, size and width; from then on every position is arithmetic, so typing never asks the
 * browser for layout.
 */
export interface Sheet {
  readonly el: HTMLElement;
  /** Shows a session of this text from its start. `fresh` fades it in. */
  show(session: Session, text: TestText, fresh: boolean): void;
  /** The first key is in: the marker sets off. */
  start(): void;
  apply(change: Change): void;
  /** Lays out the words the session gained since the last call. */
  grow(): void;
  /** Lines below the cursor, or undefined while the sheet has no size. */
  linesAhead(): number | undefined;
  destroy(): void;
}

const VISIBLE = 3;
/** Long enough for a scroll to end before its lines are cleared away. */
const TIDY_AFTER = 400;
const PROBE_REPEAT = 8;
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));

interface Row {
  readonly el: HTMLElement;
  shift: number;
}

function div(className: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className = className;
  return el;
}

/** Which letters of a word belong to a gram this text trains. */
function targeted(word: string, targets: readonly Gram[]): Set<number> {
  const hot = new Set<number>();
  const folded = word.toLowerCase();
  for (const gram of targets) {
    if (gram === "") continue;
    for (let at = folded.indexOf(gram); at >= 0; at = folded.indexOf(gram, at + 1)) {
      for (let i = 0; i < gram.length; i++) hot.add(at + i);
    }
  }
  return hot;
}

export function createSheet(settings: Store<Settings>, onLayout: () => void): Sheet {
  const el = div("stage-sheet");
  el.setAttribute("aria-hidden", "true");
  const scroller = div("stage-words");
  const caret = div("stage-caret");
  const probe = div("stage-probe");
  scroller.append(caret);
  el.append(scroller, probe);

  let session: Session | undefined;
  /** Only a text with a pace has one. */
  let marker: Marker | undefined;
  /** Only a text with hidden letters has one. */
  let veil: Veil | undefined;
  let targets: readonly Gram[] = [];

  // ── Measuring ──────────────────────────────────────────────────────────────

  let advances = new Map<string, number>();
  let lineHeight = 0;
  let width = 0;

  const probed = new Map<string, HTMLElement>();
  const addProbe = (char: string) => {
    const span = document.createElement("span");
    span.textContent = char.repeat(PROBE_REPEAT);
    probe.append(span);
    probed.set(char, span);
    return span;
  };
  const readAdvance = (span: HTMLElement) => span.getBoundingClientRect().width / PROBE_REPEAT;
  for (const char of ASCII) addProbe(char);

  const advance = (char: string): number => {
    const known = advances.get(char);
    if (known !== undefined) return known;
    const read = readAdvance(probed.get(char) ?? addProbe(char));
    advances.set(char, read);
    return read;
  };
  const span = (s: string, from = 0, to = s.length) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += advance(s[i] ?? "");
    return sum;
  };

  /** Runs after layout and before paint, whatever caused it: font, size, zoom or window. */
  const sizes = new ResizeObserver(() => {
    const nextWidth = scroller.offsetWidth;
    if (nextWidth === 0) return;
    const nextHeight = probe.offsetHeight;
    const next = new Map<string, number>();
    let same = nextWidth === width && nextHeight === lineHeight;
    for (const [char, node] of probed) {
      const read = readAdvance(node);
      next.set(char, read);
      same &&= read === advances.get(char);
    }
    if (same) return;
    advances = next;
    width = nextWidth;
    lineHeight = nextHeight;
    el.style.setProperty("--stage-cell", `${advance("0")}px`);
    layout();
  });
  sizes.observe(scroller);
  sizes.observe(probe);

  // ── Lines ──────────────────────────────────────────────────────────────────

  let lines: Line[] = [];
  /** The line each word starts on. */
  let lineOf: number[] = [];
  let top = 0;
  let caretLine = -1;
  const rows = new Map<number, Row>();
  /** Rendered letters by word, then by place in the word, extras after the last one. */
  const letters = new Map<number, HTMLElement[]>();

  /** Room is kept for the caret on the separator that ends a full line. */
  const room = () => width - advance(" ");

  const addLines = (from: { word: number; from: number }) => {
    if (!session) return;
    for (const line of breakLines(session.words, from, room(), advance)) {
      for (const piece of line) if (piece.from === 0) lineOf[piece.word] = lines.length;
      lines.push(line);
    }
  };

  const isLast = (piece: Piece) => piece.to === (session?.words[piece.word]?.length ?? 0);
  const extrasOf = (word: number) => {
    const target = session?.words[word] ?? "";
    return (session?.typed(word) ?? "").slice(target.length);
  };
  const pieceWidth = (piece: Piece) =>
    span(session?.words[piece.word] ?? "", piece.from, piece.to) +
    (isLast(piece) ? span(extrasOf(piece.word)) : 0);

  /** Where a place in the text is: its line and its offset from the start of that line. */
  const locate = (word: number, pos: number) => {
    const target = session?.words[word] ?? "";
    for (let l = lineOf[word] ?? 0; l < lines.length; l++) {
      let x = 0;
      for (const piece of lines[l] ?? []) {
        if (piece.word === word && (pos < piece.to || isLast(piece))) {
          const inWord = span(target, piece.from, Math.min(pos, piece.to));
          return { line: l, x: x + inWord + span(extrasOf(word), 0, pos - target.length) };
        }
        x += pieceWidth(piece) + advance(" ");
      }
    }
    return undefined;
  };

  /** Extra letters after a word are part of the way to the next one. */
  const spot = ({ word, pos, share }: Place) => {
    const at = locate(word, pos);
    if (!at) return undefined;
    const char = session?.words[word]?.[pos];
    const step = char === undefined ? span(extrasOf(word)) + advance(" ") : advance(char);
    const shift = rows.get(at.line)?.shift ?? 0;
    return { x: at.x + share * step - shift, y: at.line * lineHeight };
  };

  // ── Letters ────────────────────────────────────────────────────────────────

  const look = (s: Session, word: number, pos: number, hot: boolean) => {
    const target = s.words[word] ?? "";
    const typed = s.typed(word);
    if (pos >= target.length) return "stage-extra";
    if (pos < typed.length) return typed[pos] === target[pos] ? "stage-ok" : "stage-bad";
    if (word < s.cursor.word) return "stage-missed";
    return hot ? "heat stage-hot" : "";
  };

  /** `struck` letters were typed just now, and cool from the caret's colour. */
  const paint = (word: number, from: number, to: number, struck = false) => {
    const nodes = letters.get(word);
    const target = session?.words[word];
    if (!session || !nodes || target === undefined) return;
    const typed = session.typed(word);
    const hot = targets.length > 0 ? targeted(target, targets) : undefined;
    for (let pos = from; pos < to; pos++) {
      let node = nodes[pos];
      if (pos >= target.length) {
        const char = typed[pos];
        if (char === undefined) {
          node?.remove();
          nodes.length = Math.min(nodes.length, pos);
          continue;
        }
        if (!node) {
          const home = nodes[target.length - 1]?.parentElement;
          if (!home) continue;
          node = document.createElement("span");
          node.textContent = char;
          home.append(node);
          nodes[pos] = node;
        }
      }
      if (!node) continue;
      const next = look(session, word, pos, hot?.has(pos) ?? false);
      if (node.className === next) continue;
      node.className = next;
      if (struck) node.dataset.struck = "";
    }
  };
  const paintWord = (word: number) => {
    const reach = Math.max(session?.typed(word).length ?? 0, letters.get(word)?.length ?? 0);
    paint(word, 0, Math.max(reach, session?.words[word]?.length ?? 0));
  };

  const render = (l: number) => {
    const line = lines[l];
    if (!line || rows.has(l)) return;
    const row = div("stage-line");
    row.style.top = `${l * lineHeight}px`;
    for (const piece of line) {
      const target = session?.words[piece.word] ?? "";
      const nodes = letters.get(piece.word) ?? [];
      letters.set(piece.word, nodes);
      const home = document.createElement("span");
      home.className = "stage-word";
      for (let pos = piece.from; pos < piece.to; pos++) {
        const node = document.createElement("span");
        node.textContent = target[pos] ?? "";
        home.append(node);
        nodes[pos] = node;
      }
      row.append(home);
      if (isLast(piece)) row.append(" ");
      paintWord(piece.word);
    }
    rows.set(l, { el: row, shift: 0 });
    slide(l);
    scroller.append(row);
  };

  const drop = (l: number) => {
    rows.get(l)?.el.remove();
    rows.delete(l);
    for (const piece of lines[l] ?? []) {
      // A word cut over two lines keeps the letters of its other piece.
      const nodes = letters.get(piece.word) ?? [];
      const end = isLast(piece) ? nodes.length : piece.to;
      for (let pos = piece.from; pos < end; pos++) delete nodes[pos];
      if (!nodes.some(Boolean)) letters.delete(piece.word);
    }
  };

  /**
   * Extra letters push a line past the edge. Sliding it left keeps every word on its line; what
   * leaves the view is the start, which has been typed.
   */
  const slide = (l: number): number => {
    const row = rows.get(l);
    if (!row) return 0;
    const line = lines[l] ?? [];
    let total = (line.length - 1) * advance(" ");
    for (const piece of line) total += pieceWidth(piece);
    const shift = Math.max(0, total - room());
    if (shift !== row.shift) {
      row.shift = shift;
      row.el.style.transform = `translateX(${-shift}px)`;
    }
    return shift;
  };

  // ── Movement ───────────────────────────────────────────────────────────────

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let smooth = false;
  let caretY = 0;
  let stretch = 1;
  const across = createGlide(CARET, (x) => {
    caret.style.transform = `translate(${x}px, ${caretY}px) scaleX(${stretch})`;
  });
  const down = createGlide(SCROLL, (y) => {
    scroller.style.transform = `translateY(${y}px)`;
  });

  let tidying = 0;
  const tidy = () => {
    for (const l of [...rows.keys()]) if (l < top - 1 || l > top + VISIBLE) drop(l);
    render(top + VISIBLE);
  };

  const scrollTo = (line: number) => {
    let next = top;
    if (line < top) next = line;
    else if (line > top + 1) next = Math.max(top, Math.min(line - 1, lines.length - VISIBLE));
    for (let l = next; l < next + VISIBLE; l++) render(l);
    if (next === top) return;
    top = next;
    down[smooth ? "to" : "jump"](-top * lineHeight);
    clearTimeout(tidying);
    tidying = window.setTimeout(tidy, TIDY_AFTER);
  };

  const place = () => {
    if (!session || width === 0) return;
    const { word, pos } = session.cursor;
    const at = locate(word, pos);
    if (!at) return;
    scrollTo(at.line);
    const shift = slide(at.line);
    const under = session.words[word]?.[pos] ?? " ";
    stretch = settings.get().caret === "line" ? 1 : advance(under) / advance("0");
    caretY = at.line * lineHeight;
    const x = at.x - shift;
    if (smooth && at.line === caretLine) across.to(x);
    else {
      // A glide to another line would cross the words diagonally while they scroll.
      across.jump(x);
      if (smooth && caretLine >= 0) {
        caret.animate({ opacity: [0, 1] }, { duration: 140, easing: "ease-out" });
      }
    }
    caretLine = at.line;
  };

  function layout() {
    for (const row of rows.values()) row.el.remove();
    rows.clear();
    letters.clear();
    lines = [];
    lineOf = [];
    top = 0;
    caretLine = -1;
    clearTimeout(tidying);
    if (!session || width === 0) return;
    addLines({ word: 0, from: 0 });
    down.jump(0);
    place();
    render(top + VISIBLE);
    marker?.place();
    veil?.follow();
    onLayout();
  }

  const dress = (s: Settings) => {
    el.dataset.caret = s.caret;
    smooth = s.glide && !calm.matches;
    el.dataset.glide = smooth ? "on" : "off";
  };
  dress(settings.get());
  const recheck = () => dress(settings.get());
  calm.addEventListener("change", recheck);
  const unwatch = settings.watch((next, prev) => {
    dress(next);
    if (next.caret !== prev.caret) place();
  });

  return {
    el,
    show(next, text, fresh) {
      session = next;
      targets = text.targets;
      marker?.remove();
      marker = undefined;
      veil?.remove();
      veil = undefined;
      if (text.hidden !== undefined) {
        const letter = (word: number, pos: number) => letters.get(word)?.[pos];
        veil = createVeil({ session, hidden: text.hidden, letter });
      }
      if (text.pace !== undefined) {
        marker = createMarker({ session, pace: text.pace, smooth: () => smooth, spot });
        scroller.prepend(marker.el);
      }
      layout();
      if (fresh && !calm.matches) {
        scroller.animate({ opacity: [0, 1] }, { duration: 120, easing: "ease-out" });
      }
    },
    start: () => marker?.run(),
    apply(change) {
      if (change.kind === "none") return;
      if (change.kind === "letters") paint(change.word, change.from, change.to, true);
      else {
        paintWord(change.left);
        paintWord(change.entered);
      }
      place();
      veil?.follow();
    },
    grow() {
      if (width === 0) return;
      const last = lines.length - 1;
      const start = lines[last]?.[0] ?? { word: 0, from: 0 };
      drop(last);
      lines.length = Math.max(0, last);
      addLines(start);
      for (let l = top; l <= top + VISIBLE; l++) render(l);
      // The last line has been drawn again.
      veil?.follow();
    },
    linesAhead: () => (width === 0 ? undefined : lines.length - 1 - Math.max(0, caretLine)),
    destroy() {
      sizes.disconnect();
      unwatch();
      clearTimeout(tidying);
      calm.removeEventListener("change", recheck);
      across.stop();
      down.stop();
      marker?.remove();
      veil?.remove();
    },
  };
}
