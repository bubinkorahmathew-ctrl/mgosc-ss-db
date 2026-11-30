import { describe, expect, it } from "vitest";
import { DIOCESE_GROUPS, DIOCESES, matchDiocese } from "@/lib/dioceses";
import { studentSchema } from "@/lib/validation/student";

describe("dioceses", () => {
  it("has the 32 dioceses in three groups, each once", () => {
    expect(DIOCESE_GROUPS.map((g) => g.dioceses.length)).toEqual([20, 7, 5]);
    expect(new Set(DIOCESES).size).toBe(32);
  });

  it("matches typed names in any case, dash or with the word Diocese", () => {
    expect(matchDiocese("thrissur")).toBe("Thrissur");
    expect(matchDiocese("Kottarakkara – Punalur")).toBe("Kottarakkara - Punalur");
    expect(matchDiocese("kottarakkara-punalur")).toBe("Kottarakkara - Punalur");
    expect(matchDiocese("Diocese of Kunnamkulam")).toBe("Kunnamkulam");
    expect(matchDiocese("UK, Europe and Africa")).toBe("UK, Europe and Africa");
    expect(matchDiocese("Thrissur North")).toBeNull();
  });

  it("the student form keeps the list's spelling and refuses other names", () => {
    const base = {
      full_name: "Anna", dob: "2015-03-05", gender: "female", guardian_phone: "9847012345", father_phone: "9847055555",
      father_name: "Mathew", school_class: "Grade 3", prayer_unit_id: "70000000-0000-4000-8000-000000000001",
    };
    expect(studentSchema.parse({ ...base, diocese: "kunnamkulam", india_parish: " St. Mary's  Church " }))
      .toMatchObject({ diocese: "Kunnamkulam", india_parish: "St. Mary's Church" });
    expect(studentSchema.parse({ ...base, diocese: "" })).toMatchObject({ diocese: null, india_parish: null });
    expect(studentSchema.safeParse({ ...base, diocese: "Somewhere" }).error?.issues[0].message).toBe("Choose a diocese from the list.");
  });
});
