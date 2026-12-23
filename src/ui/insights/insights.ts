import type { Gram, RunRecord, WeakSpot } from "../../core/types.ts";

export interface InsightsOptions {
  /** Every ranked gram, worst first. */
  readonly spots: readonly WeakSpot[];
  readonly history: readonly RunRecord[];
  /** Practise exactly the picked grams. */
  readonly onDrill: (grams: readonly Gram[]) => void;
  readonly onBack: () => void;
}

export function createInsights(_options: InsightsOptions): HTMLElement {
  throw new Error("ticket 06");
}
