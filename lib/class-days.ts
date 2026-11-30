/**
 * Class days (pure, unit-tested). Classes meet on one weekday, school_settings.class_weekday
 * (ISO 1 = Monday ... 7 = Sunday; 5 = Friday). Dates are "YYYY-MM-DD" calendar dates in the
 * school's time zone; nothing here depends on the server's clock or zone.
 *
 * - A class day is a date on the class weekday that is not a holiday.
 * - A special class day (an extra class on another date) counts like a class day.
 * - A COUNTED day is a class day or special class day on which attendance was taken for the
 *   class. Attendance on any other date (or on a holiday) is kept but never counted.
 * - Sessions held = the number of counted days.
 */

export const WEEKDAYS = [
  { iso: 1, name: "Monday", short: "Mon" }, { iso: 2, name: "Tuesday", short: "Tue" },
  { iso: 3, name: "Wednesday", short: "Wed" }, { iso: 4, name: "Thursday", short: "Thu" },
  { iso: 5, name: "Friday", short: "Fri" }, { iso: 6, name: "Saturday", short: "Sat" },
  { iso: 7, name: "Sunday", short: "Sun" },
] as const;

export const DEFAULT_CLASS_WEEKDAY = 5;

export const weekdayName = (iso: number) => WEEKDAYS.find((w) => w.iso === iso)?.name ?? "Friday";

const DAY = 864e5;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

/** ISO weekday (1 Monday ... 7 Sunday) of a calendar date. */
export function isoWeekday(date: string): number {
  return new Date(toTime(date)).getUTCDay() || 7;
}

/** What the school knows about its calendar: the weekday, holidays and special class days. */
export type ClassCalendar = { weekday: number; holidays: ReadonlySet<string>; specials: ReadonlySet<string> };

export function makeCalendar(weekday: number, holidays: Iterable<string> = [], specials: Iterable<string> = []): ClassCalendar {
  return { weekday, holidays: new Set(holidays), specials: new Set(specials) };
}

/** Classes are expected that day: the class weekday or a special day, and not a holiday. */
export function isClassDay(date: string, cal: ClassCalendar): boolean {
  if (cal.holidays.has(date)) return false;
  return cal.specials.has(date) || isoWeekday(date) === cal.weekday;
}

/** Every class day from `from` to `to` (both included), oldest first. */
export function classDaysBetween(from: string, to: string, cal: ClassCalendar): string[] {
  if (to < from) return [];
  const out: string[] = [];
  const end = toTime(to);
  // the weekly days
  const start = toTime(from);
  const first = start + (((cal.weekday - isoWeekday(from)) % 7 + 7) % 7) * DAY;
  for (let t = first; t <= end; t += 7 * DAY) {
    const d = toDate(t);
    if (!cal.holidays.has(d)) out.push(d);
  }
  // plus special days on other weekdays
  for (const d of cal.specials) {
    if (d >= from && d <= to && isoWeekday(d) !== cal.weekday && !cal.holidays.has(d)) out.push(d);
  }
  return out.sort();
}

/** The latest class day on or before `today` (looks back at most a year), or null. */
export function lastClassDay(today: string, cal: ClassCalendar): string | null {
  for (let t = toTime(today), stop = t - 366 * DAY; t >= stop; t -= DAY) {
    const d = toDate(t);
    if (isClassDay(d, cal)) return d;
  }
  return null;
}

/** Of the dates attendance was taken on, those that count. */
export function countedDates(attendanceDates: Iterable<string>, cal: ClassCalendar): Set<string> {
  const out = new Set<string>();
  for (const d of attendanceDates) if (isClassDay(d, cal)) out.add(d);
  return out;
}

/** Class days from `from` to `today` on which no attendance was taken (newest first). */
export function missingClassDays(from: string, today: string, attendanceDates: Iterable<string>, cal: ClassCalendar): string[] {
  const taken = new Set(attendanceDates);
  return classDaysBetween(from, today, cal).filter((d) => !taken.has(d)).reverse();
}
