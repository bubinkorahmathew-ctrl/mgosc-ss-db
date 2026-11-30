import { describe, expect, it } from "vitest";
import {
  classDaysBetween, countedDates, isClassDay, isoWeekday, lastClassDay, makeCalendar, missingClassDays, weekdayName,
} from "@/lib/class-days";

// November 2026: Fridays are 6, 13, 20, 27
const friday = makeCalendar(5);

describe("class days", () => {
  it("knows ISO weekdays", () => {
    expect(isoWeekday("2026-11-27")).toBe(5); // Friday
    expect(isoWeekday("2026-11-29")).toBe(7); // Sunday
    expect(isoWeekday("2026-11-30")).toBe(1); // Monday
    expect(weekdayName(5)).toBe("Friday");
  });

  it("lists the class weekday's dates in a period, never a hard-coded day", () => {
    expect(classDaysBetween("2026-11-01", "2026-11-30", friday)).toEqual(["2026-11-06", "2026-11-13", "2026-11-20", "2026-11-27"]);
    expect(classDaysBetween("2026-11-01", "2026-11-30", makeCalendar(7))).toHaveLength(5); // Sundays 1, 8, 15, 22, 29
    expect(classDaysBetween("2026-11-07", "2026-11-12", friday)).toEqual([]);
    expect(classDaysBetween("2026-11-13", "2026-11-13", friday)).toEqual(["2026-11-13"]);
    expect(classDaysBetween("2026-12-01", "2026-11-01", friday)).toEqual([]);
  });

  it("leaves out holidays and adds special class days", () => {
    const cal = makeCalendar(5, ["2026-11-20"], ["2026-11-18", "2026-11-20"]);
    expect(classDaysBetween("2026-11-01", "2026-11-30", cal)).toEqual(["2026-11-06", "2026-11-13", "2026-11-18", "2026-11-27"]);
    expect(isClassDay("2026-11-20", cal)).toBe(false); // a holiday wins
    expect(isClassDay("2026-11-18", cal)).toBe(true);  // special Wednesday
    expect(isClassDay("2026-11-19", cal)).toBe(false);
  });

  it("counts only class-day attendance", () => {
    const cal = makeCalendar(5, ["2026-11-20"], ["2026-11-18"]);
    const taken = ["2026-11-06", "2026-11-06", "2026-11-12", "2026-11-18", "2026-11-20", "2026-11-27"];
    expect([...countedDates(taken, cal)].sort()).toEqual(["2026-11-06", "2026-11-18", "2026-11-27"]);
  });

  it("finds the most recent class day", () => {
    expect(lastClassDay("2026-11-28", friday)).toBe("2026-11-27");
    expect(lastClassDay("2026-11-27", friday)).toBe("2026-11-27");
    expect(lastClassDay("2026-11-28", makeCalendar(5, ["2026-11-27"]))).toBe("2026-11-20");
    expect(lastClassDay("2026-11-28", makeCalendar(5, [], ["2026-11-28"]))).toBe("2026-11-28");
  });

  it("lists class days without attendance, newest first, skipping holidays", () => {
    const cal = makeCalendar(5, ["2026-11-20"]);
    expect(missingClassDays("2026-11-01", "2026-11-28", ["2026-11-13"], cal)).toEqual(["2026-11-27", "2026-11-06"]);
    expect(missingClassDays("2026-11-01", "2026-11-26", ["2026-11-06", "2026-11-13"], cal)).toEqual([]);
  });
});
