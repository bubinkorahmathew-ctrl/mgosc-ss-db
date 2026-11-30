import "server-only";
/**
 * The school's class calendar: the class weekday (school_settings), holidays and special class
 * days, and the class days that still have no attendance. Rules: lib/class-days.ts.
 * Any active staff member reads the calendar; admins add and remove holidays and special days.
 */
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db/client";
import { academicYears, attendance, classHolidays, classes, specialClassDays } from "@/db/schema";
import { makeCalendar, missingClassDays, type ClassCalendar } from "@/lib/class-days";
import { todayISO } from "@/lib/dates";
import { classLabel } from "@/lib/format";
import { uuidv7 } from "@/lib/ids";
import { UserError } from "@/lib/user-error";
import { requireRole, teacherClassIds, type Viewer } from "./access";
import { getSettings } from "./settings";

const staff = (user: Viewer | null) => requireRole(user, "admin", "teacher");

/** The calendar (weekday, holidays, special days) for dates from `from` to `to`. */
export async function getClassCalendar(user: Viewer | null, from = "1900-01-01", to = "9999-12-31"): Promise<ClassCalendar> {
  const u = staff(user);
  const d = getDb();
  const [settings, holidays, specials] = await Promise.all([
    getSettings(u),
    d.select({ date: classHolidays.date }).from(classHolidays).where(and(gte(classHolidays.date, from), lte(classHolidays.date, to))),
    d.select({ date: specialClassDays.date }).from(specialClassDays).where(and(gte(specialClassDays.date, from), lte(specialClassDays.date, to))),
  ]);
  return makeCalendar(settings.class_weekday, holidays.map((h) => h.date), specials.map((s) => s.date));
}

export type CalendarDay = { id: string; date: string; reason: string; kind: "holiday" | "special" };

/** Holidays and special days from `from` on, oldest first (the admin's list). */
export async function listCalendarDays(user: Viewer | null, from: string): Promise<CalendarDay[]> {
  staff(user);
  const d = getDb();
  const [h, s] = await Promise.all([
    d.select({ id: classHolidays.id, date: classHolidays.date, reason: classHolidays.reason }).from(classHolidays)
      .where(gte(classHolidays.date, from)).orderBy(asc(classHolidays.date)),
    d.select({ id: specialClassDays.id, date: specialClassDays.date, reason: specialClassDays.reason }).from(specialClassDays)
      .where(gte(specialClassDays.date, from)).orderBy(asc(specialClassDays.date)),
  ]);
  return [...h.map((r) => ({ ...r, kind: "holiday" as const })), ...s.map((r) => ({ ...r, kind: "special" as const }))]
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** A holiday or special class day. A date can't be both. Admins. */
export async function addCalendarDay(user: Viewer | null, input: { kind: "holiday" | "special"; date: string; reason: string }) {
  const u = requireRole(user, "admin");
  await getDb().transaction(async (tx) => {
    const [h] = await tx.select({ id: classHolidays.id }).from(classHolidays).where(eq(classHolidays.date, input.date)).for("update");
    const [s] = await tx.select({ id: specialClassDays.id }).from(specialClassDays).where(eq(specialClassDays.date, input.date)).for("update");
    if (h || s) throw new UserError(`That date is already a ${h ? "holiday" : "special class day"}.`, { date: ["Already in the list."] });
    const table = input.kind === "holiday" ? classHolidays : specialClassDays;
    await tx.insert(table).values({ id: uuidv7(), date: input.date, reason: input.reason, createdBy: u.id });
  });
}

export async function removeCalendarDay(user: Viewer | null, input: { kind: "holiday" | "special"; id: string }) {
  requireRole(user, "admin");
  const table = input.kind === "holiday" ? classHolidays : specialClassDays;
  await getDb().delete(table).where(eq(table.id, input.id));
}

export type AttendanceGap = { classId: string; label: string; dates: string[] };

/**
 * Class days of the current academic year, up to today, on which a class has no attendance.
 * Teachers: their own classes; admins: every class of the current year. Holidays are skipped,
 * and so are days before the class was created.
 */
export async function attendanceGaps(user: Viewer | null): Promise<AttendanceGap[]> {
  const u = staff(user);
  const allowed = await teacherClassIds(u);
  if (allowed !== "all" && !allowed.length) return [];
  const d = getDb();
  const today = todayISO();
  const list = await d.select({ id: classes.id, name: classes.name, section: classes.section, createdAt: classes.createdAt, start: academicYears.startDate })
    .from(classes).innerJoin(academicYears, eq(academicYears.id, classes.academicYearId))
    .where(and(eq(academicYears.isCurrent, true), ...(allowed === "all" ? [] : [inArray(classes.id, allowed)])));
  if (!list.length) return [];
  const from = list.map((c) => c.start).sort()[0];
  const [cal, taken] = await Promise.all([
    getClassCalendar(u, from, today),
    d.selectDistinct({ classId: attendance.classId, date: attendance.date }).from(attendance)
      .where(and(inArray(attendance.classId, list.map((c) => c.id)), gte(attendance.date, from), lte(attendance.date, today))),
  ]);
  return list.map((c) => {
    const created = todayISO(c.createdAt);
    const start = created > c.start ? created : c.start;
    return { classId: c.id, label: classLabel(c), dates: missingClassDays(start, today, taken.filter((t) => t.classId === c.id).map((t) => t.date), cal) };
  }).filter((g) => g.dates.length).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}
