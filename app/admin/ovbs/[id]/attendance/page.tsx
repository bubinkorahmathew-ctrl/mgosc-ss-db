import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getProgram } from "@/lib/repo/ovbs/programs";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ProgramTabs } from "@/components/ovbs/program-tabs";
import { OvbsClassView } from "@/components/ovbs/ovbs-class-view";

export const metadata: Metadata = { title: "OVBS attendance" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function OvbsAttendancePage({ params, searchParams }: PageProps<"/admin/ovbs/[id]/attendance">) {
  const user = await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  const detail = await getProgram(user, id);
  if (!detail) notFound();
  const cls = detail.classes.find((c) => c.id === one(sp.class)) ?? detail.classes[0];
  const base = `/admin/ovbs/${id}/attendance`;

  return (
    <>
      <PageHeader title={detail.program.name} description="Attendance on the programme's session days." />
      <ProgramTabs id={id} active="attendance" />
      {!cls ? <EmptyState title="Add a class first (Overview)." /> : (
        <>
          <nav aria-label="Classes" className="mb-4 flex flex-wrap gap-2">
            {detail.classes.map((c) => (
              <Link key={c.id} href={`${base}?class=${c.id}`} aria-current={c.id === cls.id ? "page" : undefined}
                className={cn("flex min-h-11 items-center rounded-full border px-4 text-sm", c.id === cls.id ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted")}>
                {c.name} <span className="ml-1 text-muted-foreground">({c.strength})</span>
              </Link>
            ))}
          </nav>
          <OvbsClassView user={user} classId={cls.id} date={one(sp.date) || undefined} basePath={`${base}?class=${cls.id}`} />
        </>
      )}
    </>
  );
}
