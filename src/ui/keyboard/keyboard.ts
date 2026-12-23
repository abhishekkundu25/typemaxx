/** A drawn US keyboard whose keys can carry heat (0..1) and light up when pressed. */
export interface Keyboard {
  readonly el: HTMLElement;
  /** Keys absent from the map go cold. */
  setHeat(heat: ReadonlyMap<string, number>): void;
  press(key: string, correct: boolean): void;
}

export function createKeyboard(): Keyboard {
  throw new Error("ticket 06");
}
