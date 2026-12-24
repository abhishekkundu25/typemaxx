import { type CustomText, parseCustom } from "./core/custom.ts";
import {
  type AheadOutcome,
  type Ms,
  ms,
  type PushOutcome,
  type RunRecord,
  type WeaknessModel,
} from "./core/types.ts";
import { parseModel } from "./core/weakness.ts";
import { parseWeeks, type Week } from "./core/weeks.ts";
import { parseSettings, type Settings } from "./settings/schema.ts";

/** Everything typemaxx knows about one typist, and the shape of an export file. */
export interface Profile {
  readonly settings: Settings;
  readonly model: WeaknessModel;
  readonly history: readonly RunRecord[];
  readonly custom: CustomText;
  /** The weak spots of every week. */
  readonly weeks: readonly Week[];
}

/** Years of daily practice. About 2.2 MB, and browsers give a site 5 MB of localStorage. */
const KEPT = 10_000;

export const keepRun = (history: readonly RunRecord[], run: RunRecord): readonly RunRecord[] =>
  [...history, run].slice(-KEPT);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const amount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const share = (v: unknown): v is number => amount(v) && v <= 1;

function parseRun(raw: unknown): RunRecord[] {
  if (!isRecord(raw)) return [];
  const { when, label, wpm, raw: rawSpeed, accuracy, consistency, duration } = raw;
  if (typeof label !== "string" || !amount(when) || !amount(wpm) || !amount(rawSpeed)) return [];
  if (!share(accuracy) || !share(consistency) || !amount(duration)) return [];
  const length: Ms = ms(duration);
  const push = parsePush(raw.push);
  const ahead = parseAhead(raw.ahead);
  return [
    {
      when,
      label,
      wpm,
      raw: rawSpeed,
      accuracy,
      consistency,
      duration: length,
      ...(push && { push }),
      ...(ahead && { ahead }),
      ...(amount(raw.starts) && { starts: raw.starts }),
    },
  ];
}

function parsePush(raw: unknown): PushOutcome | undefined {
  if (!isRecord(raw) || !amount(raw.goal) || typeof raw.reached !== "boolean") return undefined;
  return { goal: raw.goal, reached: raw.reached };
}

function parseAhead(raw: unknown): AheadOutcome | undefined {
  if (!isRecord(raw) || !amount(raw.hidden) || !share(raw.peeked)) return undefined;
  return { hidden: raw.hidden, peeked: raw.peeked };
}

/** Storage boundary: broken entries are dropped, the rest are kept in order. */
export const parseHistory = (raw: unknown): readonly RunRecord[] =>
  Array.isArray(raw) ? raw.flatMap(parseRun).slice(-KEPT) : [];

/** What to store after a change. A finished run is added to what is there, readable here or not. */
export function mergeHistory(
  stored: unknown,
  prev: readonly RunRecord[],
  next: readonly RunRecord[],
): readonly unknown[] {
  const run = next.at(-1);
  const added = run !== undefined && next.at(-2) === prev.at(-1);
  return added && Array.isArray(stored) ? [...stored, run].slice(-KEPT) : next;
}

export const exportProfile = (profile: Profile): string =>
  JSON.stringify({ app: "typemaxx", version: 1, ...profile });

/** Undefined when the text is not an export of ours. Files from when the site was fettle are. */
export function importProfile(text: string): Profile | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(raw) || raw.version !== 1) return undefined;
  if (raw.app !== "typemaxx" && raw.app !== "fettle") return undefined;
  return {
    settings: parseSettings(raw.settings),
    model: parseModel(raw.model),
    history: parseHistory(raw.history),
    // Absent from files made before version 0.3.
    custom: parseCustom(raw.custom),
    // Absent from files made before version 0.7.
    weeks: parseWeeks(raw.weeks),
  };
}
