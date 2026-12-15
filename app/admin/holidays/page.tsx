"use client";

import HolidayCalendar from "@/components/holidays/HolidayCalendar";
import { useAuth } from "@/components/auth/AuthProvider";

export default function AdminHolidaysPage() {
  const { user } = useAuth();
  const canEdit = ["PLATFORM_ADMIN", "OWNER", "ADMIN", "HR"].includes(user?.role || "");
  return <HolidayCalendar canEdit={canEdit} />;
}
