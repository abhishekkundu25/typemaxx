import type { Session } from "./session.ts";
import type { TestResult } from "./types.ts";

/** Net words per minute: five correct characters, spaces included, are one word. */
export function speed(_correctChars: number, _elapsedMs: number): number {
  throw new Error("ticket 02");
}

export function measure(_session: Session): TestResult {
  throw new Error("ticket 02");
}
