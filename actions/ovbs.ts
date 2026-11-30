"use server";
/**
 * OVBS server actions. Every action validates its input (Zod) and checks the role; the repo
 * (lib/repo/ovbs) checks again, including which OVBS classes staff may reach.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { makeInviteLink } from "@/lib/authn/session";
import { appUrl, sendEmail } from "@/lib/email/send";
import { inviteEmail } from "@/lib/email/templates";
import * as programs from "@/lib/repo/ovbs/programs";
import * as participants from "@/lib/repo/ovbs/participants";
import * as staff from "@/lib/repo/ovbs/staff";
import { saveOvbsAttendance } from "@/lib/repo/ovbs/attendance";
import { uuid } from "@/lib/validation/common";
import {
  addChildSchema, enrolSchema, moveSchema, ovbsAttendanceSchema, ovbsClassSchema, programDaysSchema, programSchema,
  staffFieldSchema, staffLoginSchema, staffSchema, updateParticipantSchema,
} from "@/lib/validation/ovbs";
import { toActionError, type ActionResult } from "@/lib/action-result";

const refresh = () => {
  revalidatePath("/admin/ovbs", "layout");
  revalidatePath("/ovbs", "layout");
  revalidatePath("/teacher/ovbs", "layout");
};
const admin = () => assertRole("admin");
const idOnly = z.object({ id: uuid });

export async function saveProgram(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await admin();
    const { id, ...data } = programSchema.parse(input);
    if (id) await programs.updateProgram(user, id, data);
    const saved = id ?? await programs.createProgram(user, data);
    refresh();
    revalidatePath("/admin/accounts", "layout");
    return { ok: true, data: { id: saved }, message: id ? "Programme saved." : "Programme created, with its accounting event." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function saveProgramDays(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    const { program_id, dates } = programDaysSchema.parse(input);
    await programs.setProgramDays(user, program_id, dates);
    refresh();
    return { ok: true, message: "Session days saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function saveOvbsClass(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    await programs.saveOvbsClass(user, ovbsClassSchema.parse(input));
    refresh();
    return { ok: true, message: "Class saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function deleteOvbsClass(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    await programs.deleteOvbsClass(user, idOnly.parse(input).id);
    refresh();
    return { ok: true, message: "Class deleted." };
  } catch (e) {
    return toActionError(e);
  }
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

export async function saveStaff(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    await staff.saveStaff(user, staffSchema.parse(input));
    refresh();
    return { ok: true, message: "Staff saved." };
  } catch (e) {
    return toActionError(e);
  }
}

/** Gives outside staff an OVBS-only login and emails a "Set your password" link (48 hours). */
export async function giveStaffLogin(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    const { staff_id, email } = staffLoginSchema.parse(input);
    const target = await staff.giveStaffLogin(user, staff_id, email);
    refresh();
    revalidatePath("/admin/users");
    const link = await makeInviteLink(target.email);
    if (!link) return { ok: true, message: "Login ready, but no invite was sent: three links were already sent in the last hour." };
    try {
      await sendEmail({ to: link.email, ...inviteEmail({ name: target.name, link: `${appUrl()}/reset-password?token=${link.token}` }) });
      return { ok: true, message: `Login ready. Invite emailed to ${link.email}.` };
    } catch (e) {
      console.error("[ovbs] invite email failed:", e instanceof Error ? e.message : e);
      return { ok: true, message: "Login ready, but the invite email could not be sent. Try again later." };
    }
  } catch (e) {
    return toActionError(e);
  }
}

export async function endStaffLogin(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    await staff.endStaffLogin(user, idOnly.parse(input).id);
    refresh();
    revalidatePath("/admin/users");
    return { ok: true, message: "Login switched off. Their sign-ins ended." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function saveStaffField(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    await staff.saveStaffField(user, staffFieldSchema.parse(input));
    revalidatePath("/admin/settings");
    refresh();
    return { ok: true, message: "Field saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function deleteStaffField(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    await staff.deleteStaffField(user, idOnly.parse(input).id);
    revalidatePath("/admin/settings");
    refresh();
    return { ok: true, message: "Field deleted." };
  } catch (e) {
    return toActionError(e);
  }
}

// ---------------------------------------------------------------------------
// Participants
// ---------------------------------------------------------------------------

export async function enrolStudents(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    const { program_id, student_ids, class_id } = enrolSchema.parse(input);
    const n = await participants.enrolStudents(user, program_id, student_ids, class_id as string | null | "suggest");
    refresh();
    return { ok: true, message: `${n} student${n === 1 ? "" : "s"} added.` };
  } catch (e) {
    return toActionError(e);
  }
}

export async function addExternalChild(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    const { program_id, class_id, fee, child } = addChildSchema.parse(input);
    await participants.addExternalChild(user, program_id, child, class_id, fee);
    refresh();
    return { ok: true, message: `${child.full_name} added.` };
  } catch (e) {
    return toActionError(e);
  }
}

export async function updateParticipant(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    const { id, ...data } = updateParticipantSchema.parse(input);
    await participants.updateParticipant(user, id, data);
    refresh();
    return { ok: true, message: "Saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function moveParticipants(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    const { program_id, ids, class_id } = moveSchema.parse(input);
    await participants.moveParticipants(user, program_id, ids, class_id);
    refresh();
    return { ok: true, message: `${ids.length} moved.` };
  } catch (e) {
    return toActionError(e);
  }
}

export async function removeParticipant(input: unknown): Promise<ActionResult> {
  try {
    const user = await admin();
    await participants.removeParticipant(user, idOnly.parse(input).id);
    refresh();
    return { ok: true, message: "Removed." };
  } catch (e) {
    return toActionError(e);
  }
}

// ---------------------------------------------------------------------------
// Attendance (admins and the class's OVBS staff)
// ---------------------------------------------------------------------------

export async function saveOvbsDay(input: unknown): Promise<ActionResult> {
  try {
    const user = await assertRole("admin", "teacher", "ovbs_teacher");
    const { class_id, date, entries } = ovbsAttendanceSchema.parse(input);
    await saveOvbsAttendance(user, class_id, date, entries);
    refresh();
    return { ok: true, message: "Attendance saved." };
  } catch (e) {
    return toActionError(e);
  }
}
