/**
 * A real keyboard, recorded: a Rainy 75. Every key has a sound of its own, going down and coming
 * back up, and the second one is heard when the finger lets go. A wrong key sounds like any other,
 * as it does on a desk.
 */
import file from "./creamy.flac?url";
import { TAKES, type Take } from "./creamy-takes.ts";

/** Rows as they lie on the desk, for where a key is heard. */
const ROWS = ["1234567890-=", "qwertyuiop[]", "asdfghjkl;'", "zxcvbnm,./"];
const WIDTH = 0.35;
/** A tap on glass has no way back up, so the key comes up by itself. */
const TAP_MS = 80;
/** A key that has waited longer than this for the download is over. */
const STALE_MS = 400;

let buffer: AudioBuffer | undefined;
let loading: Promise<void> | undefined;

export function loadCreamy(): Promise<void> {
  loading ??= (async () => {
    listen();
    const data = await (await fetch(file)).arrayBuffer();
    // Decodes without an open audio device, which a page only gets after the first key.
    buffer = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(data);
  })().catch(() => {
    // Offline: silence now, and another try with a later key.
    loading = undefined;
  });
  return loading;
}

// ── Which key it is, and where ───────────────────────────────────────────────

/** The same key always has the same sound. Exported for its test. */
export function takeOf(key: string, random: () => number): Take | undefined {
  if (key === " " || key === "Backspace") {
    const takes = TAKES[key === " " ? "space" : "backspace"];
    return takes[Math.floor(random() * takes.length)];
  }
  const code = key.toLowerCase().codePointAt(0) ?? 0;
  // Seven has no factor in common with thirty, so letters next to each other are far apart.
  return TAKES.key[(code * 7) % TAKES.key.length];
}

function placeOf(key: string): number {
  for (const row of ROWS) {
    const at = row.indexOf(key.toLowerCase());
    if (at >= 0) return (at / (row.length - 1) - 0.5) * 2 * WIDTH;
  }
  return key === "Backspace" ? WIDTH : 0;
}

// ── Down and up ──────────────────────────────────────────────────────────────

/** The key that went down last, until something is typed with it. */
let pressed: { code: string; repeats: boolean } | undefined;
/** What sounds when a key comes up. */
const held = new Map<string, () => void>();
let listening = false;

function listen(): void {
  if (listening) return;
  listening = true;
  const first = { capture: true, passive: true } as const;
  addEventListener("keydown", (e) => (pressed = { code: e.code, repeats: e.repeat }), first);
  addEventListener(
    "keyup",
    (e) => {
      if (pressed?.code === e.code) pressed = undefined;
      held.get(e.code)?.();
      held.delete(e.code);
    },
    first,
  );
  // A key let go while another window has the keyboard never says so.
  addEventListener("blur", () => held.clear());
}

export function playCreamy(to: AudioContext, key: string): void {
  const by = pressed;
  pressed = undefined;
  if (!buffer) {
    const asked = performance.now();
    void loadCreamy().then(() => {
      if (buffer && performance.now() - asked < STALE_MS) strike(to, key, undefined);
    });
    return;
  }
  // A key that is held down has gone down once.
  if (by?.repeats) return;
  strike(to, key, by?.code || undefined);
}

function strike(to: AudioContext, key: string, code: string | undefined): void {
  const take = takeOf(key, Math.random);
  if (!take) return;
  const [press, pressLength, release, releaseLength] = take;
  const place = placeOf(key);
  // Fingers do not land twice with the same force.
  const force = 0.82 + Math.random() * 0.36;
  sound(to, press, pressLength, place, force);
  const comeUp = () => sound(to, release, releaseLength, place, 0.8 + Math.random() * 0.4);
  if (code === undefined) setTimeout(comeUp, TAP_MS);
  else held.set(code, comeUp);
}

function sound(to: AudioContext, from: number, length: number, place: number, force: number) {
  const source = to.createBufferSource();
  source.buffer = buffer ?? null;
  source.playbackRate.value = 0.985 + Math.random() * 0.03;
  const gain = new GainNode(to, { gain: force });
  source
    .connect(gain)
    .connect(new StereoPannerNode(to, { pan: place }))
    .connect(to.destination);
  source.start(0, from, length);
}
