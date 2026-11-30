import "server-only";
/**
 * OVBS participants: our students (linked, their details read live) or children from outside.
 * Admins see and manage everything; OVBS staff see only the limited card of their classes
 * (v_ovbs_participant_card), never the students table.
 */
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { classes, ovbsAttendance, ovbsClasses, ovbsParticipants, ovbsPrograms, prayerUnits, students, vOvbsParticipantCard } from "@/db/schema";
import { classLabel } from "@/lib/format";
import { uuidv7 } from "@/lib/ids";
import { ageOn, daysAttended, suggestClass } from "@/lib/ovbs";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/lib/user-error";
import type { Viewer } from "../access";
import { assertOvbsClass, db, requireOvbsAdmin, type Tx } from "./access";
import { programDays } from "./programs";

type Status = "pending" | "registered" | "attended" | "withdrawn";

export type ExternalChild = {
  full_name: string; dob: string; gender: "male" | "female"; parent_name: string; parent_phone: string;
  school_class: string | null; address: string | null; church_or_parish: string | null; notes: string | null;
};

async function programOf(tx: Tx | ReturnType<typeof db>, programId: string) {
  const [p] = await tx.select().from(ovbsPrograms).where(eq(ovbsPrograms.id, programId));
  if (!p) throw new UserError("Programme not found.");
  return p;
}

async function classRanges(tx: Tx | ReturnType<typeof db>, programId: string) {
  return tx.select({ id: ovbsClasses.id, name: ovbsClasses.name, minAge: ovbsClasses.minAge, maxAge: ovbsClasses.maxAge })
    .from(ovbsClasses).where(eq(ovbsClasses.programId, programId));
}

async function checkClass(tx: Tx, programId: string, classId: string | null) {
  if (!classId) return;
  const [c] = await tx.select({ programId: ovbsClasses.programId }).from(ovbsClasses).where(eq(ovbsClasses.id, classId));
  if (!c || c.programId !== programId) throw new UserError("That class is not in this programme.");
}

/** Everyone in a programme with live details for our students, class and days attended. Admins. */
export async function listParticipants(user: Viewer | null, programId: string, f: { classId?: string; q?: string; status?: Status } = {}) {
  requireOvbsAdmin(user);
  const p = await programOf(db(), programId);
  const [rows, days, marks] = await Promise.all([
    db().select({
      id: ovbsParticipants.id, classId: ovbsParticipants.ovbsClassId, className: ovbsClasses.name, studentId: ovbsParticipants.studentId,
      status: ovbsParticipants.status, fee: ovbsParticipants.feeAmount, notes: ovbsParticipants.notes,
      name: sql<string>`coalesce(${students.fullName}, ${ovbsParticipants.fullName})`,
      dob: sql<string>`coalesce(${students.dob}, ${ovbsParticipants.dob})`,
      gender: sql<"male" | "female">`coalesce(${students.gender}, ${ovbsParticipants.gender})`,
      parentName: sql<string>`coalesce(${ovbsParticipants.parentName}, ${students.fatherName})`,
      parentPhone: sql<string>`coalesce(${ovbsParticipants.parentPhone}, ${students.guardianPhone})`,
      admissionNo: students.admissionNo, ssClass: classes.name, ssSection: classes.section,
      schoolClass: sql<string | null>`coalesce(${students.schoolClass}, ${ovbsParticipants.schoolClass})`,
      church: ovbsParticipants.churchOrParish, address: sql<string | null>`coalesce(${students.address}, ${ovbsParticipants.address})`,
      ext: { fullName: ovbsParticipants.fullName, dob: ovbsParticipants.dob, gender: ovbsParticipants.gender, parentName: ovbsParticipants.parentName, parentPhone: ovbsParticipants.parentPhone, schoolClass: ovbsParticipants.schoolClass, address: ovbsParticipants.address, church: ovbsParticipants.churchOrParish },
    }).from(ovbsParticipants)
      .leftJoin(students, eq(students.id, ovbsParticipants.studentId))
      .leftJoin(classes, eq(classes.id, students.classId))
      .leftJoin(ovbsClasses, eq(ovbsClasses.id, ovbsParticipants.ovbsClassId))
      .where(and(eq(ovbsParticipants.programId, programId),
        f.classId === "none" ? isNull(ovbsParticipants.ovbsClassId) : f.classId ? eq(ovbsParticipants.ovbsClassId, f.classId) : undefined,
        f.status ? eq(ovbsParticipants.status, f.status) : undefined)),
    programDays(programId),
    db().select({ participantId: ovbsAttendance.participantId, date: ovbsAttendance.sessionDate, status: ovbsAttendance.status })
      .from(ovbsAttendance).where(eq(ovbsAttendance.programId, programId)),
  ]);
  const q = f.q?.trim().toLowerCase();
  return {
    program: p, days,
    rows: rows
      .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.admissionNo ?? "").toLowerCase().includes(q) || (r.parentPhone ?? "").includes(q))
      .map((r) => ({
        ...r,
        age: r.dob ? ageOn(r.dob, p.startDate) : null,
        ssClassLabel: r.ssClass ? classLabel({ name: r.ssClass, section: r.ssSection }) : null,
        attended: daysAttended(marks.filter((m) => m.participantId === r.id), days),
      }))
      .sort((a, b) => (a.className ?? "~").localeCompare(b.className ?? "~", undefined, { numeric: true }) || a.name.localeCompare(b.name)),
  };
}
export type ParticipantRow = Awaited<ReturnType<typeof listParticipants>>["rows"][number];

/** OVBS staff (and admins): the limited cards of one class, with days attended. */
export async function classCards(user: Viewer | null, classId: string) {
  const { programId } = await assertOvbsClass(user, classId);
  const [rows, days, marks] = await Promise.all([
    db().select().from(vOvbsParticipantCard)
      .where(and(eq(vOvbsParticipantCard.ovbsClassId, classId), notInArray(vOvbsParticipantCard.status, ["withdrawn", "pending"])))
      .orderBy(asc(vOvbsParticipantCard.fullName)),
    programDays(programId),
    db().select({ participantId: ovbsAttendance.participantId, date: ovbsAttendance.sessionDate, status: ovbsAttendance.status })
      .from(ovbsAttendance).where(eq(ovbsAttendance.ovbsClassId, classId)),
  ]);
  return {
    days,
    cards: rows.map((r) => ({
      id: r.id!, name: r.fullName ?? "", age: r.ageYears, gender: r.gender, className: r.className,
      parentName: r.parentName, parentPhone: r.parentPhone, notes: r.notes, isStudent: Boolean(r.isStudent),
      attended: daysAttended(marks.filter((m) => m.participantId === r.id), days),
    })),
  };
}

/**
 * Active students not yet in the programme, with age on its first day, for the bulk picker.
 * Filters: Sunday school class, age range, prayer unit. Admins.
 */
export async function studentCandidates(user: Viewer | null, programId: string, f: { classId?: string; minAge?: number; maxAge?: number; prayerUnitId?: string }) {
  requireOvbsAdmin(user);
  const p = await programOf(db(), programId);
  const enrolled = db().select({ id: ovbsParticipants.studentId }).from(ovbsParticipants)
    .where(and(eq(ovbsParticipants.programId, programId), sql`${ovbsParticipants.studentId} is not null`));
  const rows = await db().select({
    id: students.id, name: students.fullName, admissionNo: students.admissionNo, dob: students.dob,
    className: classes.name, section: classes.section, unit: prayerUnits.name,
  }).from(students).leftJoin(classes, eq(classes.id, students.classId)).leftJoin(prayerUnits, eq(prayerUnits.id, students.prayerUnitId))
    .where(and(eq(students.status, "active"), notInArray(students.id, enrolled),
      f.classId ? eq(students.classId, f.classId) : undefined, f.prayerUnitId ? eq(students.prayerUnitId, f.prayerUnitId) : undefined))
    .orderBy(asc(students.fullName)).limit(2000);
  return rows.map((s) => ({ ...s, age: ageOn(s.dob, p.startDate), classLabel: s.className ? classLabel({ name: s.className, section: s.section }) : "" }))
    .filter((s) => (f.minAge === undefined || s.age >= f.minAge) && (f.maxAge === undefined || s.age <= f.maxAge));
}

/**
 * Adds students to the programme. classId: a class, null (decide later) or "suggest" (each
 * child's class from their age). A student already in the programme is refused.
 */
export async function enrolStudents(user: Viewer | null, programId: string, studentIds: string[], classId: string | null | "suggest"): Promise<number> {
  const u = requireOvbsAdmin(user);
  const ids = [...new Set(studentIds)];
  if (!ids.length) throw new UserError("Choose at least one student.");
  await db().transaction(async (tx) => {
    const p = await programOf(tx, programId);
    if (classId !== "suggest") await checkClass(tx, programId, classId);
    const found = await tx.select({ id: students.id, dob: students.dob, status: students.status }).from(students).where(inArray(students.id, ids));
    if (found.length !== ids.length || found.some((s) => s.status !== "active")) throw new UserError("One of the chosen students was not found or is not active.");
    const already = await tx.select({ id: ovbsParticipants.studentId }).from(ovbsParticipants)
      .where(and(eq(ovbsParticipants.programId, programId), inArray(ovbsParticipants.studentId, ids))).for("update");
    if (already.length) throw new UserError(`${already.length === 1 ? "One student is" : `${already.length} students are`} already in this programme.`);
    const ranges = classId === "suggest" ? await classRanges(tx, programId) : [];
    await tx.insert(ovbsParticipants).values(found.map((s) => ({
      id: uuidv7(), programId, studentId: s.id, status: "registered" as const, createdBy: u.id,
      ovbsClassId: classId === "suggest" ? suggestClass(ageOn(s.dob, p.startDate), ranges)?.id ?? null : classId,
    })));
  });
  return ids.length;
}

/** A child from outside. classId null = suggested from age. */
export async function addExternalChild(user: Viewer | null, programId: string, child: ExternalChild, classId: string | null, fee: string | null): Promise<string> {
  const u = requireOvbsAdmin(user);
  const id = uuidv7();
  await db().transaction(async (tx) => {
    const p = await programOf(tx, programId);
    await checkClass(tx, programId, classId);
    const cls = classId ?? suggestClass(ageOn(child.dob, p.startDate), await classRanges(tx, programId))?.id ?? null;
    await tx.insert(ovbsParticipants).values({ id, programId, ovbsClassId: cls, ...externalColumns(child), feeAmount: fee, status: "registered", createdBy: u.id });
  });
  return id;
}

const externalColumns = (c: ExternalChild) => ({
  fullName: c.full_name, dob: c.dob, gender: c.gender, parentName: c.parent_name, parentPhone: c.parent_phone,
  schoolClass: c.school_class, address: c.address, churchOrParish: c.church_or_parish, notes: c.notes,
});

/** Class, status, fee and notes; an outside child's details too. Admins. */
export async function updateParticipant(user: Viewer | null, id: string, input: {
  class_id: string | null; status: Status; fee: string | null; notes: string | null; child?: ExternalChild;
}): Promise<void> {
  requireOvbsAdmin(user);
  await db().transaction(async (tx) => {
    const [r] = await tx.select().from(ovbsParticipants).where(eq(ovbsParticipants.id, id)).for("update");
    if (!r) throw new UserError("Participant not found.");
    // moving class is fine: past attendance keeps the class it was taken in
    await checkClass(tx, r.programId, input.class_id);
    await tx.update(ovbsParticipants).set({
      ovbsClassId: input.class_id, status: input.status, feeAmount: input.fee, notes: input.notes,
      ...(r.studentId || !input.child ? {} : externalColumns(input.child)),
    }).where(eq(ovbsParticipants.id, id));
  });
}

/** Moves several children to a class (or "no class yet"). Admins. */
export async function moveParticipants(user: Viewer | null, programId: string, ids: string[], classId: string | null): Promise<void> {
  requireOvbsAdmin(user);
  await db().transaction(async (tx) => {
    await checkClass(tx, programId, classId);
    await tx.update(ovbsParticipants).set({ ovbsClassId: classId })
      .where(and(eq(ovbsParticipants.programId, programId), inArray(ovbsParticipants.id, ids)));
  });
}

/** Only a child with no attendance can be removed; otherwise mark them withdrawn. Admins. */
export async function removeParticipant(user: Viewer | null, id: string): Promise<void> {
  requireOvbsAdmin(user);
  await db().transaction(async (tx) => {
    const [marked] = await tx.select({ id: ovbsAttendance.id }).from(ovbsAttendance).where(eq(ovbsAttendance.participantId, id)).limit(1);
    if (marked) throw new UserError("Attendance was taken for this child: mark them withdrawn instead.");
    await tx.delete(ovbsParticipants).where(eq(ovbsParticipants.id, id));
  });
}

/** Today's date is inside the programme (for "today" defaults). */
export const isRunning = (p: { startDate: string; endDate: string }) => {
  const t = todayISO();
  return t >= p.startDate && t <= p.endDate;
};

