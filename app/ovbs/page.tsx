import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { MyOvbsClasses } from "@/components/ovbs/my-ovbs-classes";

export const metadata: Metadata = { title: "My OVBS classes" };

export default async function OvbsHome() {
  const user = await requireRole("ovbs_teacher");
  return (
    <>
      <PageHeader title={`Hello, ${user.profile.full_name}`} description="Your OVBS classes: children and attendance." />
      <MyOvbsClasses user={user} basePath="/ovbs/class" />
    </>
  );
}