"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { saveClassWeekday } from "@/actions/class-days";
import { WEEKDAYS } from "@/lib/class-days";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/form/field";

/** The weekday classes meet: highlighted on attendance calendars, and the only days counted. */
export function ClassDayForm({ weekday }: { weekday: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(String(weekday));

  const save = () => start(async () => {
    const res = await saveClassWeekday({ class_weekday: Number(value) });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Saved.");
    router.refresh();
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Class day</CardTitle>
        <p className="text-sm text-muted-foreground">
          The weekday classes meet. Attendance calendars highlight it, the &quot;not marked&quot; warnings use it, and only
          these days (plus special class days, minus holidays, set on the Attendance page) count in attendance percentages
          and attendance toppers.
        </p>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <NativeSelect aria-label="Class day" className="w-48" value={value} onChange={(e) => setValue(e.target.value)}>
          {WEEKDAYS.map((w) => <option key={w.iso} value={w.iso}>{w.name}</option>)}
        </NativeSelect>
        <Button onClick={save} disabled={pending || value === String(weekday)}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Save
        </Button>
      </CardContent>
    </Card>
  );
}
