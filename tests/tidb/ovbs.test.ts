/**
 * OVBS (Phase G1) on a throwaway TiDB database: programmes with session days and an accounting
 * event, classes, internal and outside staff (with an OVBS-only login and custom fields),
 * participants (students and outside children), attendance limited to session days, and access:
 * OVBS staff reach only their own classes' cards, never the students table.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDrizzle, type Db } from "@/db/client";
import { loadSessionUser } from "@/lib/authn/login";
import { createResetLink, resetPasswordWithLink } from "@/lib/authn/reset";
import { checkLogin } from "@/lib/authn/login";
import { myOvbsClassIds } from "@/lib/repo/ovbs/access";
import { ovbsDaySheet, saveOvbsAttendance } from "@/lib/repo/ovbs/attendance";
import { addExternalChild, classCards, enrolStudents, listParticipants, removeParticipant, studentCandidates } from "@/lib/repo/ovbs/participants";
import { createProgram, deleteOvbsClass, getProgram, saveOvbsClass, setProgramDays, updateProgram } from "@/lib/repo/ovbs/programs";
import { endStaffLogin, giveStaffLogin, saveStaff, saveStaffField, listStaffFields, type StaffInput } from "@/lib/repo/ovbs/staff";
import { createTiDbTest, IDS, type TiDbTest } from "./harness";
import { viewer } from "./viewers";

let t: TiDbTest;
let db: Db;
const SUPER = viewer(IDS.headmaster, "super_admin");
const ADMIN = viewer(IDS.headmaster, "admin");
const DAYS = ["2026-04-05", "2026-04-06", "2026-04-07", "2026-04-08", "2026-04-09", "2026-04-10"];
let programId: string;
let juniors: string;
let seniors: string;
let outsiderId: string;     // the outside teacher's ovbs_teacher login (profile id)
let kids: string[];         // participant ids in juniors

const staffInput = (over: Partial<StaffInput>): StaffInput => ({
  profile_id: null, full_name: "Outside Teacher", phone: null, email: null, home_church_or_parish: "St. Mary's, Dammam",
  role: "class_teacher", qualification: null, availability_notes: null, special_notes: null, active: true, fields: {}, ...over,
});
const child = (name: string, dob: string) => ({
  full_name: name, dob, gender: "female" as const, parent_name: "Parent", parent_phone: "+966500000000",
  school_class: "3", address: null, church_or_parish: "Visiting parish", notes: null,
});

beforeAll(async () => {
  t = await createTiDbTest();
  db = createDrizzle(t.url);
});
afterAll(async () => {
  await t?.destroy();
});

describe("OVBS end to end (G1)", () => {
  it("a programme gets 6 session days and its accounting event", async () => {
    programId = await createProgram(ADMIN, { name: "OVBS 2026", year: 2026, start_date: DAYS[0], end_date: DAYS[5], venue: "Church hall", status: "planned" });
    const p = await getProgram(ADMIN, programId);
    expect(p?.days).toEqual(DAYS);
    const [ev] = await t.database.query<{ name: string }>("select e.name from events e join ovbs_programs p on p.event_id = e.id where p.id = ?", [programId]);
    expect(ev.name).toBe("OVBS 2026");
    await expect(createProgram(viewer(IDS.teacher1, "teacher"), { name: "x", year: 2026, start_date: DAYS[0], end_date: DAYS[0], venue: null, status: "planned" }))
      .rejects.toThrow(/not allowed/);
  });

  it("classes and staff: an outside teacher with custom fields and an OVBS-only login", async () => {
    await saveStaffField(SUPER, { label: "Bible college", field_type: "text", required: true, sort_order: 1, active: true });
    await expect(saveStaffField(ADMIN, { label: "x", field_type: "text", required: false, sort_order: 0, active: true })).rejects.toThrow(/super admin/);
    const [field] = await listStaffFields(ADMIN);
    await expect(saveStaff(ADMIN, staffInput({}))).rejects.toThrow(/Bible college is required/);
    const outside = await saveStaff(ADMIN, staffInput({ fields: { [field.id]: "Orthodox Seminary" } }));
    const internal = await saveStaff(ADMIN, staffInput({ profile_id: IDS.teacher2, full_name: "", fields: { [field.id]: "-" } }));

    juniors = await saveOvbsClass(ADMIN, { program_id: programId, name: "Juniors", min_age: 4, max_age: 9, capacity: 30, staff_ids: [outside] });
    seniors = await saveOvbsClass(ADMIN, { program_id: programId, name: "Seniors", min_age: 10, max_age: 16, capacity: null, staff_ids: [internal] });

    const email = `${randomUUID()}@test.invalid`;
    await giveStaffLogin(ADMIN, outside, email);
    const [row] = await t.database.query<{ id: string; role: string }>("select p.id, p.role from users u join profiles p on p.id = u.id where u.email = ?", [email]);
    expect(row.role).toBe("ovbs_teacher");
    outsiderId = row.id;
    // the invite sets the password
    const link = await createResetLink(db, email);
    expect(await resetPasswordWithLink(db, link!.token, "outside-teacher-pass")).toBe(true);
    const login = await checkLogin(db, email, "outside-teacher-pass", { device: randomUUID(), secret: "test-secret-that-is-long-enough-1234567890" });
    expect(login).toMatchObject({ ok: true, user: { role: "ovbs_teacher" } });
    await expect(giveStaffLogin(ADMIN, internal, `${randomUUID()}@test.invalid`)).rejects.toThrow(/own account/);
  });

  it("enrols students and outside children in one class list; a student only once", async () => {
    const candidates = await studentCandidates(ADMIN, programId, {});
    expect(candidates.length).toBeGreaterThanOrEqual(5);
    const five = candidates.slice(0, 5).map((s) => s.id);
    expect(await enrolStudents(ADMIN, programId, five, juniors)).toBe(5);
    await expect(enrolStudents(ADMIN, programId, [five[0]], juniors)).rejects.toThrow(/already in this programme/);
    // the database refuses it too
    await expect(t.database.query("insert into ovbs_participants (id, program_id, student_id) values (uuid(), ?, ?)", [programId, five[0]])).rejects.toThrow(/Duplicate|duplicate/);
    expect((await studentCandidates(ADMIN, programId, {})).map((s) => s.id)).not.toContain(five[0]);

    await addExternalChild(ADMIN, programId, child("Outside One", "2018-06-01"), null, "25");  // age 7: suggested Juniors
    await addExternalChild(ADMIN, programId, child("Outside Two", "2019-01-15"), juniors, null);
    await addExternalChild(ADMIN, programId, child("Older Visitor", "2013-01-01"), null, null);  // age 13: Seniors
    const { rows } = await listParticipants(ADMIN, programId, { classId: juniors });
    expect(rows).toHaveLength(7);
    expect(rows.filter((r) => r.studentId === null).map((r) => r.name).sort()).toEqual(["Outside One", "Outside Two"]);
    expect((await listParticipants(ADMIN, programId, { classId: seniors })).rows.map((r) => r.name)).toEqual(["Older Visitor"]);
    kids = rows.map((r) => r.id);
  });

  it("the outside teacher sees only their class's cards, never students or other classes", async () => {
    const claims = { id: outsiderId, authAt: Date.now() };
    const me = await loadSessionUser(db, claims);
    expect(me?.profile.role).toBe("ovbs_teacher");
    expect(await myOvbsClassIds(me)).toEqual([juniors]);
    const { cards } = await classCards(me, juniors);
    expect(cards).toHaveLength(7);
    expect(Object.keys(cards[0]).sort()).toEqual(["age", "attended", "className", "gender", "id", "isStudent", "name", "notes", "parentName", "parentPhone"]);
    await expect(classCards(me, seniors)).rejects.toThrow(/not assigned/);
    await expect(listParticipants(me, programId)).rejects.toThrow(/not allowed/);
    expect(await t.as(outsiderId).select("students")).toEqual([]);
    expect(await t.as(outsiderId).select("marks")).toEqual([]);
    // the linked Sunday school teacher reaches Seniors only
    expect(await myOvbsClassIds(viewer(IDS.teacher2, "teacher"))).toEqual([seniors]);
    expect(await myOvbsClassIds(viewer(IDS.teacher1, "teacher"))).toEqual([]);
  });

  it("attendance only on session days, by the class's staff; days attended out of 6", async () => {
    const me = await loadSessionUser(db, { id: outsiderId, authAt: Date.now() });
    const all = (status: "present" | "absent") => kids.map((id) => ({ participant_id: id, status, remark: null }));
    await expect(saveOvbsAttendance(me, juniors, "2026-04-11", all("present"))).rejects.toThrow(/not a session day/);
    await expect(saveOvbsAttendance(viewer(IDS.teacher2, "teacher"), juniors, DAYS[0], all("present"))).rejects.toThrow(/not assigned/);
    const older = (await listParticipants(ADMIN, programId, { classId: seniors })).rows[0].id;
    await expect(saveOvbsAttendance(me, juniors, DAYS[0], [{ participant_id: older, status: "present", remark: null }])).rejects.toThrow(/not in this class/);

    for (const [i, d] of DAYS.entries()) {
      await saveOvbsAttendance(me, juniors, d, kids.map((id, k) => ({ participant_id: id, status: k === 0 && i >= 3 ? "absent" : "present", remark: null })));
    }
    // saving a day again replaces it
    await saveOvbsAttendance(me, juniors, DAYS[5], all("present"));
    const sheet = await ovbsDaySheet(me, juniors, DAYS[5]);
    expect(Object.values(sheet.saved).every((s) => s.status === "present")).toBe(true);
    const { cards } = await classCards(ADMIN, juniors);
    const byId = new Map(cards.map((c) => [c.id, c.attended]));
    expect(byId.get(kids[0])).toBe(4);
    expect(byId.get(kids[1])).toBe(6);
    const { rows } = await listParticipants(ADMIN, programId, { classId: juniors });
    expect(rows.every((r) => r.status === "attended")).toBe(true);
  });

  it("days with attendance stay; classes with attendance stay; marked children can't be removed", async () => {
    await expect(setProgramDays(ADMIN, programId, DAYS.slice(0, 5))).rejects.toThrow(/stays a session day/);
    await expect(updateProgram(ADMIN, programId, { name: "OVBS 2026", year: 2026, start_date: DAYS[1], end_date: DAYS[5], venue: null, status: "ongoing" }))
      .rejects.toThrow(/inside the dates/);
    await expect(deleteOvbsClass(ADMIN, juniors)).rejects.toThrow(/can't be deleted/);
    await expect(removeParticipant(ADMIN, kids[0])).rejects.toThrow(/withdrawn/);
  });

  it("switching off the OVBS login ends it at once", async () => {
    const [s] = await t.database.query<{ id: string }>("select id from ovbs_staff where profile_id = ?", [outsiderId]);
    const claims = { id: outsiderId, authAt: Date.now() - 1000 };
    expect(await loadSessionUser(db, claims)).not.toBeNull();
    await endStaffLogin(ADMIN, s.id);
    expect(await loadSessionUser(db, claims)).toBeNull();
  });
});
