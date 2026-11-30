import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { STAFF_ROLE_LABELS } from "@/lib/ovbs";
import { internalCandidates, listStaff, listStaffFields } from "@/lib/repo/ovbs/staff";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { StaffDialog, StaffLoginButtons } from "@/components/ovbs/staff-dialog";

export const metadata: Metadata = { title: "OVBS staff" };

/** OVBS staff (admins): our teachers and people from outside, their classes, custom fields and logins. */
export default async function OvbsStaffPage() {
  const user = await requireRole("admin");
  const [staff, teachers, fields] = await Promise.all([listStaff(user), internalCandidates(user), listStaffFields(user, { activeOnly: true })]);
  const custom = fields.map((f) => ({ id: f.id, label: f.label, fieldType: f.fieldType, required: f.required }));

  return (
    <>
      <PageHeader title="OVBS staff" description="Our teachers sign in with their own account. People from outside can get an OVBS-only login, switched off after the programme."
        actions={<StaffDialog teachers={teachers} fields={custom} />} />
      {!staff.length ? <EmptyState title="No OVBS staff yet." /> : (
        <div className="grid gap-3">
          {staff.map((s) => (
            <Card key={s.id} size="sm">
              <CardContent className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  <p className="flex flex-wrap items-center gap-2 text-base font-medium">
                    {s.fullName}
                    <Badge variant="secondary">{STAFF_ROLE_LABELS[s.role]}</Badge>
                    <Badge variant={s.isExternal ? "outline" : "default"}>{s.isExternal ? "Outside" : "Our teacher"}</Badge>
                    {!s.active && <StatusBadge status="deactivated" />}
                  </p>
                  <p className="text-muted-foreground">
                    {[s.phone, s.email, s.homeChurchOrParish].filter(Boolean).join(" · ") || "No contact details"}
                  </p>
                  <p>{s.classes.length ? s.classes.join(", ") : <span className="text-muted-foreground">No class yet</span>}</p>
                  {custom.some((f) => s.fields[f.id]) && (
                    <p className="text-muted-foreground">{custom.filter((f) => s.fields[f.id]).map((f) => `${f.label}: ${s.fields[f.id]}`).join(" · ")}</p>
                  )}
                  {s.ovbsOnlyLogin && (
                    <p className="text-xs text-muted-foreground">
                      OVBS login: {s.login ?? "-"} · {s.loginActive ? (s.lastLoginAt ? "in use" : "invite not used yet") : "switched off"}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <StaffDialog teachers={teachers} fields={custom} staff={{
                    id: s.id, profile_id: s.profileId ?? "", full_name: s.fullName, phone: s.phone ?? "", email: s.email ?? "",
                    home_church_or_parish: s.homeChurchOrParish ?? "", role: s.role, qualification: s.qualification ?? "",
                    availability_notes: s.availabilityNotes ?? "", special_notes: s.specialNotes ?? "", active: s.active, fields: s.fields,
                    hasOwnLogin: s.ovbsOnlyLogin,
                  }} />
                  {(s.isExternal || s.ovbsOnlyLogin) && s.active && (
                    <StaffLoginButtons staffId={s.id} email={s.login ?? s.email ?? ""} hasLogin={s.ovbsOnlyLogin && !!s.login} loginActive={s.loginActive} />
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
