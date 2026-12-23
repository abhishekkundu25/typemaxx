import type { Settings } from "../../settings/schema.ts";

/** Synthesised with WebAudio, so there is nothing to download. "off" does nothing. */
export function playKey(_sound: Settings["sound"], _correct: boolean): void {
  throw new Error("ticket 05");
}
