import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "overview", label: "Overview", path: "" },
  { key: "children", label: "Children", path: "/participants" },
  { key: "attendance", label: "Attendance", path: "/attendance" },
] as const;

/** Sections of one OVBS programme (admin). */
export function ProgramTabs({ id, active }: { id: string; active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Programme sections" className="mb-4 flex gap-1 overflow-x-auto border-b">
      {TABS.map((t) => (
        <Link key={t.key} href={`/admin/ovbs/${id}${t.path}`} aria-current={t.key === active ? "page" : undefined}
          className={cn("min-h-11 shrink-0 border-b-2 px-3 pt-3 text-sm font-medium", t.key === active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
