import type { Gram } from "./types.ts";
import { USAGE_TABLE } from "./usage-table.ts";

/** Half the lowest rate in the table. Not 0: a rare triple or a bracket is still typed now and then. */
const RARE = 0.025;

const RATES: ReadonlyMap<string, number> = new Map(
  USAGE_TABLE.trim()
    .split("\n")
    .flatMap((line) => {
      const [rate, joined = ""] = line.split(" ");
      return joined
        .split(",")
        .flatMap((grams, i) => grams.match(new RegExp(`.{${i + 1}}`, "g")) ?? [])
        .map((gram): [string, number] => [gram, Number(rate)]);
    }),
);

/** How often a gram comes up in 1,000 characters of everyday English, spaces included. */
export const usage = (gram: Gram): number => RATES.get(gram) ?? RARE;
