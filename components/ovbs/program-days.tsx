"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { saveProgramDays } from "@/actions/ovbs";
import { datesBetween } from "@/lib/ovbs";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const label = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Tick the programme's session days (any date from first to last day). Days with attendance stay. */
export function ProgramDays({ programId, start, end, days, marked }: {
  programId: string; start: string; end: string; days: string[]; marked: string[];
}) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const [chosen, setChosen] = useState(new Set(days));
  const all = datesBetween(start, end);
  const changed = chosen.size !== days.length || days.some((d) => !chosen.has(d));

  const save = () => run(async () => {
    const res = await saveProgramDays({ program_id: programId, dates: [...chosen].sort() });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Saved.");
    router.refresh();
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {all.map((d) => {
          const on = chosen.has(d);
          const locked = marked.includes(d);
          return (
            <button key={d} type="button" disabled={locked} aria-pressed={on}
              title={locked ? "Attendance was taken: stays a session day" : undefined}
              onClick={() => setChosen((s) => { const n = new Set(s); if (on) n.delete(d); else n.add(d); return n; })}
              className={cn("min-h-11 rounded-lg border px-3 text-sm", on ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground line-through",
                locked && "cursor-not-allowed opacity-80")}>
              {label(d)}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" onClick={save} disabled={pending || !changed || !chosen.size}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Save session days
        </Button>
        <span className="text-sm text-muted-foreground">{chosen.size} session day{chosen.size === 1 ? "" : "s"}</span>
      </div>
    </div>
  );
}
