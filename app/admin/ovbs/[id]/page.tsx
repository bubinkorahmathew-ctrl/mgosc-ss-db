import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { PROGRAM_STATUS_LABELS, STAFF_ROLE_LABELS } from "@/lib/ovbs";
import { getProgram } from "@/lib/repo/ovbs/programs";
import { listStaff } from "@/lib/repo/ovbs/staff";
import { markedProgramDays } from "@/lib/repo/ovbs/attendance";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ProgramDialog } from "@/components/ovbs/program-dialog";
import { ProgramDays } from "@/components/ovbs/program-days";
import { OvbsClassDialog } from "@/components/ovbs/class-dialog";
import { ProgramTabs } from "@/components/ovbs/program-tabs";

export const metadata: Metadata = { title: "OVBS programme" };

export default async function ProgramPage({ params }: PageProps<"/admin/ovbs/[id]">) {
  const user = await requireRole("admin");
  const { id } = await params;
  const [detail, staff, marked] = await Promise.all([getProgram(user, id), listStaff(user), markedProgramDays(user, id)]);
  if (!detail) notFound();
  const { program: p, days, classes, unassigned } = detail;
  const staffOptions = staff.filter((s) => s.active).map((s) => ({ id: s.id, name: s.fullName, role: s.role, isExternal: s.isExternal }));

  return (
    <>
      <PageHeader title={p.name}
        description={`${formatDate(p.startDate)} to ${formatDate(p.endDate)}${p.venue ? ` · ${p.venue}` : ""} · ${PROGRAM_STATUS_LABELS[p.status]}`}
        actions={<ProgramDialog program={{ id: p.id, name: p.name, year: p.year, start_date: p.startDate, end_date: p.endDate, venue: p.venue ?? "", status: p.status }} />} />
      <ProgramTabs id={p.id} active="overview" />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Session days ({days.length})</CardTitle>
            <p className="text-sm text-muted-foreground">Untick a day that is skipped. Days with attendance can&apos;t be removed.</p>
          </CardHeader>
          <CardContent>
            <ProgramDays programId={p.id} start={p.startDate} end={p.endDate} days={days} marked={marked} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Classes</CardTitle>
            <OvbsClassDialog programId={p.id} staff={staffOptions} />
          </CardHeader>
          <CardContent>
            {!classes.length ? <EmptyState title="No classes yet.">Add classes with an age range, then assign staff.</EmptyState> : (
              <ul className="divide-y rounded-lg border">
                {classes.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{c.name}
                        <span className="ml-2 font-normal text-muted-foreground">
                          {c.minAge !== null || c.maxAge !== null ? `ages ${c.minAge ?? 0} to ${c.maxAge ?? "any"}` : "any age"}
                        </span>
                      </p>
                      <p className="text-muted-foreground">
                        {c.staff.length ? c.staff.map((s) => `${s.name} (${STAFF_ROLE_LABELS[s.role]})`).join(", ") : <span className="text-amber-700">No staff yet</span>}
                      </p>
                    </div>
                    <Badge variant={c.capacity && c.strength > c.capacity ? "destructive" : "secondary"}>
                      {c.strength}{c.capacity ? ` / ${c.capacity}` : ""} children
                    </Badge>
                    <Link className="text-primary underline underline-offset-2" href={`/admin/ovbs/${p.id}/attendance?class=${c.id}`}>Attendance</Link>
                    <OvbsClassDialog programId={p.id} staff={staffOptions}
                      cls={{ id: c.id, name: c.name, min_age: c.minAge?.toString() ?? "", max_age: c.maxAge?.toString() ?? "", capacity: c.capacity?.toString() ?? "", staff_ids: c.staff.map((s) => s.id) }} />
                  </li>
                ))}
              </ul>
            )}
            {unassigned > 0 && (
              <p className="mt-3 text-sm text-amber-700">
                {unassigned} child{unassigned === 1 ? " has" : "ren have"} no class yet. <Link className="underline" href={`/admin/ovbs/${p.id}/participants?class=none`}>Assign them</Link>
              </p>
            )}
          </CardContent>
        </Card>
        <p className="text-sm text-muted-foreground">
          OVBS fees and expenses are recorded in <Link className="text-primary underline" href="/admin/accounts">Accounting</Link> under the event “{p.name}”.
        </p>
      </div>
    </>
  );
}
