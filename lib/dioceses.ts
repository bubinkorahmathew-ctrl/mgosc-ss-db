/**
 * Dioceses of the Malankara Orthodox Syrian Church, for a student's home parish in India (or
 * abroad). Stored by name; the list is checked on the server, so only these names are saved.
 */
export const DIOCESE_GROUPS = [
  {
    label: "Kerala",
    dioceses: [
      "Thiruvananthapuram", "Kollam", "Kottarakkara - Punalur", "Adoor - Kadampanad", "Thumpamon", "Mavelikara",
      "Chengannur", "Niranam", "Nilackal", "Kottayam", "Kottayam Central", "Idukki", "Kandanad East", "Kandanad West",
      "Angamaly", "Kochi", "Thrissur", "Kunnamkulam", "Malabar", "Sulthan Bathery",
    ],
  },
  {
    label: "Outside Kerala (India)",
    dioceses: ["Brahmavar", "Madras", "Bangalore", "Bombay", "Calcutta", "Delhi", "Ahmedabad"],
  },
  {
    label: "International",
    dioceses: ["Northeast America", "Southwest America", "Canada", "UK, Europe and Africa", "Asia Pacific"],
  },
] as const;

export const DIOCESES: string[] = DIOCESE_GROUPS.flatMap((g) => [...g.dioceses]);

const key = (v: string) => v.toLowerCase().replace(/[–—-]/g, "-").replace(/\s*-\s*/g, "-").replace(/\s+/g, " ").replace(/^diocese of /, "").replace(/ diocese$/, "").trim();
const BY_KEY = new Map(DIOCESES.map((d) => [key(d), d]));

/** The list's spelling of a typed diocese name (any case, dashes or "Diocese" word), or null. */
export function matchDiocese(value: string): string | null {
  return BY_KEY.get(key(value)) ?? null;
}
