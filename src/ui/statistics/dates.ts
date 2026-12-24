import { addDays, midnight, type Span } from "../../core/statistics.ts";

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", options);
const LONG = format({ day: "numeric", month: "long" });
const LONG_YEAR = format({ day: "numeric", month: "long", year: "numeric" });
const MONTH = format({ month: "short" });
const MONTH_YEAR = format({ month: "short", year: "numeric" });
export const CLOCK = format({ hour: "2-digit", minute: "2-digit" });
export const SHORT = format({ day: "numeric", month: "short" });
export const WEEKDAY = format({ weekday: "short", day: "numeric", month: "short" });

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const yearOf = (at: number): number => new Date(at).getFullYear();

/** A day in full. The year is said only when it is not the current one. */
export const dayWords = (at: number, now: number): string =>
  (yearOf(at) === yearOf(now) ? LONG : LONG_YEAR).format(at);

export function spanWords({ from, to }: Span, now: number): string {
  const last = addDays(to, -1);
  if (last <= from) return dayWords(from, now);
  if (yearOf(from) !== yearOf(last)) {
    return `${LONG_YEAR.format(from)} to ${LONG_YEAR.format(last)}`;
  }
  const sameMonth = new Date(from).getMonth() === new Date(last).getMonth();
  return `${sameMonth ? new Date(from).getDate() : LONG.format(from)} to ${dayWords(last, now)}`;
}

/** "March", or "March 2025" when that was another year. */
export const monthWords = (at: number, now: number): string =>
  format({ month: "long", ...(yearOf(at) !== yearOf(now) && { year: "numeric" }) }).format(at);

export function durationWords(minutes: number): string {
  const seconds = Math.round(minutes * 60);
  if (minutes > 0 && seconds < 60) return `${Math.max(1, seconds)} s`;
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  return `${Math.floor(whole / 60)} h${whole % 60 ? ` ${whole % 60} min` : ""}`;
}

export interface DateTick {
  readonly at: number;
  readonly text: string;
}

/** Dates below the line: the finest step of the calendar with at least `apart` between two. */
export function dateTicks({ from, to }: Span, apart: number): readonly DateTick[] {
  const ticks: DateTick[] = [];
  const add = (at: number, text: string): void => {
    // An hour the clocks skip is the same moment as the next.
    if (at >= from && at <= to && at !== ticks.at(-1)?.at) ticks.push({ at, text });
  };
  const hours = [1, 3, 6, 12].find((n) => n * HOUR >= apart);
  const days = [1, 2, 7, 14].find((n) => n * DAY >= apart);
  const months = [1, 2, 3, 6, 12, 24, 60].find((n) => n * 30 * DAY >= apart) ?? 120;
  if (hours) {
    for (let day = midnight(from); day <= to; day = addDays(day, 1)) {
      for (let hour = 0; hour < 24; hour += hours) {
        const at = new Date(day).setHours(hour);
        add(at, hour === 0 ? SHORT.format(at) : CLOCK.format(at));
      }
    }
  } else if (days) {
    // Weeks begin on a Monday.
    const back = days >= 7 ? (new Date(from).getDay() + 6) % 7 : 0;
    for (let at = addDays(midnight(from), -back); at <= to; at = addDays(at, days)) {
      add(at, SHORT.format(at));
    }
  } else {
    const start = new Date(from);
    const first = start.getMonth() - (start.getMonth() % Math.min(months, 12));
    for (let m = first; ; m += months) {
      const at = new Date(start.getFullYear(), m).getTime();
      if (at > to) break;
      add(at, (new Date(at).getMonth() === 0 ? MONTH_YEAR : MONTH).format(at));
    }
  }
  return ticks;
}
