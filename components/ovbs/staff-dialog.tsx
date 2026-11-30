"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, Loader2, Pencil, UserPlus, UserX } from "lucide-react";
import { endStaffLogin, giveStaffLogin, saveStaff } from "@/actions/ovbs";
import { STAFF_ROLE_LABELS, STAFF_ROLES } from "@/lib/ovbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CheckboxField, Field, NativeSelect } from "@/components/form/field";

type Role = (typeof STAFF_ROLES)[number];
export type CustomField = { id: string; label: string; fieldType: "text" | "number" | "date" | "yes_no"; required: boolean };
export type StaffForm = {
  id?: string; profile_id: string; full_name: string; phone: string; email: string; home_church_or_parish: string; role: Role;
  qualification: string; availability_notes: string; special_notes: string; active: boolean; fields: Record<string, string>;
  /** an OVBS-only login is linked (it can't be swapped for a teacher) */
  hasOwnLogin?: boolean;
};

const EMPTY: StaffForm = {
  profile_id: "", full_name: "", phone: "", email: "", home_church_or_parish: "", role: "class_teacher",
  qualification: "", availability_notes: "", special_notes: "", active: true, fields: {},
};

export function StaffDialog({ staff, teachers, fields }: {
  staff?: StaffForm; teachers: { id: string; name: string; phone: string | null; email: string | null }[]; fields: CustomField[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [v, setV] = useState<StaffForm>(staff ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const set = <K extends keyof StaffForm>(k: K, value: StaffForm[K]) => setV((x) => ({ ...x, [k]: value }));
  const internal = !!v.profile_id && !staff?.hasOwnLogin;

  const save = () => start(async () => {
    setErrors({});
    const res = await saveStaff({ ...v, id: staff?.id, profile_id: staff?.hasOwnLogin ? null : v.profile_id || null });
    if (!res.ok) { setErrors(res.fieldErrors ?? {}); toast.error(res.error); return; }
    toast.success(res.message ?? "Saved.");
    setOpen(false);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setV(staff ?? EMPTY); setErrors({}); } }}>
      <DialogTrigger render={staff ? <Button variant="outline" size="sm" /> : <Button />}>
        {staff ? <><Pencil /> Edit</> : <><UserPlus /> Add staff</>}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{staff ? `Edit ${staff.full_name}` : "Add OVBS staff"}</DialogTitle>
          <DialogDescription>
            Pick one of our teachers (they sign in with their own account), or add someone from outside and give them an
            OVBS-only login afterwards if they need one.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {!staff?.hasOwnLogin && (
            <Field id="st-who" label="Who">
              <NativeSelect id="st-who" value={v.profile_id} onChange={(e) => {
                const t = teachers.find((x) => x.id === e.target.value);
                setV((x) => ({ ...x, profile_id: e.target.value, ...(t ? { full_name: t.name, phone: t.phone ?? x.phone, email: t.email ?? x.email } : {}) }));
              }}>
                <option value="">Someone from outside</option>
                {staff?.profile_id && !teachers.some((t) => t.id === staff.profile_id) && <option value={staff.profile_id}>{staff.full_name} (our teacher)</option>}
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name} (our teacher)</option>)}
              </NativeSelect>
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="st-name" label="Name" required={!internal} error={errors.full_name?.[0]}>
              <Input id="st-name" value={v.full_name} disabled={internal} maxLength={120} onChange={(e) => set("full_name", e.target.value)} />
            </Field>
            <Field id="st-role" label="OVBS role">
              <NativeSelect id="st-role" value={v.role} onChange={(e) => set("role", e.target.value as Role)}>
                {STAFF_ROLES.map((r) => <option key={r} value={r}>{STAFF_ROLE_LABELS[r]}</option>)}
              </NativeSelect>
            </Field>
            <Field id="st-phone" label="Phone" error={errors.phone?.[0]}>
              <Input id="st-phone" inputMode="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} />
            </Field>
            <Field id="st-email" label="Email" error={errors.email?.[0]}>
              <Input id="st-email" type="email" value={v.email} onChange={(e) => set("email", e.target.value)} />
            </Field>
            {!internal && (
              <Field id="st-church" label="Home church or parish" error={errors.home_church_or_parish?.[0]}>
                <Input id="st-church" value={v.home_church_or_parish} maxLength={120} onChange={(e) => set("home_church_or_parish", e.target.value)} />
              </Field>
            )}
            <Field id="st-qual" label="Qualification" error={errors.qualification?.[0]}>
              <Input id="st-qual" value={v.qualification} maxLength={200} onChange={(e) => set("qualification", e.target.value)} />
            </Field>
          </div>
          <Field id="st-avail" label="Availability" error={errors.availability_notes?.[0]}>
            <Textarea id="st-avail" rows={2} value={v.availability_notes} onChange={(e) => set("availability_notes", e.target.value)} />
          </Field>
          <Field id="st-notes" label="Special notes" error={errors.special_notes?.[0]}>
            <Textarea id="st-notes" rows={2} value={v.special_notes} onChange={(e) => set("special_notes", e.target.value)} />
          </Field>
          {fields.length > 0 && (
            <fieldset className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
              <legend className="px-1 text-sm font-medium">More details</legend>
              {fields.map((f) => {
                const id = `st-f-${f.id}`;
                const value = v.fields[f.id] ?? "";
                const put = (x: string) => set("fields", { ...v.fields, [f.id]: x });
                return (
                  <Field key={f.id} id={id} label={f.label} required={f.required} error={errors[`fields.${f.id}`]?.[0]}>
                    {f.fieldType === "yes_no" ? (
                      <NativeSelect id={id} value={value} onChange={(e) => put(e.target.value)}>
                        <option value="">-</option><option value="yes">Yes</option><option value="no">No</option>
                      </NativeSelect>
                    ) : (
                      <Input id={id} type={f.fieldType === "date" ? "date" : "text"} inputMode={f.fieldType === "number" ? "decimal" : undefined}
                        value={value} maxLength={500} onChange={(e) => put(e.target.value)} />
                    )}
                  </Field>
                );
              })}
            </fieldset>
          )}
          <CheckboxField id="st-active" label="Active (an OVBS-only login stops working when switched off)" checked={v.active}
            onChange={(e) => set("active", e.target.checked)} />
        </div>
        <DialogFooter>
          <Button onClick={save} disabled={pending || (!internal && !v.full_name.trim())}>{pending && <Loader2 className="animate-spin" />} Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Outside staff: give (or re-send) an OVBS-only login, or switch it off. */
export function StaffLoginButtons({ staffId, email, hasLogin, loginActive }: { staffId: string; email: string; hasLogin: boolean; loginActive: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const give = () => start(async () => {
    const address = prompt("Email for the OVBS login (a “Set your password” link is sent there):", email);
    if (!address) return;
    const res = await giveStaffLogin({ staff_id: staffId, email: address });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Done.", { duration: 8000 });
    router.refresh();
  });
  const end = () => start(async () => {
    if (!confirm("Switch off this OVBS login? They are signed out at once.")) return;
    const res = await endStaffLogin({ id: staffId });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Done.");
    router.refresh();
  });
  return (
    <>
      <Button variant="outline" size="sm" onClick={give} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <KeyRound />} {hasLogin && loginActive ? "Resend invite" : hasLogin ? "Switch login on" : "Give login"}
      </Button>
      {hasLogin && loginActive && <Button variant="ghost" size="sm" onClick={end} disabled={pending}><UserX /> Switch login off</Button>}
    </>
  );
}
