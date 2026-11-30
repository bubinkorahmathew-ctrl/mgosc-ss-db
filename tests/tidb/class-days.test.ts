/**
 * Phase E, the class day, on a throwaway TiDB database: Friday is the class day (a setting, never
 * hard-coded); holidays and special class days; attendance % counts class days only; the
 * "attendance not marked" warning.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addCalendarDay, attendanceGaps, getClassCalendar, listCalendarDays, removeCalendarDay } from "@/lib/repo/class-days";
import { attendanceReport } from "@/lib/repo/reports";
import { getSettings, saveClassWeekday } from "@/lib/repo/settings";
import { classDaysBetween } from "@/lib/class-days";
import { todayISO } from "@/lib/dates";
import { createTiDbTest, IDS, type TiDbTest } from "./harness";
import { viewer } from "./viewers";

let t: TiDbTest;
const SUPER = viewer(IDS.headmaster, "super_admin");
const ADMIN = viewer(IDS.headmaster, "admin"); // same account, as a plain admin
const TEACHER = viewer(IDS.teacher1, "teacher");
let pupils: string[];

beforeAll(async () => {
  t = await createTiDbTest();
  pupils = (await t.database.query<{ id: string }>("select id from students where class_id = ? and status = 'active' order by id", [IDS.class1])).map((s) => s.id);
});
afterAll(async () => {
  await t?.destroy();
});

/** Marks every class-1 pupil on `date`: the first `present` present, the rest absent. */
async function mark(date: string, present = pupils.length) {
  for (const [i, id] of pupils.entries()) {
    await t.database.query(
      "insert into attendance (student_id, class_id, date, status, marked_by) values (?, ?, ?, ?, ?)",
      [id, IDS.class1, date, i < present ? "present" : "absent", IDS.teacher1]);
  }
}

// November 2026: Fridays 6, 13, 20, 27; Thursday 12; Wednesday 18
describe("class day setting", () => {
  it("is Friday by default, and only the super admin changes it", async () => {
    expect((await getSettings(TEACHER)).class_weekday).toBe(5);
    await expect(saveClassWeekday(ADMIN, 4)).rejects.toThrow(/super admin/);
    await expect(saveClassWeekday(SUPER, 8)).rejects.toThrow(/weekday/);
    await saveClassWeekday(SUPER, 4);
    expect((await getClassCalendar(TEACHER)).weekday).toBe(4);
    await saveClassWeekday(SUPER, 5);
  });
});

describe("holidays and special class days", () => {
  it("admins add and remove them; teachers only read; a date is one or the other", async () => {
    await expect(addCalendarDay(TEACHER, { kind: "holiday", date: "2026-11-20", reason: "x" })).rejects.toThrow(/not allowed/);
    await addCalendarDay(ADMIN, { kind: "holiday", date: "2026-11-20", reason: "National day" });
    await addCalendarDay(ADMIN, { kind: "special", date: "2026-11-18", reason: "Extra class" });
    await expect(addCalendarDay(ADMIN, { kind: "special", date: "2026-11-20", reason: "x" })).rejects.toThrow(/already a holiday/);
    const days = await listCalendarDays(TEACHER, "2026-11-01");
    expect(days.map((d) => [d.date, d.kind])).toEqual([["2026-11-18", "special"], ["2026-11-20", "holiday"]]);
    const cal = await getClassCalendar(TEACHER, "2026-11-01", "2026-11-30");
    expect(classDaysBetween("2026-11-01", "2026-11-30", cal)).toEqual(["2026-11-06", "2026-11-13", "2026-11-18", "2026-11-27"]);

    const extra = await t.database.query<{ id: string }>("select id from class_holidays where date = '2026-11-20'");
    await expect(removeCalendarDay(TEACHER, { kind: "holiday", id: extra[0].id })).rejects.toThrow(/not allowed/);
  });
});

describe("attendance percentages count class days only", () => {
  it("leaves out other weekdays and holidays, and counts special class days", async () => {
    // Friday 6: all present; Thursday 12: all absent (not a class day); Friday 13: one present;
    // Wednesday 18 (special): all present; Friday 20 (holiday): all absent; Friday 27: all present
    await mark("2026-11-06");
    await mark("2026-11-12", 0);
    await mark("2026-11-13", 1);
    await mark("2026-11-18");
    await mark("2026-11-20", 0);
    await mark("2026-11-27");

    const r = await attendanceReport(TEACHER, IDS.class1, "2026-11-01", "2026-11-30");
    expect(r.sessions).toBe(4);   // 6, 13, 18, 27
    expect(r.otherDays).toBe(2);  // 12 (Thursday), 20 (holiday)
    const first = r.rows.find((x) => x.days === 4 && x.present === 4);
    expect(first?.percentage).toBe(100);
    const others = r.rows.filter((x) => x.present === 3);
    expect(others.length).toBe(pupils.length - 1);
    expect(others[0].percentage).toBe(75);
  });

  it("follows the setting, not a hard-coded day", async () => {
    await saveClassWeekday(SUPER, 4); // Thursday
    const r = await attendanceReport(TEACHER, IDS.class1, "2026-11-01", "2026-11-30");
    expect(r.sessions).toBe(2);   // Thursday 12 and special Wednesday 18
    await saveClassWeekday(SUPER, 5);
  });
});

describe("attendance not marked", () => {
  it("lists past class days without attendance, skips holidays, per class and per role", async () => {
    await t.database.query("update classes set created_at = '2026-11-01 00:00:00' where id in (?)", [[IDS.class1, IDS.class2]]);
    const today = todayISO();
    const cal = await getClassCalendar(SUPER, "2026-11-01", today);
    const expected = classDaysBetween("2026-11-01", today, cal)
      .filter((d) => !["2026-11-06", "2026-11-13", "2026-11-18", "2026-11-27"].includes(d)).reverse();
    expect(expected).not.toContain("2026-11-20"); // the holiday

    const mine = await attendanceGaps(TEACHER);
    expect(mine.map((g) => g.classId)).not.toContain(IDS.class2); // not teacher 1's class
    expect(mine.find((g) => g.classId === IDS.class1)?.dates ?? []).toEqual(expected);

    const all = await attendanceGaps(ADMIN);
    expect(all.find((g) => g.classId === IDS.class2)?.dates).toEqual(classDaysBetween("2026-11-01", today, cal).reverse());
    await expect(attendanceGaps(null)).rejects.toThrow(/sign in/);
  });
});
