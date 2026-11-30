import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PARTICIPANT_STATUS_LABELS } from "@/lib/ovbs";
import { getProgram } from "@/lib/repo/ovbs/programs";
import { listParticipants, studentCandidates } from "@/lib/repo/ovbs/participants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Field, NativeSelect } from "@/components/form/field";
import { ProgramTabs } from "@/components/ovbs/program-tabs";
import { EnrolDialog } from "@/components/ovbs/enrol-dialog";
import { ParticipantDialog } from "@/components/ovbs/participant-dialog";
import { ParticipantList } from "@/components/ovbs/participant-list";

export const metadata: Metadata = { title: "OVBS children" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
type Status = keyof typeof PARTICIPANT_STATUS_LABELS;

export default async function ParticipantsPage({ params, searchParams }: PageProps<"/admin/ovbs/[id]/participants">) {
  const user = await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  const detail = await getProgram(user, id);
  if (!detail) notFound();
  const classId = one(sp.class);
  const status = one(sp.status);
  const q = one(sp.q).slice(0, 60);
  const [{ rows, days }, candidates] = await Promise.all([
    listParticipants(user, id, { classId: classId || undefined, q: q || undefined, status: status in PARTICIPANT_STATUS_LABELS ? status as Status : undefined }),
    studentCandidates(user, id, {}),
  ]);
  const classes = detail.classes.map((c) => ({ id: c.id, name: c.name }));

  return (
    <>
      <PageHeader title={detail.program.name} description="Children: Sunday school students and children from outside."
        actions={<div className="flex flex-wrap gap-2">
          <ParticipantDialog programId={id} classes={classes} />
          <EnrolDialog programId={id} classes={classes}
            candidates={candidates.map((c) => ({ id: c.id, name: c.name, admissionNo: c.admissionNo, age: c.age, classLabel: c.classLabel, unit: c.unit }))} />
        </div>} />
      <ProgramTabs id={id} active="children" />
      <form method="get" className="mb-4 grid gap-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <Field id="pp-q" label="Search"><Input id="pp-q" name="q" defaultValue={q} placeholder="Name, admission no. or phone" /></Field>
        <Field id="pp-class" label="OVBS class">
          <NativeSelect id="pp-class" name="class" defaultValue={classId}>
            <option value="">All</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="none">No class yet</option>
          </NativeSelect>
        </Field>
        <Field id="pp-status" label="Status">
          <NativeSelect id="pp-status" name="status" defaultValue={status}>
            <option value="">All</option>
            {Object.entries(PARTICIPANT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </NativeSelect>
        </Field>
        <Button type="submit"><Search /> Show</Button>
      </form>
      {!rows.length ? <EmptyState title="No children here yet.">Add Sunday school students in bulk, or a child from outside.</EmptyState> : (
        <>
          <p className="mb-2 text-sm text-muted-foreground">
            {rows.length} child{rows.length === 1 ? "" : "ren"}: {rows.filter((r) => r.studentId).length} from our Sunday school, {rows.filter((r) => !r.studentId).length} from outside.
          </p>
          <ParticipantList programId={id} classes={classes} days={days.length}
            rows={rows.map((r) => ({
              id: r.id, name: r.name, isStudent: !!r.studentId, class_id: r.classId ?? "", status: r.status, fee: r.fee ?? "", notes: r.notes ?? "",
              className: r.className, age: r.age, gender: r.gender, parentPhone: r.parentPhone, ssClassLabel: r.ssClassLabel,
              admissionNo: r.admissionNo, church: r.church, attended: r.attended,
              child: r.studentId ? undefined : {
                full_name: r.ext.fullName ?? "", dob: r.ext.dob ?? "", gender: r.ext.gender ?? "", parent_name: r.ext.parentName ?? "",
                parent_phone: r.ext.parentPhone ?? "", school_class: r.ext.schoolClass ?? "", address: r.ext.address ?? "",
                church_or_parish: r.ext.church ?? "", notes: r.notes ?? "",
              },
            }))} />
        </>
      )}
    </>
  );
}
