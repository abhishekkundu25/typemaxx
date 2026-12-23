import type { Settings } from "../settings/schema.ts";
import type { Gram, TestText, WeaknessModel } from "./types.ts";

export interface Quote {
  readonly text: string;
  readonly source: string;
}

/** Returns 0 ≤ n < 1. Injected so every generated text can be reproduced in a test. */
export type Random = () => number;

export interface Library {
  /** The chosen word list, most common first. */
  readonly words: readonly string[];
  /** The widest English list. Adapt and drill search it for words that hold a gram. */
  readonly vocabulary: readonly string[];
  readonly quotes: readonly Quote[];
}

/** The text for the current settings. In adapt mode the model picks the targets. */
export function createText(
  _settings: Settings,
  _library: Library,
  _model: WeaknessModel,
  _random: Random,
): TestText {
  throw new Error("ticket 03");
}

/** A text that trains exactly the given grams: each on its own, then inside real words. */
export function createDrill(
  _grams: readonly Gram[],
  _library: Library,
  _count: number,
  _random: Random,
): TestText {
  throw new Error("ticket 03");
}
