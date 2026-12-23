import type { RunRecord, TestResult, TestText, WeakSpot } from "../../core/types.ts";

export interface ResultsOptions {
  readonly result: TestResult;
  readonly record: RunRecord;
  readonly text: TestText;
  /** Earlier runs with the same label, oldest first. The current run is not in it. */
  readonly previous: readonly RunRecord[];
  /** Ranked before this run was learned, and after. Same gram in both: it can show movement. */
  readonly before: readonly WeakSpot[];
  readonly after: readonly WeakSpot[];
  readonly onNext: () => void;
  readonly onRepeat: () => void;
  /** Practise what is weak now. */
  readonly onTrain: () => void;
  readonly onWeakSpots: () => void;
}

export function createResults(_options: ResultsOptions): HTMLElement {
  throw new Error("ticket 06");
}
