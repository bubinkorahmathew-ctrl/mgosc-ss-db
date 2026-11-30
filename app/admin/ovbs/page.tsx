import type { Metadata } from "next";
import Link from "next/link";
import { UserCog } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { PROGRAM_STATUS_LABELS } from "@/lib/ovbs";
import { listPrograms } from "@/lib/repo/ovbs/programs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ProgramDialog } from "@/components/ovbs/program-dialog";

export const metadata: Metadata = { title: "OVBS" };

/** OVBS programmes (admins). */
export default async function OvbsProgramsPage() {
  const user = await requireRole("admin");
  const programs = await listPrograms(user);
  return (
    <>
      <PageHeader title="OVBS" description="Vacation Bible school programmes: classes, staff, children and attendance."
        actions={<div className="flex flex-wrap gap-2">
          <Button variant="outline" render={<Link href="/admin/ovbs/staff" />} nativeButton={false}><UserCog /> OVBS staff</Button>
          <ProgramDialog />
        </div>} />
      {!programs.length ? <EmptyState title="No OVBS programme yet.">Create the first one with “New programme”.</EmptyState> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {programs.map((p) => (
            <Link key={p.id} href={`/admin/ovbs/${p.id}`} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <Card className="h-full transition-colors hover:bg-muted/50">
                <CardContent className="space-y-1">
                  <p className="flex items-center justify-between gap-2 font-medium">{p.name}
                    <Badge variant={p.status === "ongoing" ? "default" : "secondary"}>{PROGRAM_STATUS_LABELS[p.status]}</Badge>
                  </p>
                  <p className="text-sm text-muted-foreground">{formatDate(p.startDate)} to {formatDate(p.endDate)}{p.venue ? ` · ${p.venue}` : ""}</p>
                  <p className="text-sm">{p.participants} child{p.participants === 1 ? "" : "ren"}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
