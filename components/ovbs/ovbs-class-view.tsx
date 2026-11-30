import Link from "next/link";
import { Phone } from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { ovbsDaySheet, ovbsMarkedDays } from "@/lib/repo/ovbs/attendance";
import { classCards } from "@/lib/repo/ovbs/participants";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/page-header";
import { OvbsDaySheet } from "./ovbs-day-sheet";

const dayLabel = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/**
 * One OVBS class: session-day picker, the day's attendance sheet, and the limited cards
 * (name, age, parent phone, notes, days attended). Access is checked in the repo.
 * `basePath`: the page URL (may already have a query); the day is added as `date=`.
 */
export async function OvbsClassView({ user, classId, date: asked, basePath }: {
  user: CurrentUser; classId: string; date?: string; basePath: string;
}) {
  const [{ days, cards }, { marked }] = await Promise.all([classCards(user, classId), ovbsMarkedDays(user, classId)]);
  if (!days.length) return <EmptyState title="This programme has no session days yet." />;
  const today = todayISO();
  const fallback = days.includes(today) ? today : [...days].reverse().find((d) => d <= today) ?? days[0];
  const date = asked && days.includes(asked) ? asked : fallback;
  const sheet = cards.length ? await ovbsDaySheet(user, classId, date) : null;

  return (
    <div className="space-y-6">
      <nav aria-label="Session days" className="flex flex-wrap gap-2">
        {days.map((d, i) => {
          const m = marked[d];
          return (
            <Link key={d} href={`${basePath}${basePath.includes("?") ? "&" : "?"}date=${d}`} aria-current={d === date ? "date" : undefined}
              className={cn("flex min-h-11 flex-col justify-center rounded-lg border px-3 text-sm", d === date ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
              <span className="font-medium">Day {i + 1} · {dayLabel(d)}</span>
              <span className={cn("text-xs", d === date ? "text-primary-foreground/80" : "text-muted-foreground")}>
                {m ? `${m.attended}/${m.marked} present` : d > today ? "upcoming" : "not marked"}
              </span>
            </Link>
          );
        })}
      </nav>

      {!cards.length ? <EmptyState title="No children in this class yet." /> : (
        <OvbsDaySheet key={`${classId}:${date}`} classId={classId} date={date}
          title={`Day ${days.indexOf(date) + 1} · ${dayLabel(date)}${date > today ? " (upcoming)" : ""}`}
          kids={sheet!.children} saved={sheet!.saved}
          readOnly={date > today ? "This day hasn't come yet: attendance opens on the day." : undefined} />
      )}

      {cards.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Children ({cards.length})</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2">
              {cards.map((c) => (
                <li key={c.id} className="rounded-lg border p-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {c.name}
                    <span className="font-normal text-muted-foreground">{c.age !== null ? `${c.age} y` : ""}{c.gender ? ` · ${c.gender === "male" ? "boy" : "girl"}` : ""}</span>
                    {!c.isStudent && <Badge variant="secondary">Outside</Badge>}
                  </p>
                  <p className="text-muted-foreground">
                    {c.parentName}{c.parentPhone && <> · <a className="inline-flex items-center gap-1 underline underline-offset-2" href={`tel:${c.parentPhone}`}><Phone className="size-3" />{c.parentPhone}</a></>}
                  </p>
                  {c.notes && <p className="mt-1 whitespace-pre-line">{c.notes}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">Attended {c.attended} of {days.length} days</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
