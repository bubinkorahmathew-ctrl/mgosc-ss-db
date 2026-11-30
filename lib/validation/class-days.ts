import { z } from "zod";
import { isoDate, requiredText, uuid } from "./common";

const realDate = isoDate.refine((v) => {
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}, "Enter a valid date.");

export const calendarDaySchema = z.object({
  kind: z.enum(["holiday", "special"]),
  date: realDate,
  reason: requiredText("Reason", 200),
});

export const removeCalendarDaySchema = z.object({ kind: z.enum(["holiday", "special"]), id: uuid });

/** ISO weekday: 1 Monday ... 7 Sunday. */
export const classWeekdaySchema = z.object({ class_weekday: z.coerce.number().int().min(1).max(7) });
