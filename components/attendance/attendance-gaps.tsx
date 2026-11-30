import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { formatDate } from "@/lib/dates";
import type { AttendanceGap } from "@/lib/repo/class-days";

const SHOW = 6;

/**
 * "Attendance not marked for <date>": class days of this academic year, up to today, with no
 * attendance for the class (holidays skipped). Teachers see their classes; admins every class.
 */
export function AttendanceGaps({ gaps, href, showClass }: { gaps: AttendanceGap[]; href: string; showClass: boolean }) {
  if (!gaps.length) return null;
  return (
    <section aria-label="Attendance not marked" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
      <p className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4" /> Attendance not marked</p>
      <ul className="mt-2 space-y-1.5 text-sm">
        {gaps.map((g) => (
          <li key={g.classId}>
            {showClass && <b>{g.label}: </b>}
            {g.dates.slice(0, SHOW).map((d, i) => (
              <span key={d}>
                {i > 0 && ", "}
                <Link className="underline underline-offset-2" href={`${href}?class=${g.classId}&date=${d}`}>{formatDate(d)}</Link>
              </span>
            ))}
            {g.dates.length > SHOW && <span> and {g.dates.length - SHOW} earlier</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
