import type { Settings } from "../../settings/schema.ts";
import { synthesise, type Voice } from "./synth.ts";

interface Player {
  readonly context: AudioContext;
  readonly buffers: Map<string, AudioBuffer>;
}

let player: Player | undefined;

/** Synthesised with WebAudio, so there is nothing to download. "off" does nothing. */
export function playKey(sound: Settings["sound"], correct: boolean): void {
  if (sound === "off") return;
  if (player) {
    play(player, sound, correct);
    return;
  }
  // Opening the audio device can take longer than a keystroke may, so the first key does not wait.
  setTimeout(() => {
    if (typeof AudioContext === "undefined") return;
    player ??= { context: new AudioContext({ latencyHint: "interactive" }), buffers: new Map() };
    play(player, sound, correct);
  });
}

function play({ context, buffers }: Player, voice: Voice, correct: boolean): void {
  if (context.state !== "running") void context.resume().catch(() => {});
  const id = `${voice} ${correct}`;
  let buffer = buffers.get(id);
  if (!buffer) {
    const samples = synthesise(voice, correct, context.sampleRate);
    buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    buffers.set(id, buffer);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  // No two presses of a real key sound quite alike.
  source.playbackRate.value = 0.96 + Math.random() * 0.08;
  source.connect(context.destination);
  source.start();
}
