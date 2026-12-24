import type { Settings } from "../../settings/schema.ts";
import { loadCreamy, playCreamy } from "./creamy.ts";
import { synthesise, type Voice } from "./synth.ts";

let context: AudioContext | undefined;
const buffers = new Map<string, AudioBuffer>();

/** Call it early with the sound in use, so that the first key does not wait for a download. */
export function prepareSound(sound: Settings["sound"]): void {
  if (sound === "creamy") void loadCreamy();
}

/** `key` is what was typed, or "Backspace". "off" does nothing. */
export function playKey(sound: Settings["sound"], key: string, correct: boolean): void {
  if (sound === "off") return;
  if (context) {
    play(context, sound, key, correct);
    return;
  }
  // Opening the audio device can take longer than a keystroke may, so the first key does not wait.
  setTimeout(() => {
    if (typeof AudioContext === "undefined") return;
    context ??= new AudioContext({ latencyHint: "interactive" });
    play(context, sound, key, correct);
  });
}

function play(
  to: AudioContext,
  sound: Exclude<Settings["sound"], "off">,
  key: string,
  correct: boolean,
): void {
  if (to.state !== "running") void to.resume().catch(() => {});
  if (sound === "creamy") playCreamy(to, key);
  else playVoice(to, sound, correct);
}

function playVoice(to: AudioContext, voice: Voice, correct: boolean): void {
  const id = `${voice} ${correct}`;
  let buffer = buffers.get(id);
  if (!buffer) {
    const samples = synthesise(voice, correct, to.sampleRate);
    buffer = to.createBuffer(1, samples.length, to.sampleRate);
    buffer.copyToChannel(samples, 0);
    buffers.set(id, buffer);
  }
  const source = to.createBufferSource();
  source.buffer = buffer;
  // No two presses of a real key sound quite alike.
  source.playbackRate.value = 0.96 + Math.random() * 0.08;
  source.connect(to.destination);
  source.start();
}
