import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { MyOvbsClasses } from "@/components/ovbs/my-ovbs-classes";

export const metadata: Metadata = { title: "OVBS" };

/** A Sunday school teacher on the OVBS staff: their OVBS classes. */
export default async function TeacherOvbsPage() {
  const user = await requireRole("teacher");
  return (
    <>
      <PageHeader title="OVBS" description="Your OVBS classes: children and attendance." />
      <MyOvbsClasses user={user} basePath="/teacher/ovbs" />
    </>
  );
}