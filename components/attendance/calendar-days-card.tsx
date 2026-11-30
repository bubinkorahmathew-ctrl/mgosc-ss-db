"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { addCalendarDay, removeCalendarDay } from "@/actions/class-days";
import { formatDate } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/form/field";

type Day = { id: string; date: string; reason: string; kind: "holiday" | "special" };

/** Admins: holidays (a class day without class) and special class days (an extra class that counts). */
export function CalendarDaysCard({ days, dayName }: { days: Day[]; dayName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<"holiday" | "special">("holiday");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");

  const run = (action: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) =>
    start(async () => {
      const res = await action();
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(res.message ?? "Saved.");
      after?.();
      router.refresh();
    });

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Holidays and special class days</CardTitle>
        <p className="text-sm text-muted-foreground">
          Classes meet on {dayName}s. A <b>holiday</b> is a {dayName} without class: it is not expected and not counted.
          A <b>special class day</b> is an extra class on another date: its attendance counts like a {dayName}&apos;s.
          Attendance on any other date is kept but not counted. These apply to every class.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {!days.length ? <p className="text-sm text-muted-foreground">None from this academic year yet.</p> : (
          <ul className="divide-y rounded-lg border">
            {days.map((d) => (
              <li key={`${d.kind}:${d.id}`} className="flex flex-wrap items-center gap-2 p-2 text-sm">
                <span className="w-28 font-medium tabular-nums">{formatDate(d.date)}</span>
                <Badge variant={d.kind === "holiday" ? "secondary" : "default"}>{d.kind === "holiday" ? "Holiday" : "Special class"}</Badge>
                <span className="min-w-0 flex-1 truncate">{d.reason}</span>
                <Button size="sm" variant="ghost" aria-label={`Remove ${formatDate(d.date)}`} disabled={pending}
                  onClick={() => run(() => removeCalendarDay({ kind: d.kind, id: d.id }))}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form className="grid gap-2 sm:grid-cols-[10rem_10rem_1fr_auto]" onSubmit={(e) => {
          e.preventDefault();
          run(() => addCalendarDay({ kind, date, reason }), () => { setDate(""); setReason(""); });
        }}>
          <NativeSelect aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as "holiday" | "special")}>
            <option value="holiday">Holiday</option>
            <option value="special">Special class day</option>
          </NativeSelect>
          <Input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Input aria-label="Reason" placeholder={kind === "holiday" ? "Reason, e.g. Eid holiday" : "Reason, e.g. Christmas programme practice"}
            value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} required />
          <Button type="submit" disabled={pending || !date || !reason.trim()}>
            {pending ? <Loader2 className="animate-spin" /> : <Plus />} Add
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
