import { type Cleaned, CUSTOM_LIMIT } from "../../core/custom.ts";
import { listed } from "../results/wording.ts";

const number = (n: number): string => n.toLocaleString("en-GB");

export const amount = (n: number, one: string, many = `${one}s`): string =>
  `${number(n)} ${n === 1 ? one : many}`;

/** What is missing from the text, in sentences. "" when nothing is. `full`: no more fits the field. */
export function lossWords({ emoji, rare, invisible, cut }: Cleaned, full: boolean): string {
  const dropped = [
    emoji > 0 && amount(emoji, "emoji", "emoji"),
    rare > 0 && `${amount(rare, "character")} no keyboard has`,
    invisible > 0 && amount(invisible, "invisible character"),
  ].filter((part) => part !== false);
  return [
    dropped.length > 0 && `Left out: ${listed(dropped)}.`,
    cut
      ? `Cut at ${number(CUSTOM_LIMIT)} characters.`
      : full && "The field is full, so the end may be missing.",
  ]
    .filter((sentence) => sentence !== false)
    .join(" ");
}
