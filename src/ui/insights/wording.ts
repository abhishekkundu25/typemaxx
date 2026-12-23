import type { RunRecord, WeakSpot } from "../../core/types.ts";
import { listed, missShare, plural, tenth, whole } from "../results/wording.ts";

const NOUNS: Readonly<Record<number, string>> = { 1: "letter", 2: "pair", 3: "triple" };

export function costWords(spot: WeakSpot): string {
  const typical = `your typical ${NOUNS[spot.gram.length] ?? "gram"}`;
  const cost = Math.round(spot.drag);
  if (cost > 0) return `Costs you ${cost} ms more than ${typical}, every time.`;
  return cost < 0 ? `${-cost} ms quicker than ${typical}.` : `As quick as ${typical}.`;
}

/** What that adds up to in everyday English. Undefined for a gram that costs nothing there. */
export function everydayWords({ cost }: WeakSpot): string | undefined {
  if (cost <= 0) return undefined;
  const time = cost < 100 ? "under 0.1 s" : `about ${tenth(cost / 1000)} s`;
  return `${time} in every 1,000 characters`;
}

export function missWords(rate: number): string {
  if (rate <= 0) return "never";
  const share = missShare(rate);
  return rate >= 0.02 && rate <= 0.5 ? `${share}, 1 in ${Math.round(1 / rate)}` : share;
}

/** Pace now against pace when the gram first had enough evidence to rank. */
export function paceWords(spot: WeakSpot): string {
  const { startPace, pace } = spot.stat;
  const now = `${whole(pace)} ms`;
  return startPace !== undefined && Math.abs(startPace - pace) >= 2
    ? `${now}, was ${whole(startPace)}`
    : now;
}

export function progressWords(spot: WeakSpot): string {
  const { startPace, pace } = spot.stat;
  if (startPace === undefined) return "too new to say";
  const gain = Math.round(startPace) - Math.round(pace);
  if (Math.abs(gain) < 2) return "same pace";
  return `${Math.abs(gain)} ms ${gain > 0 ? "faster" : "slower"}`;
}

export function lettersWords(worstLetters: readonly WeakSpot[]): string {
  if (worstLetters.length === 0) return "No single letter stands out.";
  const names = worstLetters.map((s) => s.gram);
  const costs = worstLetters.map((s) => whole(s.drag));
  const verb = names.length === 1 ? "costs" : "cost";
  return `${listed(names)} ${verb} you most: ${listed(costs)} ms over your typical letter.`;
}

const WINDOW = 10;

export function historyWords(history: readonly RunRecord[]): string {
  const mean = (runs: readonly RunRecord[]): number =>
    runs.reduce((sum, r) => sum + r.wpm, 0) / runs.length;
  if (history.length === 0) return "No runs yet.";
  if (history.length === 1) {
    return `One run so far, ${whole(mean(history))} wpm. The line starts with the second.`;
  }
  if (history.length < WINDOW + 3) {
    return `${plural(history.length, "run")} so far, ${whole(mean(history))} wpm on average.`;
  }
  const recent = history.slice(-WINDOW);
  const earlier = history.slice(-2 * WINDOW, -WINDOW);
  const now = Math.round(mean(recent));
  const change = now - Math.round(mean(earlier));
  const against = `the ${earlier.length} before`;
  const trend =
    change === 0
      ? `level with ${against}`
      : `${Math.abs(change)} ${change > 0 ? "up" : "down"} on ${against}`;
  return `${now} wpm over your last ${WINDOW} runs, ${trend}.`;
}
