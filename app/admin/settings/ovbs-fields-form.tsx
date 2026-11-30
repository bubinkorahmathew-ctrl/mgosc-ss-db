"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { deleteStaffField, saveStaffField } from "@/actions/ovbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/form/field";

type FieldType = "text" | "number" | "date" | "yes_no";
type Row = { id?: string; label: string; field_type: FieldType; required: boolean; sort_order: number; active: boolean };
const TYPES: Record<FieldType, string> = { text: "Text", number: "Number", date: "Date", yes_no: "Yes / no" };

/** Extra questions on the OVBS staff form (super admin). */
export function OvbsFieldsForm({ fields }: { fields: Row[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [rows, setRows] = useState(fields);
  const [added, setAdded] = useState<Row>({ label: "", field_type: "text", required: false, sort_order: fields.length + 1, active: true });

  const run = (action: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) => start(async () => {
    const res = await action();
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Saved.");
    after?.();
    router.refresh();
  });
  const put = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  return (
    <Card>
      <CardHeader>
        <CardTitle>OVBS staff: extra fields</CardTitle>
        <p className="text-sm text-muted-foreground">Questions shown on the OVBS staff form and in the staff report, e.g. “Bible college” or “Police clearance (yes/no)”.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {rows.map((f, i) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 p-2 text-sm">
                <Input aria-label="Label" className="min-w-40 flex-1" value={f.label} maxLength={80} onChange={(e) => put(i, { label: e.target.value })} />
                <NativeSelect aria-label="Type" className="w-32" value={f.field_type} onChange={(e) => put(i, { field_type: e.target.value as FieldType })}>
                  {Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </NativeSelect>
                <label className="flex min-h-9 items-center gap-1.5"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={f.required} onChange={(e) => put(i, { required: e.target.checked })} /> Required</label>
                <label className="flex min-h-9 items-center gap-1.5"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={f.active} onChange={(e) => put(i, { active: e.target.checked })} /> Shown</label>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => saveStaffField(f))}><Save /> Save</Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${f.label}`} disabled={pending}
                  onClick={() => confirm(`Delete “${f.label}” and every answer to it?`) && run(() => deleteStaffField({ id: f.id }), () => setRows((r) => r.filter((x) => x.id !== f.id)))}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form className="flex flex-wrap gap-2" onSubmit={(e) => {
          e.preventDefault();
          run(() => saveStaffField(added), () => setAdded({ ...added, label: "", sort_order: added.sort_order + 1 }));
        }}>
          <Input aria-label="New field label" className="min-w-40 flex-1" placeholder="New field, e.g. Bible college" value={added.label} maxLength={80}
            onChange={(e) => setAdded({ ...added, label: e.target.value })} />
          <NativeSelect aria-label="New field type" className="w-32" value={added.field_type} onChange={(e) => setAdded({ ...added, field_type: e.target.value as FieldType })}>
            {Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </NativeSelect>
          <label className="flex min-h-9 items-center gap-1.5 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={added.required} onChange={(e) => setAdded({ ...added, required: e.target.checked })} /> Required</label>
          <Button type="submit" disabled={pending || !added.label.trim()}>{pending ? <Loader2 className="animate-spin" /> : <Plus />} Add</Button>
        </form>
      </CardContent>
    </Card>
  );
}
