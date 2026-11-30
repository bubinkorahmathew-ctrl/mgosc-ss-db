"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { moveParticipants } from "@/actions/ovbs";
import { PARTICIPANT_STATUS_LABELS } from "@/lib/ovbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/form/field";
import { ParticipantDialog, type ParticipantForm } from "./participant-dialog";

export type ListRow = ParticipantForm & {
  className: string | null; age: number | null; gender: "male" | "female" | null; parentPhone: string | null;
  ssClassLabel: string | null; admissionNo: string | null; church: string | null; attended: number;
};

/** The programme's children with selection to move them between classes. */
export function ParticipantList({ programId, rows, classes, days }: {
  programId: string; rows: ListRow[]; classes: { id: string; name: string }[]; days: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState("");
  const toggle = (id: string, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });

  const move = () => start(async () => {
    const res = await moveParticipants({ program_id: programId, ids: [...picked], class_id: target });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Moved.");
    setPicked(new Set());
    router.refresh();
  });

  return (
    <div className="space-y-3">
      {picked.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-background p-2 shadow-sm">
          <span className="text-sm font-medium">{picked.size} selected</span>
          <NativeSelect aria-label="Move to class" className="w-48" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">No class yet</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
          <Button size="sm" onClick={move} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <ArrowRightLeft />} Move</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>Clear</Button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="w-10 px-3 py-2"><span className="sr-only">Select</span>
                <input type="checkbox" aria-label="Select all" className="size-4 accent-[var(--primary)]"
                  checked={rows.length > 0 && rows.every((r) => picked.has(r.id))}
                  onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} />
              </th>
              {["Name", "Age", "OVBS class", "From", "Parent's phone", "Days", "Status", ""].map((h, i) => (
                <th key={i} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2"><input type="checkbox" aria-label={`Select ${r.name}`} className="size-4 accent-[var(--primary)]"
                  checked={picked.has(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} /></td>
                <td className="px-3 py-2 font-medium">{r.name}{r.admissionNo && <span className="ml-1 text-xs font-normal text-muted-foreground">{r.admissionNo}</span>}</td>
                <td className="px-3 py-2 tabular-nums">{r.age ?? "-"}</td>
                <td className="px-3 py-2">{r.className ?? <span className="text-amber-700">No class yet</span>}</td>
                <td className="px-3 py-2">{r.isStudent ? <Badge variant="secondary">{r.ssClassLabel ?? "Sunday school"}</Badge> : <span className="text-muted-foreground">{r.church || "Outside"}</span>}</td>
                <td className="px-3 py-2 whitespace-nowrap">{r.parentPhone ?? ""}</td>
                <td className="px-3 py-2 tabular-nums">{r.attended}/{days}</td>
                <td className="px-3 py-2 whitespace-nowrap">{PARTICIPANT_STATUS_LABELS[r.status]}</td>
                <td className="px-3 py-2 text-right"><ParticipantDialog programId={programId} classes={classes} participant={r} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
