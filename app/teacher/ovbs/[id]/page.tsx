import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { assertOvbsClass } from "@/lib/repo/ovbs/access";
import { myOvbsClasses } from "@/lib/repo/ovbs/programs";
import { PageHeader } from "@/components/page-header";
import { OvbsClassView } from "@/components/ovbs/ovbs-class-view";

export const metadata: Metadata = { title: "OVBS class" };

export default async function TeacherOvbsClassPage({ params, searchParams }: PageProps<"/teacher/ovbs/[id]">) {
  const user = await requireRole("teacher");
  const { id } = await params;
  const date = (await searchParams).date;
  await assertOvbsClass(user, id);
  const cls = (await myOvbsClasses(user)).find((c) => c.id === id);
  return (
    <>
      <PageHeader title={cls?.name ?? "OVBS class"} description={cls?.programName} />
      <OvbsClassView user={user} classId={id} date={typeof date === "string" ? date : undefined} basePath={`/teacher/ovbs/${id}`} />
    </>
  );
}