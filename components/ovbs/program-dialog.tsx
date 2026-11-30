"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Pencil, Plus } from "lucide-react";
import { saveProgram } from "@/actions/ovbs";
import { PROGRAM_STATUS_LABELS } from "@/lib/ovbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/form/field";

type Status = keyof typeof PROGRAM_STATUS_LABELS;
export type ProgramForm = { id?: string; name: string; year: number; start_date: string; end_date: string; venue: string; status: Status };

export function ProgramDialog({ program }: { program?: ProgramForm }) {
  const router = useRouter();
  const year = new Date().getFullYear();
  const empty: ProgramForm = { name: `OVBS ${year}`, year, start_date: "", end_date: "", venue: "", status: "planned" };
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [v, setV] = useState<ProgramForm>(program ?? empty);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const set = <K extends keyof ProgramForm>(k: K, value: ProgramForm[K]) => setV((x) => ({ ...x, [k]: value }));

  const save = () => start(async () => {
    setErrors({});
    const res = await saveProgram({ ...v, id: program?.id });
    if (!res.ok) { setErrors(res.fieldErrors ?? {}); toast.error(res.error); return; }
    toast.success(res.message ?? "Saved.");
    setOpen(false);
    if (!program && res.data) router.push(`/admin/ovbs/${res.data.id}`);
    else router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setV(program ?? empty); setErrors({}); } }}>
      <DialogTrigger render={program ? <Button variant="outline" size="sm" /> : <Button />}>
        {program ? <><Pencil /> Edit programme</> : <><Plus /> New programme</>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{program ? "Edit programme" : "New OVBS programme"}</DialogTitle>
          <DialogDescription>
            Session days are the dates from start to end (usually 6); remove skipped days on the programme page.
            {!program && " A matching accounting event is created for OVBS fees and expenses."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="pg-name" label="Name" required error={errors.name?.[0]}>
            <Input id="pg-name" value={v.name} maxLength={120} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field id="pg-year" label="Year" required error={errors.year?.[0]}>
            <Input id="pg-year" inputMode="numeric" value={v.year} onChange={(e) => set("year", Number(e.target.value) || 0)} />
          </Field>
          <Field id="pg-start" label="First day" required error={errors.start_date?.[0]}>
            <Input id="pg-start" type="date" value={v.start_date}
              onChange={(e) => setV((x) => ({ ...x, start_date: e.target.value, year: Number(e.target.value.slice(0, 4)) || x.year }))} />
          </Field>
          <Field id="pg-end" label="Last day" required error={errors.end_date?.[0]}>
            <Input id="pg-end" type="date" value={v.end_date} onChange={(e) => set("end_date", e.target.value)} />
          </Field>
          <Field id="pg-venue" label="Venue" error={errors.venue?.[0]}>
            <Input id="pg-venue" value={v.venue} maxLength={200} onChange={(e) => set("venue", e.target.value)} />
          </Field>
          <Field id="pg-status" label="Status">
            <NativeSelect id="pg-status" value={v.status} onChange={(e) => set("status", e.target.value as Status)}>
              {Object.entries(PROGRAM_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </NativeSelect>
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={save} disabled={pending || !v.name.trim() || !v.start_date || !v.end_date}>
            {pending && <Loader2 className="animate-spin" />} {program ? "Save" : "Create programme"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
