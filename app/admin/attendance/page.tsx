import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { weekdayName } from "@/lib/class-days";
import { todayISO } from "@/lib/dates";
import { getAcademicYears } from "@/lib/repo/classes";
import { listCalendarDays } from "@/lib/repo/class-days";
import { getSettings } from "@/lib/repo/settings";
import { AttendanceWorkspace } from "@/components/attendance/attendance-workspace";
import { CalendarDaysCard } from "@/components/attendance/calendar-days-card";

export const metadata: Metadata = { title: "Attendance" };

export default async function AdminAttendancePage({ searchParams }: PageProps<"/admin/attendance">) {
  const user = await requireRole("admin");
  const [years, settings] = await Promise.all([getAcademicYears(user), getSettings(user)]);
  const today = todayISO();
  const current = years.find((y) => y.is_current);
  const from = current && current.start_date <= today ? current.start_date : today.slice(0, 4) + "-01-01";
  const days = await listCalendarDays(user, from);
  return (
    <>
      <AttendanceWorkspace user={user} sp={await searchParams} admin />
      <CalendarDaysCard days={days} dayName={weekdayName(settings.class_weekday)} />
    </>
  );
}
