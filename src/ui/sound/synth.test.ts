import { describe, expect, test } from "vitest";
import { synthesise } from "./synth.ts";

const RATE = 48_000;

/** Sign changes per second: a rough pitch. */
function pitch(samples: Float32Array): number {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) {
    if ((samples[i] ?? 0) > 0 !== (samples[i - 1] ?? 0) > 0) crossings++;
  }
  return (crossings * RATE) / samples.length;
}

describe.each(["click", "thock", "tick"] as const)("%s", (voice) => {
  const right = synthesise(voice, true, RATE);
  const wrong = synthesise(voice, false, RATE);

  test("is short, never clips, and starts and ends in silence", () => {
    for (const samples of [right, wrong]) {
      expect(samples.length / RATE).toBeLessThan(0.25);
      const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
      expect(peak).toBeGreaterThan(0.05);
      expect(peak).toBeLessThan(1);
      expect(samples[0]).toBe(0);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.005);
    }
  });

  test("a wrong key is lower and lasts longer", () => {
    expect(pitch(wrong)).toBeLessThan(pitch(right));
    expect(wrong.length).toBeGreaterThan(right.length);
  });
});
