import "server-only";
/**
 * OVBS attendance: one mark per child per session day, only on the programme's session days,
 * only for children in the class. Admins and the class's OVBS staff.
 */
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { ovbsAttendance, ovbsParticipants, vOvbsParticipantCard } from "@/db/schema";
import { uuidv7 } from "@/lib/ids";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/lib/user-error";
import type { Viewer } from "../access";
import { assertOvbsClass, db, requireOvbsAdmin } from "./access";
import { programDays } from "./programs";

type Status = "present" | "absent" | "late";

/** The day sheet: children of the class, and what is saved for that day. */
export async function ovbsDaySheet(user: Viewer | null, classId: string, date: string) {
  const { programId } = await assertOvbsClass(user, classId);
  const days = await programDays(programId);
  if (!days.includes(date)) throw new UserError("That date is not a session day of this programme.");
  const [children, saved] = await Promise.all([
    db().select({ id: vOvbsParticipantCard.id, name: vOvbsParticipantCard.fullName }).from(vOvbsParticipantCard)
      .where(and(eq(vOvbsParticipantCard.ovbsClassId, classId), notInArray(vOvbsParticipantCard.status, ["withdrawn", "pending"])))
      .orderBy(vOvbsParticipantCard.fullName),
    db().select({ participantId: ovbsAttendance.participantId, status: ovbsAttendance.status, remark: ovbsAttendance.remark })
      .from(ovbsAttendance).where(and(eq(ovbsAttendance.ovbsClassId, classId), eq(ovbsAttendance.sessionDate, date))),
  ]);
  return {
    children: children.map((c) => ({ id: c.id!, name: c.name ?? "" })),
    saved: Object.fromEntries(saved.map((s) => [s.participantId, { status: s.status, remark: s.remark }])),
  };
}

/** How many children of the class have a mark on each session day. */
export async function ovbsMarkedDays(user: Viewer | null, classId: string) {
  const { programId } = await assertOvbsClass(user, classId);
  const [days, rows] = await Promise.all([
    programDays(programId),
    db().select({ date: ovbsAttendance.sessionDate, marked: sql<number>`count(*)`, attended: sql<number>`sum(${ovbsAttendance.status} <> 'absent')` })
      .from(ovbsAttendance).where(eq(ovbsAttendance.ovbsClassId, classId)).groupBy(ovbsAttendance.sessionDate),
  ]);
  return { days, marked: Object.fromEntries(rows.map((r) => [r.date, { marked: Number(r.marked), attended: Number(r.attended) }])) };
}

/** Session days of a programme that already have attendance (they can't be removed). Admins. */
export async function markedProgramDays(user: Viewer | null, programId: string): Promise<string[]> {
  requireOvbsAdmin(user);
  const rows = await db().selectDistinct({ date: ovbsAttendance.sessionDate }).from(ovbsAttendance).where(eq(ovbsAttendance.programId, programId));
  return rows.map((r) => r.date);
}

/** Saves one class's day in one transaction. Children marked present or late become "attended". */
export async function saveOvbsAttendance(user: Viewer | null, classId: string, date: string,
  entries: { participant_id: string; status: Status; remark: string | null }[]): Promise<void> {
  const { programId } = await assertOvbsClass(user, classId);
  const u = user!;
  if (!entries.length) throw new UserError("Nothing to save.");
  if (date > todayISO()) throw new UserError("Attendance can't be saved for a day that hasn't come yet.");
  await db().transaction(async (tx) => {
    const days = await programDays(programId);
    if (!days.includes(date)) throw new UserError("That date is not a session day of this programme.");
    const ids = [...new Set(entries.map((e) => e.participant_id))];
    if (ids.length !== entries.length) throw new UserError("A child is listed twice.");
    const inClass = await tx.select({ id: ovbsParticipants.id }).from(ovbsParticipants)
      .where(and(inArray(ovbsParticipants.id, ids), eq(ovbsParticipants.ovbsClassId, classId), notInArray(ovbsParticipants.status, ["withdrawn", "pending"])))
      .for("update");
    if (inClass.length !== ids.length) throw new UserError("One of the children is not in this class.");
    const now = new Date();
    for (const e of entries) {
      await tx.insert(ovbsAttendance).values({
        id: uuidv7(), programId, ovbsClassId: classId, participantId: e.participant_id, sessionDate: date,
        status: e.status, remark: e.remark, markedBy: u.id, updatedAt: now,
      }).onDuplicateKeyUpdate({ set: { ovbsClassId: classId, status: e.status, remark: e.remark, markedBy: u.id, updatedAt: now } });
    }
    const came = entries.filter((e) => e.status !== "absent").map((e) => e.participant_id);
    if (came.length) {
      await tx.update(ovbsParticipants).set({ status: "attended" })
        .where(and(inArray(ovbsParticipants.id, came), eq(ovbsParticipants.status, "registered")));
    }
  });
}
