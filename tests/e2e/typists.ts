import { WORDS } from "../../src/core/text.fixture.ts";
import { seeded, typeAs } from "../../src/core/weakness.fixture.ts";
import { EMPTY_MODEL, learn } from "../../src/core/weakness.ts";

/** What the site knows after 20 runs of somebody who is slow at "th". */
export function slowAtTh() {
  const random = seeded(4);
  let model = EMPTY_MODEL;
  for (let i = 0; i < 20; i++) {
    const text = Array.from({ length: 50 }, (_, w) => WORDS[(i * 50 + w * 7) % WORDS.length] ?? "");
    model = learn(model, text, typeAs({ slow: { th: 2 } }, text, random));
  }
  return model;
}
