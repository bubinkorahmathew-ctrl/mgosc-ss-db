import "server-only";
/**
 * Who may do what in OVBS (Phase G). Admins: everything. OVBS staff with a login (an ovbs_teacher
 * account, or a Sunday school teacher linked to an ovbs_staff row) reach only the OVBS classes
 * they are assigned to: the limited participant card and attendance. Nobody else reaches OVBS.
 * Every repo function checks this itself; pages and actions also check the role.
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { ovbsClassStaff, ovbsClasses, ovbsStaff } from "@/db/schema";
import { AuthError } from "@/lib/auth";
import { isAdmin } from "@/lib/permissions";
import { requireUser, type Viewer } from "../access";

export const db = () => getDb();
export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export function requireOvbsAdmin(user: Viewer | null): Viewer {
  const u = requireUser(user);
  if (!isAdmin(u.profile.role)) throw new AuthError();
  return u;
}

/** The OVBS classes this user may work in: "all" for admins; their assigned classes (active staff) otherwise. */
export async function myOvbsClassIds(user: Viewer | null): Promise<string[] | "all"> {
  const u = requireUser(user);
  if (isAdmin(u.profile.role)) return "all";
  if (u.profile.role !== "teacher" && u.profile.role !== "ovbs_teacher") return [];
  const rows = await db().select({ id: ovbsClassStaff.ovbsClassId }).from(ovbsClassStaff)
    .innerJoin(ovbsStaff, eq(ovbsStaff.id, ovbsClassStaff.staffId))
    .where(and(eq(ovbsStaff.profileId, u.id), eq(ovbsStaff.active, true)));
  return rows.map((r) => r.id);
}

/** Throws unless the user may work in this OVBS class; returns its programme id. */
export async function assertOvbsClass(user: Viewer | null, classId: string): Promise<{ programId: string }> {
  const ids = await myOvbsClassIds(user);
  if (ids !== "all" && !ids.includes(classId)) throw new AuthError("That OVBS class is not assigned to you.");
  const [c] = await db().select({ programId: ovbsClasses.programId }).from(ovbsClasses).where(eq(ovbsClasses.id, classId));
  if (!c) throw new AuthError("That OVBS class was not found.");
  return c;
}

/** Whether the user is OVBS staff with at least one class (for menus). */
export async function hasOvbsClasses(user: Viewer | null): Promise<boolean> {
  const ids = await myOvbsClassIds(user);
  return ids === "all" || ids.length > 0;
}
