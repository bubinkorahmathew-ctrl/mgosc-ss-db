import "server-only";
/** OVBS programmes, their session days and classes. Admins write; see access.ts for reading. */
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import {
  events, ovbsAttendance, ovbsClassStaff, ovbsClasses, ovbsParticipants, ovbsProgramDays, ovbsPrograms, ovbsStaff,
} from "@/db/schema";
import { datesBetween } from "@/lib/ovbs";
import { uuidv7 } from "@/lib/ids";
import { UserError } from "@/lib/user-error";
import type { Viewer } from "../access";
import { db, myOvbsClassIds, requireOvbsAdmin } from "./access";

export type ProgramInput = {
  name: string; year: number; start_date: string; end_date: string; venue: string | null;
  status: "planned" | "ongoing" | "completed";
};

export async function listPrograms(user: Viewer | null) {
  requireOvbsAdmin(user);
  const rows = await db().select().from(ovbsPrograms).orderBy(desc(ovbsPrograms.startDate));
  const counts = await db().select({ programId: ovbsParticipants.programId, n: count() }).from(ovbsParticipants)
    .where(sql`${ovbsParticipants.status} <> 'withdrawn'`).groupBy(ovbsParticipants.programId);
  return rows.map((p) => ({ ...p, participants: counts.find((c) => c.programId === p.id)?.n ?? 0 }));
}

/** A programme with its days and classes (with staff and strength). Admins. */
export async function getProgram(user: Viewer | null, id: string) {
  requireOvbsAdmin(user);
  const [program] = await db().select().from(ovbsPrograms).where(eq(ovbsPrograms.id, id));
  if (!program) return null;
  const [days, classes, staff, strength] = await Promise.all([
    programDays(id),
    db().select().from(ovbsClasses).where(eq(ovbsClasses.programId, id)).orderBy(asc(ovbsClasses.minAge), asc(ovbsClasses.name)),
    db().select({ classId: ovbsClassStaff.ovbsClassId, staffId: ovbsStaff.id, name: ovbsStaff.fullName, role: ovbsStaff.role })
      .from(ovbsClassStaff).innerJoin(ovbsStaff, eq(ovbsStaff.id, ovbsClassStaff.staffId))
      .innerJoin(ovbsClasses, eq(ovbsClasses.id, ovbsClassStaff.ovbsClassId)).where(eq(ovbsClasses.programId, id)),
    db().select({ classId: ovbsParticipants.ovbsClassId, n: count() }).from(ovbsParticipants)
      .where(and(eq(ovbsParticipants.programId, id), sql`${ovbsParticipants.status} <> 'withdrawn'`)).groupBy(ovbsParticipants.ovbsClassId),
  ]);
  const unassigned = strength.find((s) => s.classId === null)?.n ?? 0;
  return {
    program, days, unassigned,
    classes: classes.map((c) => ({
      ...c,
      staff: staff.filter((s) => s.classId === c.id).map((s) => ({ id: s.staffId, name: s.name, role: s.role })),
      strength: strength.find((s) => s.classId === c.id)?.n ?? 0,
    })),
  };
}
export type ProgramDetail = NonNullable<Awaited<ReturnType<typeof getProgram>>>;

export async function programDays(programId: string): Promise<string[]> {
  const rows = await db().select({ date: ovbsProgramDays.date }).from(ovbsProgramDays)
    .where(eq(ovbsProgramDays.programId, programId)).orderBy(asc(ovbsProgramDays.date));
  return rows.map((r) => r.date);
}

/** Creates the programme, its session days (start to end) and its accounting event. */
export async function createProgram(user: Viewer | null, input: ProgramInput): Promise<string> {
  const u = requireOvbsAdmin(user);
  const id = uuidv7();
  const eventId = uuidv7();
  await db().transaction(async (tx) => {
    await tx.insert(events).values({
      id: eventId, name: input.name, eventDate: input.start_date, status: input.status === "completed" ? "closed" : input.status,
      notes: "OVBS programme: fees and expenses are recorded under this event.", createdBy: u.id, updatedBy: u.id, updatedAt: new Date(),
    });
    await tx.insert(ovbsPrograms).values({
      id, name: input.name, year: input.year, startDate: input.start_date, endDate: input.end_date, venue: input.venue,
      status: input.status, eventId, createdBy: u.id,
    });
    const days = datesBetween(input.start_date, input.end_date);
    if (days.length) await tx.insert(ovbsProgramDays).values(days.map((date) => ({ programId: id, date })));
  });
  return id;
}

/**
 * Name, venue, status and year. Changing the dates rebuilds the session days, but never drops a
 * day that already has attendance.
 */
export async function updateProgram(user: Viewer | null, id: string, input: ProgramInput): Promise<void> {
  const u = requireOvbsAdmin(user);
  await db().transaction(async (tx) => {
    const [p] = await tx.select().from(ovbsPrograms).where(eq(ovbsPrograms.id, id)).for("update");
    if (!p) throw new UserError("Programme not found.");
    if (p.startDate !== input.start_date || p.endDate !== input.end_date) {
      const want = new Set(datesBetween(input.start_date, input.end_date));
      const marked = await tx.selectDistinct({ date: ovbsAttendance.sessionDate }).from(ovbsAttendance).where(eq(ovbsAttendance.programId, id));
      const lost = marked.filter((m) => !want.has(m.date));
      if (lost.length) throw new UserError(`Attendance was taken on ${lost.map((l) => l.date).join(", ")}: keep ${lost.length === 1 ? "that day" : "those days"} inside the dates.`);
      await tx.delete(ovbsProgramDays).where(eq(ovbsProgramDays.programId, id));
      if (want.size) await tx.insert(ovbsProgramDays).values([...want].map((date) => ({ programId: id, date })));
    }
    await tx.update(ovbsPrograms).set({
      name: input.name, year: input.year, startDate: input.start_date, endDate: input.end_date, venue: input.venue, status: input.status,
    }).where(eq(ovbsPrograms.id, id));
    if (p.eventId) {
      await tx.update(events).set({
        name: input.name, eventDate: input.start_date, status: input.status === "completed" ? "closed" : input.status, updatedBy: u.id, updatedAt: new Date(),
      }).where(eq(events.id, p.eventId));
    }
  });
}

/** The session days: dates within the programme, a day with attendance can't be removed. */
export async function setProgramDays(user: Viewer | null, id: string, dates: string[]): Promise<void> {
  requireOvbsAdmin(user);
  await db().transaction(async (tx) => {
    const [p] = await tx.select().from(ovbsPrograms).where(eq(ovbsPrograms.id, id)).for("update");
    if (!p) throw new UserError("Programme not found.");
    const want = [...new Set(dates)].sort();
    if (!want.length) throw new UserError("Keep at least one session day.");
    if (want.some((d) => d < p.startDate || d > p.endDate)) throw new UserError("Session days must be between the programme's start and end dates.");
    const marked = await tx.selectDistinct({ date: ovbsAttendance.sessionDate }).from(ovbsAttendance).where(eq(ovbsAttendance.programId, id));
    const lost = marked.filter((m) => !want.includes(m.date));
    if (lost.length) throw new UserError(`Attendance was taken on ${lost.map((l) => l.date).join(", ")}, so it stays a session day.`);
    await tx.delete(ovbsProgramDays).where(eq(ovbsProgramDays.programId, id));
    await tx.insert(ovbsProgramDays).values(want.map((date) => ({ programId: id, date })));
  });
}

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

export type OvbsClassInput = { id?: string; program_id: string; name: string; min_age: number | null; max_age: number | null; capacity: number | null; staff_ids: string[] };

export async function saveOvbsClass(user: Viewer | null, input: OvbsClassInput): Promise<string> {
  requireOvbsAdmin(user);
  const id = input.id ?? uuidv7();
  await db().transaction(async (tx) => {
    const [p] = await tx.select({ id: ovbsPrograms.id }).from(ovbsPrograms).where(eq(ovbsPrograms.id, input.program_id));
    if (!p) throw new UserError("Programme not found.");
    const [same] = await tx.select({ id: ovbsClasses.id }).from(ovbsClasses)
      .where(and(eq(ovbsClasses.programId, input.program_id), eq(ovbsClasses.name, input.name)));
    if (same && same.id !== input.id) throw new UserError("This programme already has a class with that name.", { name: ["Already used."] });
    const values = { name: input.name, minAge: input.min_age, maxAge: input.max_age, capacity: input.capacity };
    if (input.id) {
      const [c] = await tx.select({ programId: ovbsClasses.programId }).from(ovbsClasses).where(eq(ovbsClasses.id, input.id)).for("update");
      if (!c || c.programId !== input.program_id) throw new UserError("Class not found.");
      await tx.update(ovbsClasses).set(values).where(eq(ovbsClasses.id, input.id));
    } else {
      await tx.insert(ovbsClasses).values({ id, programId: input.program_id, ...values });
    }
    const staff = [...new Set(input.staff_ids)];
    if (staff.length) {
      const found = await tx.select({ id: ovbsStaff.id }).from(ovbsStaff).where(inArray(ovbsStaff.id, staff));
      if (found.length !== staff.length) throw new UserError("One of the chosen staff was not found.");
    }
    await tx.delete(ovbsClassStaff).where(eq(ovbsClassStaff.ovbsClassId, id));
    if (staff.length) await tx.insert(ovbsClassStaff).values(staff.map((staffId) => ({ ovbsClassId: id, staffId })));
  });
  return id;
}

/** Only a class without attendance can be deleted; its children become "no class yet". */
export async function deleteOvbsClass(user: Viewer | null, id: string): Promise<void> {
  requireOvbsAdmin(user);
  await db().transaction(async (tx) => {
    const [used] = await tx.select({ id: ovbsAttendance.id }).from(ovbsAttendance).where(eq(ovbsAttendance.ovbsClassId, id)).limit(1);
    if (used) throw new UserError("Attendance was taken in this class, so it can't be deleted.");
    await tx.update(ovbsParticipants).set({ ovbsClassId: null }).where(eq(ovbsParticipants.ovbsClassId, id));
    await tx.delete(ovbsClasses).where(eq(ovbsClasses.id, id));
  });
}

/** The classes this user works in, with their programme (staff pages). */
export async function myOvbsClasses(user: Viewer | null) {
  const ids = await myOvbsClassIds(user);
  if (ids !== "all" && !ids.length) return [];
  const rows = await db().select({
    id: ovbsClasses.id, name: ovbsClasses.name, programId: ovbsPrograms.id, programName: ovbsPrograms.name,
    status: ovbsPrograms.status, startDate: ovbsPrograms.startDate,
  }).from(ovbsClasses).innerJoin(ovbsPrograms, eq(ovbsPrograms.id, ovbsClasses.programId))
    .where(ids === "all" ? undefined : inArray(ovbsClasses.id, ids))
    .orderBy(desc(ovbsPrograms.startDate), asc(ovbsClasses.minAge), asc(ovbsClasses.name));
  return rows;
}
