import { Suspense } from "react";
import { requireRole } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { AppShell } from "@/components/layout/app-shell";
import { OVBS_NAV } from "@/components/layout/nav-config";
import { ShellSkeleton } from "@/components/layout/shell-skeleton";

async function OvbsShell({ children }: { children: React.ReactNode }) {
  const user = await requireRole("ovbs_teacher");
  return (
    <AppShell appName={APP_NAME} nav={OVBS_NAV} root="/ovbs" userName={user.profile.full_name} roleLabel="OVBS staff">
      {children}
    </AppShell>
  );
}

/** OVBS-only logins (staff from outside): their OVBS classes and nothing else. */
export default function OvbsLayout({ children }: LayoutProps<"/ovbs">) {
  return (
    <Suspense fallback={<ShellSkeleton appName={APP_NAME} />}>
      <OvbsShell>{children}</OvbsShell>
    </Suspense>
  );
}