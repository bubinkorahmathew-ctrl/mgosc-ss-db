/**
 * OVBS rules (pure, unit-tested). Dates are "YYYY-MM-DD" calendar dates.
 * - A programme's session days are its start to end dates (6 by default), editable for skipped days.
 * - Ages are completed years on a date (the programme's first day for class suggestions).
 * - A class is suggested from the child's age and the classes' age ranges.
 */

export const DEFAULT_OVBS_DAYS = 6;
export const MAX_OVBS_DAYS = 31;

const DAY = 864e5;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function isRealDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = toTime(v);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** Every date from start to end, both included (at most MAX_OVBS_DAYS). */
export function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let t = toTime(start), stop = toTime(end); t <= stop && out.length < MAX_OVBS_DAYS; t += DAY) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/** Completed years on `on`. */
export function ageOn(dob: string, on: string): number {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

export type ClassRange = { id: string; name: string; minAge: number | null; maxAge: number | null };

/**
 * The class whose age range fits; with several, the narrowest range. Null when none fits
 * (open-ended ranges count: no minimum = from 0, no maximum = any age).
 */
export function suggestClass(age: number | null, classes: ClassRange[]): ClassRange | null {
  if (age === null) return null;
  const fits = classes.filter((c) => (c.minAge === null || age >= c.minAge) && (c.maxAge === null || age <= c.maxAge));
  if (!fits.length) return null;
  const width = (c: ClassRange) => (c.maxAge ?? 99) - (c.minAge ?? 0);
  return [...fits].sort((a, b) => width(a) - width(b) || a.name.localeCompare(b.name, undefined, { numeric: true }))[0];
}

/** Days attended (present or late) out of the programme's session days. */
export function daysAttended(marks: { status: "present" | "absent" | "late"; date: string }[], sessionDays: Iterable<string>): number {
  const days = new Set(sessionDays);
  return new Set(marks.filter((m) => m.status !== "absent" && days.has(m.date)).map((m) => m.date)).size;
}

export const STAFF_ROLES = ["class_teacher", "helper", "coordinator"] as const;
export const STAFF_ROLE_LABELS: Record<(typeof STAFF_ROLES)[number], string> = {
  class_teacher: "Class teacher", helper: "Helper", coordinator: "Coordinator",
};
export const PARTICIPANT_STATUS_LABELS = {
  pending: "Waiting for approval", registered: "Registered", attended: "Attended", withdrawn: "Withdrawn",
} as const;
export const PROGRAM_STATUS_LABELS = { planned: "Planned", ongoing: "Ongoing", completed: "Completed" } as const;
