import { describe, expect, it } from "vitest";
import { ageOn, datesBetween, daysAttended, isRealDate, suggestClass, MAX_OVBS_DAYS } from "@/lib/ovbs";

describe("OVBS rules", () => {
  it("lists a programme's days", () => {
    expect(datesBetween("2027-04-04", "2027-04-09")).toEqual(["2027-04-04", "2027-04-05", "2027-04-06", "2027-04-07", "2027-04-08", "2027-04-09"]);
    expect(datesBetween("2027-02-27", "2027-03-01")).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
    expect(datesBetween("2027-04-09", "2027-04-04")).toEqual([]);
    expect(datesBetween("2027-01-01", "2027-12-31")).toHaveLength(MAX_OVBS_DAYS);
  });

  it("checks real dates", () => {
    expect(isRealDate("2027-02-28")).toBe(true);
    expect(isRealDate("2027-02-29")).toBe(false);
    expect(isRealDate("27-02-28")).toBe(false);
  });

  it("works out completed years", () => {
    expect(ageOn("2018-04-05", "2027-04-04")).toBe(8);
    expect(ageOn("2018-04-04", "2027-04-04")).toBe(9);
    expect(ageOn("2016-02-29", "2027-02-28")).toBe(10);
  });

  it("suggests the narrowest class whose ages fit", () => {
    const classes = [
      { id: "a", name: "Beginners", minAge: 4, maxAge: 6 },
      { id: "b", name: "Primary", minAge: 7, maxAge: 10 },
      { id: "c", name: "Juniors", minAge: 7, maxAge: 14 },
      { id: "d", name: "Open", minAge: null, maxAge: null },
    ];
    expect(suggestClass(5, classes)?.id).toBe("a");
    expect(suggestClass(8, classes)?.id).toBe("b");
    expect(suggestClass(12, classes)?.id).toBe("c");
    expect(suggestClass(17, classes)?.id).toBe("d");
    expect(suggestClass(17, classes.slice(0, 3))).toBeNull();
    expect(suggestClass(null, classes)).toBeNull();
  });

  it("counts days attended on session days only, late counts", () => {
    const days = ["2027-04-04", "2027-04-05", "2027-04-06"];
    expect(daysAttended([
      { date: "2027-04-04", status: "present" }, { date: "2027-04-05", status: "late" },
      { date: "2027-04-06", status: "absent" }, { date: "2027-04-10", status: "present" },
    ], days)).toBe(2);
  });
});
