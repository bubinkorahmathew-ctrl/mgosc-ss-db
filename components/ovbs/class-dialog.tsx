"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteOvbsClass, saveOvbsClass } from "@/actions/ovbs";
import { STAFF_ROLE_LABELS } from "@/lib/ovbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/form/field";

type Staff = { id: string; name: string; role: keyof typeof STAFF_ROLE_LABELS; isExternal: boolean };
export type ClassForm = { id?: string; name: string; min_age: string; max_age: string; capacity: string; staff_ids: string[] };

export function OvbsClassDialog({ programId, cls, staff }: { programId: string; cls?: ClassForm; staff: Staff[] }) {
  const router = useRouter();
  const empty: ClassForm = { name: "", min_age: "", max_age: "", capacity: "", staff_ids: [] };
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [v, setV] = useState<ClassForm>(cls ?? empty);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const set = <K extends keyof ClassForm>(k: K, value: ClassForm[K]) => setV((x) => ({ ...x, [k]: value }));

  const save = () => start(async () => {
    setErrors({});
    const res = await saveOvbsClass({ ...v, id: cls?.id, program_id: programId });
    if (!res.ok) { setErrors(res.fieldErrors ?? {}); toast.error(res.error); return; }
    toast.success(res.message ?? "Saved.");
    setOpen(false);
    router.refresh();
  });
  const remove = () => start(async () => {
    if (!cls?.id || !confirm(`Delete ${cls.name}? Its children become "no class yet".`)) return;
    const res = await deleteOvbsClass({ id: cls.id });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Deleted.");
    setOpen(false);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setV(cls ?? empty); setErrors({}); } }}>
      <DialogTrigger render={cls ? <Button variant="outline" size="sm" /> : <Button variant="outline" />}>
        {cls ? <><Pencil /> Edit</> : <><Plus /> New class</>}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{cls ? `Edit ${cls.name}` : "New OVBS class"}</DialogTitle>
          <DialogDescription>The age range is used to suggest a class for each child (age on the first day).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-4">
            <Field id="oc-name" label="Class name" required error={errors.name?.[0]}>
              <Input id="oc-name" value={v.name} maxLength={80} placeholder="e.g. Beginners" onChange={(e) => set("name", e.target.value)} />
            </Field>
          </div>
          <Field id="oc-min" label="From age" error={errors.min_age?.[0]}>
            <Input id="oc-min" inputMode="numeric" value={v.min_age} onChange={(e) => set("min_age", e.target.value)} />
          </Field>
          <Field id="oc-max" label="To age" error={errors.max_age?.[0]}>
            <Input id="oc-max" inputMode="numeric" value={v.max_age} onChange={(e) => set("max_age", e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field id="oc-cap" label="Capacity" error={errors.capacity?.[0]}>
              <Input id="oc-cap" inputMode="numeric" value={v.capacity} onChange={(e) => set("capacity", e.target.value)} />
            </Field>
          </div>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Staff of this class</legend>
          {!staff.length ? <p className="text-sm text-muted-foreground">Add OVBS staff first (Staff page).</p> : (
            <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
              {staff.map((s) => (
                <li key={s.id}>
                  <label className="flex min-h-10 items-center gap-2 px-3 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.staff_ids.includes(s.id)}
                      onChange={(e) => set("staff_ids", e.target.checked ? [...v.staff_ids, s.id] : v.staff_ids.filter((x) => x !== s.id))} />
                    <span className="flex-1">{s.name}</span>
                    <span className="text-xs text-muted-foreground">{STAFF_ROLE_LABELS[s.role]}{s.isExternal ? " · outside" : ""}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <DialogFooter className="gap-2 sm:justify-between">
          {cls?.id ? <Button variant="ghost" onClick={remove} disabled={pending}><Trash2 /> Delete class</Button> : <span />}
          <Button onClick={save} disabled={pending || !v.name.trim()}>{pending && <Loader2 className="animate-spin" />} Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
