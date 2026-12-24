import type { Settings } from "../../settings/schema.ts";

/** The voices made with arithmetic. "creamy" is a recording. */
export type Voice = Exclude<Settings["sound"], "off" | "creamy">;

/** One decaying part of a sound: a sine at `hz`, or noise with everything below `hz` kept. */
interface Part {
  readonly kind: "tone" | "noise";
  readonly hz: number;
  readonly gain: number;
  /** Seconds to fall to about a third. */
  readonly decay: number;
  readonly delay?: number;
}

const VOICES: Readonly<Record<Voice, readonly Part[]>> = {
  // A leaf switch: a bright snap down and a fainter one as it settles.
  click: [
    { kind: "noise", hz: 9000, gain: 0.5, decay: 0.0016 },
    { kind: "tone", hz: 2700, gain: 0.16, decay: 0.004 },
    { kind: "noise", hz: 7000, gain: 0.2, decay: 0.0012, delay: 0.011 },
  ],
  // A heavy cap on a padded board: mostly body.
  thock: [
    { kind: "tone", hz: 168, gain: 0.42, decay: 0.02 },
    { kind: "tone", hz: 402, gain: 0.17, decay: 0.009 },
    { kind: "noise", hz: 1400, gain: 0.42, decay: 0.004 },
  ],
  // A fingernail on hardwood.
  tick: [
    { kind: "tone", hz: 1760, gain: 0.26, decay: 0.006 },
    { kind: "tone", hz: 4100, gain: 0.08, decay: 0.003 },
    { kind: "noise", hz: 5000, gain: 0.12, decay: 0.001 },
  ],
};

/** Laid over the voice, dropped in pitch, when the key was wrong: a dull knock that beats. */
const WRONG: readonly Part[] = [
  { kind: "tone", hz: 116, gain: 0.3, decay: 0.032 },
  { kind: "tone", hz: 139, gain: 0.24, decay: 0.028 },
];
const WRONG_PITCH = 0.55;

/** Renders one key sound as mono samples between -1 and 1. */
export function synthesise(
  voice: Voice,
  correct: boolean,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const parts = correct
    ? VOICES[voice]
    : [...VOICES[voice].map((p) => ({ ...p, hz: p.hz * WRONG_PITCH })), ...WRONG];
  const seconds = Math.max(...parts.map((p) => (p.delay ?? 0) + p.decay * 7));
  const out = new Float32Array(Math.ceil(seconds * sampleRate));
  for (const part of parts) {
    const first = Math.round((part.delay ?? 0) * sampleRate);
    const smoothing = 1 - Math.exp((-2 * Math.PI * part.hz) / sampleRate);
    let seed = 1;
    let low = 0;
    for (let i = first; i < out.length; i++) {
      const t = (i - first) / sampleRate;
      let wave: number;
      if (part.kind === "tone") {
        wave = Math.sin(2 * Math.PI * part.hz * t);
      } else {
        seed = (seed * 48271) % 2147483647;
        low += smoothing * ((seed / 2147483647) * 2 - 1 - low);
        wave = low;
      }
      // Half a millisecond of attack takes the pop off the front.
      const attack = Math.min(1, t / 0.0005);
      out[i] = (out[i] ?? 0) + wave * part.gain * attack * Math.exp(-t / part.decay);
    }
  }
  return out;
}
