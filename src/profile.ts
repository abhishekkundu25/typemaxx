import { type CustomText, parseCustom } from "./core/custom.ts";
import { mergeGrown } from "./core/merge.ts";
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

/** What a file brings. The parts that its version did not export yet are absent. */
export type Imported = Omit<Profile, "custom" | "weeks"> & Partial<Profile>;

/** Years of daily practice. About 2.2 MB, and browsers give a site 5 MB of localStorage. */
const KEPT = 10_000;

export const keepRun = (history: readonly RunRecord[], run: RunRecord): readonly RunRecord[] =>
  [...history, run].slice(-KEPT);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const amount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
/** Later than this is no date for a browser, and asking for its day throws. */
const LAST_DATE = 8.64e15;
const share = (v: unknown): v is number => amount(v) && v <= 1;

function parseRun(raw: unknown): RunRecord[] {
  if (!isRecord(raw)) return [];
  const { when, label, wpm, raw: rawSpeed, accuracy, consistency, duration } = raw;
  if (
    typeof label !== "string" ||
    !amount(when) ||
    when > LAST_DATE ||
    !amount(wpm) ||
    !amount(rawSpeed)
  )
    return [];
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

export const mergeHistory = mergeGrown<RunRecord>(KEPT);

export const exportProfile = (profile: Profile): string =>
  JSON.stringify({ app: "typemaxx", version: 1, ...profile });

/** In any order of names. */
const same = (a: unknown, b: unknown): boolean => {
  if (!isRecord(a) || !isRecord(b)) return a === b;
  const names = Object.keys(a);
  return (
    Array.isArray(a) === Array.isArray(b) &&
    names.length === Object.keys(b).length &&
    names.every((name) => same(a[name], b[name]))
  );
};

/**
 * A text in a file as it is read today. Up to version 0.10.2 it could have two spaces in a row, and
 * without them the place may be past the end. Then it starts over, and nothing is lost.
 */
const asRead = (stored: unknown, { at }: CustomText) =>
  isRecord(stored) && typeof stored.text === "string"
    ? { ...stored, text: stored.text.replace(/ +/g, " "), at }
    : stored;

/**
 * Undefined when the text is not an export of ours, or not one that can be read to the last entry:
 * an import replaces what the typist has, so nothing may be dropped on the way. Only settings that
 * are unknown fall back. Files from when the site was fettle are ours.
 */
export function importProfile(text: string): Imported | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(raw)) return undefined;
  const { app, version, settings, ...parts } = raw;
  if (version !== 1 || (app !== "typemaxx" && app !== "fettle")) return undefined;
  if (!isRecord(settings) || Array.isArray(settings)) return undefined;
  const custom = "custom" in parts && parseCustom(parts.custom);
  const read = {
    model: parseModel(parts.model),
    history: parseHistory(parts.history),
    // Absent from files made before version 0.3.
    ...(custom && { custom }),
    // Absent from files made before version 0.7.
    ...("weeks" in parts && { weeks: parseWeeks(parts.weeks) }),
  };
  const held = custom ? { ...parts, custom: asRead(parts.custom, custom) } : parts;
  return same(read, held) ? { settings: parseSettings(settings), ...read } : undefined;
}
