"use server";

import { revalidatePath } from "next/cache";
import { assertRole, assertSuperAdmin } from "@/lib/auth";
import * as days from "@/lib/repo/class-days";
import { saveClassWeekday as saveWeekday } from "@/lib/repo/settings";
import { calendarDaySchema, classWeekdaySchema, removeCalendarDaySchema } from "@/lib/validation/class-days";
import { toActionError, type ActionResult } from "@/lib/action-result";

function refresh() {
  for (const p of ["/admin/attendance", "/teacher/attendance", "/admin", "/teacher", "/admin/reports", "/teacher/reports", "/admin/toppers"]) revalidatePath(p);
}

/** Add a holiday or a special class day. Admins. */
export async function addCalendarDay(input: unknown): Promise<ActionResult> {
  try {
    const user = await assertRole("admin");
    const data = calendarDaySchema.parse(input);
    await days.addCalendarDay(user, data);
    refresh();
    return { ok: true, message: data.kind === "holiday" ? "Holiday added." : "Special class day added." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function removeCalendarDay(input: unknown): Promise<ActionResult> {
  try {
    const user = await assertRole("admin");
    await days.removeCalendarDay(user, removeCalendarDaySchema.parse(input));
    refresh();
    return { ok: true, message: "Removed." };
  } catch (e) {
    return toActionError(e);
  }
}

/** The weekday classes meet. Super admin (Settings). */
export async function saveClassWeekday(input: unknown): Promise<ActionResult> {
  try {
    const user = await assertSuperAdmin();
    await saveWeekday(user, classWeekdaySchema.parse(input).class_weekday);
    refresh();
    revalidatePath("/admin/settings");
    return { ok: true, message: "Class day saved." };
  } catch (e) {
    return toActionError(e);
  }
}
