import type { Session } from "../../core/session.ts";
import type { TestText } from "../../core/types.ts";
import type { Settings } from "../../settings/schema.ts";
import type { Store } from "../../settings/store.ts";

/** The typing surface: words, caret, live numbers, and the hidden field that takes input. */
export interface Stage {
  readonly el: HTMLElement;
  /** Shows a fresh text, ready for its first key. */
  load(text: TestText): void;
  focus(): void;
  /** While paused (the menu is open) keys are ignored and the clock of a run is dropped. */
  setPaused(paused: boolean): void;
  destroy(): void;
}

export interface StageOptions {
  readonly settings: Store<Settings>;
  readonly onStart: () => void;
  readonly onFinish: (session: Session, text: TestText) => void;
  /** Every accepted key, for sound and the on-screen keyboard. Must not block. */
  readonly onKey: (key: string, correct: boolean) => void;
}

export function createStage(_options: StageOptions): Stage {
  throw new Error("ticket 02");
}
