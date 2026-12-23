import type { Session } from "../../core/session.ts";

/** A place in the text: `share` of the way from one character to the next. */
export interface Place {
  readonly word: number;
  /** The word's length is the separator after it. */
  readonly pos: number;
  /** 0..1 */
  readonly share: number;
}

/** The place `chars` characters into the text, separators included, or its end if that is nearer. */
export function placeAt(words: readonly string[], chars: number): Place {
  const last = Math.max(0, words.length - 1);
  let left = chars;
  for (let word = 0; word < last; word++) {
    const length = words[word]?.length ?? 0;
    if (left < length + 1) return { word, pos: Math.floor(left), share: left % 1 };
    left -= length + 1;
  }
  const end = words[last]?.length ?? 0;
  return left < end
    ? { word: last, pos: Math.floor(left), share: left % 1 }
    : { word: last, pos: end, share: 0 };
}

/** Five characters, separators included, are one word. */
const CHARS_PER_MS = 5 / 60_000;

/** A mark that runs along the words at a set speed. Only the clock of the run moves it. */
export interface Marker {
  readonly el: HTMLElement;
  /** Puts it where it belongs now. Needed after the lines have been laid out. */
  place(): void;
  /** Keeps it moving until the run ends. */
  run(): void;
  remove(): void;
}

export interface MarkerOptions {
  readonly session: Session;
  /** Words per minute. */
  readonly pace: number;
  /** False makes it step from letter to letter. */
  readonly smooth: () => boolean;
  /** Where a place is drawn, or undefined while the lines have no size. */
  readonly spot: (place: Place) => { readonly x: number; readonly y: number } | undefined;
}

export function createMarker({ session, pace, smooth, spot }: MarkerOptions): Marker {
  const el = document.createElement("div");
  el.className = "stage-marker";
  let drawn = "";
  let y = 0;
  let frame = 0;

  const place = (now = performance.now()) => {
    const at = placeAt(session.words, session.elapsed(now) * pace * CHARS_PER_MS);
    const glides = smooth();
    const to = spot(glides ? at : { ...at, share: 0 });
    if (!to) return;
    const next = `translate(${to.x}px, ${to.y}px)`;
    if (next === drawn) return;
    drawn = next;
    el.style.transform = next;
    if (glides && to.y > y) {
      el.animate({ opacity: [0, 1] }, { duration: 140, easing: "ease-out" });
    }
    y = to.y;
  };

  // It goes on after the marker has reached the end: extra letters still shift what it stands on.
  const move = (now: number) => {
    place(now);
    frame = session.phase === "running" ? requestAnimationFrame(move) : 0;
  };

  return {
    el,
    place: () => place(),
    run() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(move);
    },
    remove() {
      cancelAnimationFrame(frame);
      el.remove();
    },
  };
}
