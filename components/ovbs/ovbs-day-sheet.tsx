"use client";

import { useRouter } from "next/navigation";
import { saveOvbsDay } from "@/actions/ovbs";
import { DAILY_OPTIONS, StatusSheet } from "@/components/attendance/status-sheet";

type Status = "present" | "late" | "absent";

/** One OVBS class's attendance for one session day (same sheet as Sunday school, with mark-all-present). */
export function OvbsDaySheet({ classId, date, title, kids, saved, readOnly }: {
  classId: string; date: string; title: string; readOnly?: string;
  kids: { id: string; name: string }[];
  saved: Record<string, { status: Status; remark: string | null }>;
}) {
  const router = useRouter();
  return (
    <StatusSheet title={title} options={DAILY_OPTIONS} saved={saved} readOnly={readOnly}
      students={kids.map((c) => ({ id: c.id, name: c.name, nameMl: null, admissionNo: "" }))}
      onSave={async (entries) => {
        const res = await saveOvbsDay({ class_id: classId, date, entries: entries.map((e) => ({ participant_id: e.student_id, status: e.status, remark: e.remark })) });
        if (res.ok) router.refresh();
        return res;
      }} />
  );
}
