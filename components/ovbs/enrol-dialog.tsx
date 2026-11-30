"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Users } from "lucide-react";
import { enrolStudents } from "@/actions/ovbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/form/field";

type Candidate = { id: string; name: string; admissionNo: string; age: number; classLabel: string; unit: string | null };

/** Pick students in bulk (filter by Sunday school class, age, prayer unit) and add them to an OVBS class. */
export function EnrolDialog({ programId, candidates, classes }: {
  programId: string; candidates: Candidate[]; classes: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [ssClass, setSsClass] = useState("");
  const [unit, setUnit] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [q, setQ] = useState("");
  const [target, setTarget] = useState("suggest");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const ssClasses = useMemo(() => [...new Set(candidates.map((c) => c.classLabel).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [candidates]);
  const units = useMemo(() => [...new Set(candidates.map((c) => c.unit).filter(Boolean) as string[])].sort(), [candidates]);
  const shown = candidates.filter((c) => (!ssClass || c.classLabel === ssClass) && (!unit || c.unit === unit)
    && (minAge === "" || c.age >= Number(minAge)) && (maxAge === "" || c.age <= Number(maxAge))
    && (!q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.admissionNo.toLowerCase().includes(q.trim().toLowerCase())));
  const allShown = shown.length > 0 && shown.every((c) => picked.has(c.id));
  const toggle = (id: string, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });

  const save = () => start(async () => {
    const res = await enrolStudents({ program_id: programId, student_ids: [...picked], class_id: target });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Added.");
    setOpen(false);
    setPicked(new Set());
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}><Users /> Add our students</DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add Sunday school students</DialogTitle>
          <DialogDescription>Ages are on the programme&apos;s first day. Students already in this programme are not listed.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field id="en-class" label="Sunday school class">
            <NativeSelect id="en-class" value={ssClass} onChange={(e) => setSsClass(e.target.value)}>
              <option value="">All</option>
              {ssClasses.map((c) => <option key={c} value={c}>{c}</option>)}
            </NativeSelect>
          </Field>
          <Field id="en-unit" label="Prayer unit">
            <NativeSelect id="en-unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="">All</option>
              {units.map((u) => <option key={u} value={u}>{u}</option>)}
            </NativeSelect>
          </Field>
          <Field id="en-min" label="From age"><Input id="en-min" inputMode="numeric" value={minAge} onChange={(e) => setMinAge(e.target.value)} /></Field>
          <Field id="en-max" label="To age"><Input id="en-max" inputMode="numeric" value={maxAge} onChange={(e) => setMaxAge(e.target.value)} /></Field>
        </div>
        <Input aria-label="Search by name or admission number" placeholder="Search name or admission no." value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-[40vh] overflow-y-auto rounded-lg border">
          <label className="sticky top-0 flex min-h-10 items-center gap-2 border-b bg-muted px-3 text-sm font-medium">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={allShown} disabled={!shown.length}
              onChange={(e) => setPicked((s) => { const n = new Set(s); for (const c of shown) { if (e.target.checked) n.add(c.id); else n.delete(c.id); } return n; })} />
            Select all shown ({shown.length})
          </label>
          {!shown.length ? <p className="p-3 text-sm text-muted-foreground">Nobody matches.</p> : (
            <ul className="divide-y">
              {shown.map((c) => (
                <li key={c.id}>
                  <label className="flex min-h-10 items-center gap-2 px-3 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={picked.has(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
                    <span className="min-w-0 flex-1 truncate">{c.name} <span className="text-xs text-muted-foreground">{c.admissionNo}</span></span>
                    <span className="text-xs text-muted-foreground">{c.classLabel} · {c.age} y</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field id="en-target" label="OVBS class">
          <NativeSelect id="en-target" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="suggest">Suggest from each child&apos;s age</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="">No class yet</option>
          </NativeSelect>
        </Field>
        <DialogFooter>
          <Button onClick={save} disabled={pending || !picked.size}>
            {pending && <Loader2 className="animate-spin" />} Add {picked.size || ""} student{picked.size === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
