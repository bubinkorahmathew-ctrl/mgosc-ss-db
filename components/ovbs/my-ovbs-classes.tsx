import Link from "next/link";
import type { CurrentUser } from "@/lib/auth";
import { PROGRAM_STATUS_LABELS } from "@/lib/ovbs";
import { myOvbsClasses } from "@/lib/repo/ovbs/programs";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/page-header";

/** The OVBS classes this staff member works in, newest programme first. */
export async function MyOvbsClasses({ user, basePath }: { user: CurrentUser; basePath: string }) {
  const classes = await myOvbsClasses(user);
  if (!classes.length) return <EmptyState title="No OVBS class is assigned to you.">Ask an admin to add you to an OVBS class.</EmptyState>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {classes.map((c) => (
        <Link key={c.id} href={`${basePath}/${c.id}`} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <Card className="h-full transition-colors hover:bg-muted/50">
            <CardContent className="space-y-1">
              <p className="text-lg font-medium">{c.name}</p>
              <p className="text-sm text-muted-foreground">{c.programName} · {PROGRAM_STATUS_LABELS[c.status]}</p>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}
