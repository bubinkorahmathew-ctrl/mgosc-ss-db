import "server-only";
/**
 * OVBS staff: Sunday school teachers (linked profile, their own login) or people from outside,
 * who can be given an OVBS-only login (role ovbs_teacher, set-your-password invite). Custom
 * fields are set up by the super admin. Admins manage staff.
 */
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { auditLog, ovbsClassStaff, ovbsClasses, ovbsPrograms, ovbsStaff, ovbsStaffFieldValues, ovbsStaffFields, profiles, users } from "@/db/schema";
import { AuthError } from "@/lib/auth";
import { hashPassword } from "@/lib/authn/password";
import { uuidv7 } from "@/lib/ids";
import { isRealDate, STAFF_ROLES } from "@/lib/ovbs";
import { UserError } from "@/lib/user-error";
import type { Viewer } from "../access";
import { db, requireOvbsAdmin, type Tx } from "./access";

export type StaffInput = {
  id?: string;
  /** a Sunday school teacher; their name and login come from the profile */
  profile_id: string | null;
  full_name: string; phone: string | null; email: string | null;
  home_church_or_parish: string | null; role: (typeof STAFF_ROLES)[number];
  qualification: string | null; availability_notes: string | null; special_notes: string | null; active: boolean;
  /** field id -> value as typed ("" = empty) */
  fields: Record<string, string>;
};

export async function listStaffFields(user: Viewer | null, { activeOnly = false } = {}) {
  requireOvbsAdmin(user);
  const rows = await db().select().from(ovbsStaffFields).orderBy(asc(ovbsStaffFields.sortOrder), asc(ovbsStaffFields.label));
  return activeOnly ? rows.filter((f) => f.active) : rows;
}
export type StaffField = Awaited<ReturnType<typeof listStaffFields>>[number];

/** Everyone on the OVBS staff, with login, classes (all programmes) and custom field values. */
export async function listStaff(user: Viewer | null) {
  requireOvbsAdmin(user);
  const [rows, values, classes] = await Promise.all([
    db().select({
      staff: ovbsStaff, login: users.email, loginRole: profiles.role, loginActive: profiles.active, lastLoginAt: users.lastLoginAt,
    }).from(ovbsStaff).leftJoin(profiles, eq(profiles.id, ovbsStaff.profileId)).leftJoin(users, eq(users.id, ovbsStaff.profileId))
      .orderBy(asc(ovbsStaff.fullName)),
    db().select().from(ovbsStaffFieldValues),
    db().select({ staffId: ovbsClassStaff.staffId, className: ovbsClasses.name, programName: ovbsPrograms.name })
      .from(ovbsClassStaff).innerJoin(ovbsClasses, eq(ovbsClasses.id, ovbsClassStaff.ovbsClassId))
      .innerJoin(ovbsPrograms, eq(ovbsPrograms.id, ovbsClasses.programId)),
  ]);
  return rows.map((r) => ({
    ...r.staff,
    login: r.login, loginActive: r.loginActive ?? false, ovbsOnlyLogin: r.loginRole === "ovbs_teacher", lastLoginAt: r.lastLoginAt,
    fields: Object.fromEntries(values.filter((v) => v.staffId === r.staff.id).map((v) => [v.fieldId, v.value])),
    classes: classes.filter((c) => c.staffId === r.staff.id).map((c) => `${c.className} (${c.programName})`),
  }));
}
export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number];

/** Active Sunday school teachers and admins not yet on the OVBS staff (to add as internal staff). */
export async function internalCandidates(user: Viewer | null) {
  requireOvbsAdmin(user);
  const linked = (await db().select({ id: ovbsStaff.profileId }).from(ovbsStaff)).map((r) => r.id).filter(Boolean) as string[];
  const rows = await db().select({ id: profiles.id, name: profiles.fullName, phone: profiles.phone, email: users.email })
    .from(profiles).leftJoin(users, eq(users.id, profiles.id))
    .where(and(eq(profiles.active, true), inArray(profiles.role, ["teacher", "admin", "super_admin"]))).orderBy(asc(profiles.fullName));
  return rows.filter((r) => !linked.includes(r.id));
}

function checkFields(fields: StaffField[], values: Record<string, string>): { fieldId: string; value: string }[] {
  const out: { fieldId: string; value: string }[] = [];
  const errors: Record<string, string[]> = {};
  for (const f of fields.filter((x) => x.active)) {
    const v = (values[f.id] ?? "").trim();
    if (!v) {
      if (f.required) errors[`fields.${f.id}`] = [`${f.label} is required.`];
      continue;
    }
    const bad = (f.fieldType === "number" && !/^-?\d+(\.\d+)?$/.test(v))
      || (f.fieldType === "date" && !isRealDate(v))
      || (f.fieldType === "yes_no" && v !== "yes" && v !== "no")
      || v.length > 500;
    if (bad) errors[`fields.${f.id}`] = [`${f.label}: enter a valid ${f.fieldType === "yes_no" ? "yes or no" : f.fieldType}.`];
    else out.push({ fieldId: f.id, value: v });
  }
  if (Object.keys(errors).length) throw new UserError(Object.values(errors)[0][0], errors);
  return out;
}

export async function saveStaff(user: Viewer | null, input: StaffInput): Promise<string> {
  requireOvbsAdmin(user);
  const fields = await db().select().from(ovbsStaffFields);
  const values = checkFields(fields, input.fields);
  const id = input.id ?? uuidv7();
  await db().transaction(async (tx) => {
    let name = input.full_name;
    if (input.profile_id) {
      const [p] = await tx.select({ name: profiles.fullName, role: profiles.role }).from(profiles).where(eq(profiles.id, input.profile_id));
      if (!p) throw new UserError("That teacher was not found.");
      name = p.name;
      const [other] = await tx.select({ id: ovbsStaff.id }).from(ovbsStaff).where(eq(ovbsStaff.profileId, input.profile_id));
      if (other && other.id !== input.id) throw new UserError("That person is already on the OVBS staff.");
    }
    const row = {
      profileId: input.profile_id, fullName: name, phone: input.phone, email: input.email,
      isExternal: !input.profile_id, homeChurchOrParish: input.home_church_or_parish, role: input.role,
      qualification: input.qualification, availabilityNotes: input.availability_notes, specialNotes: input.special_notes, active: input.active,
    };
    if (input.id) {
      const [s] = await tx.select({ profileId: ovbsStaff.profileId }).from(ovbsStaff).where(eq(ovbsStaff.id, input.id)).for("update");
      if (!s) throw new UserError("Staff member not found.");
      // an OVBS-only login stays linked; it can't be swapped for a teacher by editing
      const ownLogin = s.profileId && s.profileId !== input.profile_id;
      await tx.update(ovbsStaff).set(ownLogin ? { ...row, profileId: s.profileId, isExternal: true } : row).where(eq(ovbsStaff.id, input.id));
      if (ownLogin && !input.active) await endLogin(tx, s.profileId!);
    } else {
      await tx.insert(ovbsStaff).values({ id, ...row });
    }
    await tx.delete(ovbsStaffFieldValues).where(eq(ovbsStaffFieldValues.staffId, id));
    if (values.length) await tx.insert(ovbsStaffFieldValues).values(values.map((v) => ({ staffId: id, ...v })));
  });
  return id;
}

// ---------------------------------------------------------------------------
// OVBS-only logins (outside staff)
// ---------------------------------------------------------------------------

async function endLogin(tx: Tx, profileId: string) {
  const [p] = await tx.select({ role: profiles.role }).from(profiles).where(eq(profiles.id, profileId)).for("update");
  if (p?.role !== "ovbs_teacher") return; // a Sunday school teacher keeps their own login
  await tx.update(profiles).set({ active: false }).where(eq(profiles.id, profileId));
  await tx.update(users).set({ passwordChangedAt: new Date() }).where(eq(users.id, profileId));
}

/**
 * Gives outside staff an OVBS-only login (role ovbs_teacher) with this email, or re-activates it.
 * No password: the caller emails a "Set your password" invite. Returns the email to invite.
 */
export async function giveStaffLogin(user: Viewer | null, staffId: string, email: string): Promise<{ email: string; name: string }> {
  const u = requireOvbsAdmin(user);
  const hash = await hashPassword(randomBytes(32).toString("base64url"));
  let name = "";
  await db().transaction(async (tx) => {
    const [s] = await tx.select().from(ovbsStaff).where(eq(ovbsStaff.id, staffId)).for("update");
    if (!s) throw new UserError("Staff member not found.");
    if (!s.active) throw new UserError("This staff member is not active.");
    name = s.fullName;
    if (s.profileId) {
      const [p] = await tx.select({ role: profiles.role }).from(profiles).where(eq(profiles.id, s.profileId)).for("update");
      if (p?.role !== "ovbs_teacher") throw new UserError("A Sunday school teacher signs in with their own account.");
      const [login] = await tx.select({ email: users.email }).from(users).where(eq(users.id, s.profileId)).for("update");
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).for("update");
      if (taken && taken.id !== s.profileId) throw new UserError("Another account already uses this email.", { email: ["Already in use."] });
      await tx.update(profiles).set({ active: true, fullName: s.fullName, phone: s.phone }).where(eq(profiles.id, s.profileId));
      if (login) await tx.update(users).set({ email }).where(eq(users.id, s.profileId));
      else await tx.insert(users).values({ id: s.profileId, email, passwordHash: hash, passwordChangedAt: new Date(), mustChangePassword: false });
      await tx.insert(auditLog).values({ id: uuidv7(), actorId: u.id, targetId: s.profileId, action: "activate", details: { ovbs: true } });
    } else {
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).for("update");
      if (taken) throw new UserError("Another account already uses this email.", { email: ["Already in use."] });
      const pid = uuidv7();
      await tx.insert(profiles).values({ id: pid, fullName: s.fullName, phone: s.phone, role: "ovbs_teacher", active: true });
      await tx.insert(users).values({ id: pid, email, passwordHash: hash, passwordChangedAt: new Date(), mustChangePassword: false });
      await tx.update(ovbsStaff).set({ profileId: pid, email }).where(eq(ovbsStaff.id, staffId));
      await tx.insert(auditLog).values({ id: uuidv7(), actorId: u.id, targetId: pid, action: "create", details: { role: "ovbs_teacher", login: true } });
    }
  });
  return { email, name };
}

/** Ends an OVBS-only login (after the programme). Sign-ins stop at once. */
export async function endStaffLogin(user: Viewer | null, staffId: string): Promise<void> {
  const u = requireOvbsAdmin(user);
  await db().transaction(async (tx) => {
    const [s] = await tx.select({ profileId: ovbsStaff.profileId }).from(ovbsStaff).where(eq(ovbsStaff.id, staffId)).for("update");
    if (!s?.profileId) throw new UserError("This staff member has no OVBS login.");
    const [p] = await tx.select({ role: profiles.role }).from(profiles).where(eq(profiles.id, s.profileId));
    if (p?.role !== "ovbs_teacher") throw new AuthError("A Sunday school teacher's own login is managed on the Users page.");
    await endLogin(tx, s.profileId);
    await tx.insert(auditLog).values({ id: uuidv7(), actorId: u.id, targetId: s.profileId, action: "deactivate", details: { ovbs: true } });
  });
}

// ---------------------------------------------------------------------------
// Custom fields (super admin)
// ---------------------------------------------------------------------------

export type StaffFieldInput = { id?: string; label: string; field_type: "text" | "number" | "date" | "yes_no"; required: boolean; sort_order: number; active: boolean };

export async function saveStaffField(user: Viewer | null, input: StaffFieldInput): Promise<void> {
  const u = requireOvbsAdmin(user);
  if (!u.superAdmin) throw new AuthError("Only a super admin can do that.");
  const values = { label: input.label, fieldType: input.field_type, required: input.required, sortOrder: input.sort_order, active: input.active };
  if (input.id) {
    const [f] = await db().select({ type: ovbsStaffFields.fieldType }).from(ovbsStaffFields).where(eq(ovbsStaffFields.id, input.id));
    if (!f) throw new UserError("Field not found.");
    if (f.type !== input.field_type) {
      const [used] = await db().select({ id: ovbsStaffFieldValues.staffId }).from(ovbsStaffFieldValues).where(eq(ovbsStaffFieldValues.fieldId, input.id)).limit(1);
      if (used) throw new UserError("Answers are saved for this field, so its type can't change. Add a new field instead.");
    }
    await db().update(ovbsStaffFields).set(values).where(eq(ovbsStaffFields.id, input.id));
  } else {
    await db().insert(ovbsStaffFields).values({ id: uuidv7(), ...values });
  }
}

/** Deletes a field and its answers. Super admin. */
export async function deleteStaffField(user: Viewer | null, id: string): Promise<void> {
  const u = requireOvbsAdmin(user);
  if (!u.superAdmin) throw new AuthError("Only a super admin can do that.");
  await db().delete(ovbsStaffFields).where(eq(ovbsStaffFields.id, id));
}
