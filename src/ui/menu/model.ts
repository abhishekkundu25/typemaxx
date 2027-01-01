import { SCHEMA, type SettingKey, type Settings } from "../../settings/schema.ts";
import type { Action } from "./menu.ts";

export interface SettingRow {
  readonly kind: "setting";
  readonly id: SettingKey;
  readonly label: string;
  readonly options: readonly string[];
  /** Index of the value in force. */
  readonly current: number;
}
export interface ActionRow {
  readonly kind: "action";
  readonly id: string;
  readonly label: string;
  readonly keywords: string;
}
export type Row = SettingRow | ActionRow;

/** What a filter found in one row. */
export interface Hit<R extends Row = Row> {
  readonly row: R;
  /** Matching options, best first. Empty when the row matched by its own name. */
  readonly options: readonly number[];
  /** Lower is closer. */
  readonly distance: number;
}

const KEYS = Object.keys(SCHEMA) as SettingKey[];
const OFF_ON = ["off", "on"] as const;

/** Settings that only some modes read. A setting that is not here matters in all of them. */
const ONLY_IN: Partial<Record<SettingKey, readonly Settings["mode"][]>> = {
  seconds: ["time"],
  count: ["words", "adapt", "push", "custom"],
  quoteLength: ["quote", "ahead"],
  hidden: ["ahead"],
  words: ["time", "words", "adapt", "push"],
  punctuation: ["time", "words", "adapt", "push"],
  numbers: ["time", "words", "adapt", "push"],
  // Adapt has to see which letters are slow, and push has a marker to look at.
  hide: ["time", "words", "quote", "custom"],
};

export function applies(key: SettingKey, mode: Settings["mode"]): boolean {
  return ONLY_IN[key]?.includes(mode) ?? true;
}

/** The modes that read any of these settings, as words: "time, words or adapt". */
export function modesFor(...keys: readonly SettingKey[]): string {
  const modes = SCHEMA.mode.options.filter((mode) => keys.some((key) => applies(key, mode)));
  return modes.join(", ").replace(/, (?=\w+$)/, " or ");
}

export function optionsOf(key: SettingKey): readonly string[] {
  const setting = SCHEMA[key];
  return setting.kind === "toggle" ? OFF_ON : setting.options.map(String);
}

/** Every setting, in the order of the table, whether or not the mode reads it. */
export function settingRows(settings: Settings): readonly SettingRow[] {
  return KEYS.map((id) => {
    const options = optionsOf(id);
    const value = settings[id];
    const shown = typeof value === "boolean" ? OFF_ON[value ? 1 : 0] : String(value);
    return {
      kind: "setting",
      id,
      label: SCHEMA[id].label,
      options,
      current: options.indexOf(shown),
    };
  });
}

export function actionRows(actions: readonly Action[]): readonly ActionRow[] {
  return actions.map(({ id, label, keywords = "" }) => ({ kind: "action", id, label, keywords }));
}

export function choose(settings: Settings, key: SettingKey, option: number): Settings {
  const setting = SCHEMA[key];
  const value = setting.kind === "toggle" ? option === 1 : setting.options[option];
  return value === undefined ? settings : { ...settings, [key]: value };
}

/** The modes, as words, that have what a query asks for and the mode in use has not. */
export function elsewhere(query: string, settings: Settings): string | undefined {
  const away = settingRows(settings).filter((row) => !applies(row.id, settings.mode));
  const hits = search(away, query);
  const found = closest(hits);
  if (!found) return undefined;
  // Hidden letters are two settings with one name.
  const named = hits.filter(({ row }) => row.label === found.row.label);
  return modesFor(...named.map(({ row }) => row.id));
}

/** The next index in `among`, coming round at the ends. */
export function step(among: readonly number[], from: number, by: 1 | -1): number {
  const at = among.indexOf(from);
  if (at < 0) return among[by > 0 ? 0 : among.length - 1] ?? from;
  return among[(at + by + among.length) % among.length] ?? from;
}

const MISS = Number.POSITIVE_INFINITY;

function distance(token: string, field: string): number {
  if (field === token) return 0;
  if (field.startsWith(token)) return 1;
  if (field.split(/[\s-]/).some((word) => word.startsWith(token))) return 2;
  return token.length > 1 && field.includes(token) ? 3 : MISS;
}

/**
 * The rows a query matches, in row order. Every word of the query has to match the row's name or
 * one of its options, so "nord", "theme nord" and "punct on" all find an option. A name beats an
 * option that matches equally well, unless the query is the whole option and choosing it would
 * change something: "words" is the mode, until that mode is on. Then it is the row called words.
 */
export function search<R extends Row>(rows: readonly R[], query: string): readonly Hit<R>[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const hits: Hit<R>[] = [];
  for (const row of rows) {
    const named = tokens.map((token) =>
      Math.min(
        distance(token, row.label),
        row.kind === "action" ? distance(token, row.keywords) + 1 : MISS,
      ),
    );
    const byName = named.reduce((sum, d) => sum + d, 0);
    const found: { option: number; distance: number }[] = [];
    if (row.kind === "setting") {
      const full = tokens.join(" ");
      row.options.forEach((option, index) => {
        const own = tokens.map((token) => distance(token, option));
        const total =
          option === full
            ? index === row.current
              ? 0.25
              : -0.25
            : own.reduce((sum, d, i) => sum + Math.min(d, named[i] ?? MISS), 0) + 0.5;
        if (own.some((d) => d < MISS) && total < MISS) {
          found.push({ option: index, distance: total });
        }
      });
      found.sort((a, b) => a.distance - b.distance);
    }
    const nearest = found[0];
    if (nearest && nearest.distance < byName) {
      hits.push({ row, options: found.map((f) => f.option), distance: nearest.distance });
    } else if (byName < MISS) {
      hits.push({ row, options: [], distance: byName });
    }
  }
  return hits;
}

export function closest<R extends Row>(hits: readonly Hit<R>[]): Hit<R> | undefined {
  return hits.reduce<Hit<R> | undefined>(
    (best, hit) => (best && best.distance <= hit.distance ? best : hit),
    undefined,
  );
}
