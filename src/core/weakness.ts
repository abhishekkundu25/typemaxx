import type { Stroke, WeaknessModel, WeakSpot } from "./types.ts";

export const EMPTY_MODEL: WeaknessModel = { version: 1, grams: {} };

/** Folds one finished run into the model. Pure: returns a new model. */
export function learn(
  _model: WeaknessModel,
  _words: readonly string[],
  _strokes: readonly Stroke[],
): WeaknessModel {
  throw new Error("ticket 03");
}

/** Weak spots, worst first. Grams without enough evidence are left out. */
export function rank(
  _model: WeaknessModel,
  _options?: { readonly length?: 1 | 2 | 3; readonly limit?: number },
): readonly WeakSpot[] {
  throw new Error("ticket 03");
}

/** Storage and import boundary. Anything malformed is dropped, never thrown. */
export function parseModel(_raw: unknown): WeaknessModel {
  throw new Error("ticket 03");
}
