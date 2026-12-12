'use client';

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useEmployees, useAttendanceByDate, useDepartments, useOrganization, useEmploymentStatuses } from "@/hooks";
import { useDashboardStats } from "@/hooks/useEmployees";
import { PunctualityLeaderboard } from "@/components/admin/PunctualityLeaderboard";
import { EmployeeBirthdaysModal } from "@/components/admin/EmployeeBirthdaysModal";
import { PageHeader, Card, CardHeader, StatCard, Badge, EmptyState, Pagination, usePagination, DonutChart, ChartLegend, BarList, Avatar, type ChartDatum, type Tone } from "@/components/ui/kit";
import {
  CalendarDays,
  CalendarOff,
  Users,
  Clock3,
  ArrowUpRight,
  UserRoundPlus,
  SlidersHorizontal,
  Briefcase,
  Cake,
  Calendar,
  Zap,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  GraduationCap,
  Trophy,
  Users2,
  FileCheck,
  Palmtree,
  ArrowRight,
  Eye,
  Building2,
  TrendingUp,
} from "lucide-react";

export default function AdminOverviewPage() {
  const today = new Date().toISOString().slice(0, 10);
  const { data: employees = [], isLoading: employeesLoading } = useEmployees();
  const { data: attendance = [], isLoading: attendanceLoading } = useAttendanceByDate(today);
  const { data: dashboardStats, isLoading: statsLoading } = useDashboardStats();
  const { data: departments = [], isLoading: departmentsLoading } = useDepartments();
  const { data: organization } = useOrganization();
  const { data: configuredStatuses = [] } = useEmploymentStatuses();

  const [isBirthdayModalOpen, setIsBirthdayModalOpen] = useState(false);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>("ALL");

  // Determine which employment statuses have "count_in_attendance = true" (tick-marked in Core HR)
  const attendanceEligibleCodes = React.useMemo(() => {
    if (configuredStatuses.length > 0) {
      const eligible = configuredStatuses.filter((s) => s.countInAttendance).map((s) => s.code);
      if (eligible.length > 0) return eligible;
    }
    return ["ACTIVE", "ON_PROBATION", "INTERN"];
  }, [configuredStatuses]);

  // Strictly filter only employees whose status is tick-marked in Core HR
  const attendanceEligibleEmployees = React.useMemo(() => {
    return employees.filter(
      (emp) =>
        !emp.isDeleted &&
        !emp.attendanceExempt &&
        attendanceEligibleCodes.includes(emp.status)
    );
  }, [employees, attendanceEligibleCodes]);

  // Filter attendance records to only count/show eligible tick-marked employees
  const eligibleAttendance = React.useMemo(() => {
    return (attendance as any[]).filter((record) => {
      const userStatus =
        record.user?.status ||
        employees.find((e) => e.id === record.user?.id || e.id === record.userId)?.status;
      if (!userStatus) return true;
      return attendanceEligibleCodes.includes(userStatus);
    });
  }, [attendance, employees, attendanceEligibleCodes]);

  const active = attendanceEligibleEmployees.length;
  const late = eligibleAttendance.filter((record) => record.status === "LATE").length;
  const working = eligibleAttendance.filter(
    (record) => record.currentState === "CHECKED_IN" || record.currentState === "ON_BREAK"
  ).length;

  const outworkToday = dashboardStats?.outworkToday || [];
  const onLeaveToday = dashboardStats?.onLeaveToday || [];
  const birthdays = dashboardStats?.birthdays || [];
  const currentMonthName = dashboardStats?.currentMonthName || "November";

  // Day Off employees today (strictly attendance-eligible tick-marked employees)
  const dayOffToday = React.useMemo(() => {
    if (dashboardStats?.dayOffToday && Array.isArray(dashboardStats.dayOffToday)) {
      return dashboardStats.dayOffToday;
    }
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const todayDayName = dayNames[new Date().getDay()];
    const orgWeekendDays = Array.isArray((organization as any)?.weekendDays) && (organization as any).weekendDays.length > 0
      ? (organization as any).weekendDays
      : ["Friday"];
    const rosterDeptIds = Array.isArray((organization as any)?.rosterDepartmentIds)
      ? (organization as any).rosterDepartmentIds
      : [];
    const orgHasRoster = Boolean((organization as any)?.hasRosterDuty);

    return attendanceEligibleEmployees
      .filter((emp) => {
        const isRosterEmp = Boolean(orgHasRoster && emp.departmentId && rosterDeptIds.includes(emp.departmentId));
        const empRosterOffDays = Array.isArray((emp as any).rosterOffDays) ? (emp as any).rosterOffDays : [];
        return isRosterEmp ? empRosterOffDays.includes(todayDayName) : orgWeekendDays.includes(todayDayName);
      })
      .map((emp) => ({
        id: emp.id,
        userId: emp.id,
        fullName: emp.fullName,
        employeeId: emp.employeeId,
        avatarUrl: emp.avatarUrl || null,
        department: emp.department?.name || "General",
        offDayType: "Weekly Off",
        dayName: todayDayName,
      }));
  }, [dashboardStats?.dayOffToday, attendanceEligibleEmployees, organization]);

  // Attendance metrics calculation
  // Strictly reflects tick-marked active personnel count
  const totalEmployeesCount =
    typeof dashboardStats?.totalActive === "number"
      ? dashboardStats.totalActive
      : attendanceEligibleEmployees.length;
  const presentCount = eligibleAttendance.length;
  const onLeaveCount = onLeaveToday.length;
  const absentCount = Math.max(0, totalEmployeesCount - (presentCount + onLeaveCount));
  const attendanceRate = totalEmployeesCount > 0 ? ((presentCount / totalEmployeesCount) * 100).toFixed(1) : "0";
  const absentRate = totalEmployeesCount > 0 ? ((absentCount / totalEmployeesCount) * 100).toFixed(1) : "0";
  const onLeaveRate = totalEmployeesCount > 0 ? ((onLeaveCount / totalEmployeesCount) * 100).toFixed(1) : "0";

  // Department-wise Attendance breakdown calculation (strictly attendance-eligible tick-marked employees)
  const deptAttendanceList = React.useMemo(() => {
    // Collect unique department IDs from employees
    const map = new Map<string, { id: string; name: string; total: number; present: number }>();

    // Seed from departments list
    departments.forEach((d) => {
      map.set(d.id, { id: d.id, name: d.name, total: 0, present: 0 });
    });

    // Populate total counts from active attendance-eligible employees
    attendanceEligibleEmployees.forEach((emp) => {
      const deptId = emp.department?.id || emp.departmentId || "unassigned";
      const deptName = emp.department?.name || "General";
      if (!map.has(deptId)) {
        map.set(deptId, { id: deptId, name: deptName, total: 0, present: 0 });
      }
      const entry = map.get(deptId)!;
      entry.total += 1;
    });

    // Populate present counts from attendance
    eligibleAttendance.forEach((att: any) => {
      const deptId = att.user?.department?.id || "unassigned";
      if (map.has(deptId)) {
        map.get(deptId)!.present += 1;
      }
    });

    return Array.from(map.values())
      .filter((d) => d.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [departments, attendanceEligibleEmployees, eligibleAttendance]);

  // Status breakdown summary for attendance-eligible employees
  const statusSummaryText = React.useMemo(() => {
    if (dashboardStats?.statusSummary) {
      return dashboardStats.statusSummary;
    }
    const map = new Map<string, number>();
    attendanceEligibleEmployees.forEach((emp) => {
      const rawCode = emp.status || "ACTIVE";
      const config = configuredStatuses.find((c) => c.code === rawCode);
      const rawName = config?.name || (rawCode === "ACTIVE" ? "Permanent" : rawCode.replace(/_/g, " "));
      const formatted = rawName.toLowerCase().split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
      map.set(formatted, (map.get(formatted) || 0) + 1);
    });
    const summary = Array.from(map.entries()).map(([name, count]) => `${name}: ${count}`).join(", ");
    return summary || `${totalEmployeesCount} active personnel count`;
  }, [dashboardStats?.statusSummary, attendanceEligibleEmployees, configuredStatuses, totalEmployeesCount]);

  // Top KPI Metric Cards (Active, In-Office, Out of Work, Late, On Leave)
  const kpiCards = [
    {
      title: "Total Employees",
      value: statsLoading && employeesLoading ? "..." : totalEmployeesCount,
      hint: statusSummaryText,
      icon: Users,
      tone: "text-blue-600 bg-blue-50 border-blue-200",
      href: "/admin/employees",
    },
    {
      title: "Currently in Office",
      value: attendanceLoading ? "..." : working,
      hint: `${presentCount} present today (${Math.max(0, presentCount - working)} checked out)`,
      icon: Clock3,
      tone: "text-emerald-700 bg-emerald-50 border-emerald-200",
      href: "/admin/attendance",
    },
    {
      title: "Out of Work",
      value: statsLoading ? "..." : outworkToday.length,
      hint: "Approved field visits & off-site duties",
      icon: Briefcase,
      tone: "text-purple-600 bg-purple-50 border-purple-200",
      href: "/admin/outwork",
    },
    {
      title: "Late Arrivals",
      value: attendanceLoading ? "..." : late,
      hint: "Logged after shift threshold",
      icon: CalendarDays,
      tone: "text-rose-600 bg-rose-50 border-rose-200",
      href: "/admin/attendance",
    },
    {
      title: "On Leave Today",
      value: statsLoading ? "..." : onLeaveCount,
      hint: "Covered by approved leave request",
      icon: Palmtree,
      tone: "text-amber-600 bg-amber-50 border-amber-200",
      href: "/admin/leave",
    },
  ];

  // Static Upcoming Events & Activities as requested
  const staticEvents = [
    {
      id: "1",
      title: "Monthly Team Meeting",
      dateBadge: "Nov 10",
      icon: Megaphone,
      tone: "text-amber-600 bg-amber-50",
    },
    {
      id: "2",
      title: "Product Photography Training",
      dateBadge: "Nov 15",
      icon: GraduationCap,
      tone: "text-purple-600 bg-purple-50",
    },
    {
      id: "3",
      title: "Q4 Campaign Planning",
      dateBadge: "Nov 20",
      icon: Trophy,
      tone: "text-amber-500 bg-amber-50",
    },
    {
      id: "4",
      title: "E-commerce Sales Review",
      dateBadge: "Nov 28",
      icon: Users2,
      tone: "text-indigo-600 bg-indigo-50",
    },
  ];

  // Presentation-only helpers (data above is unchanged)
  const glance = usePagination(eligibleAttendance as any[], 6);
  const deptPage = usePagination(deptAttendanceList, 6);
  const attendanceChart: ChartDatum[] = [
    { label: "Present", value: presentCount, color: "#10b981" },
    { label: "Absent", value: absentCount, color: "#f43f5e" },
    { label: "On Leave", value: onLeaveCount, color: "#f59e0b" },
  ];
  const kpiTones: Tone[] = ["blue", "emerald", "violet", "rose", "amber"];
  const todayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" }).format(new Date());
  const linkCls = "text-[12.5px] font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1";

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="Overview"
        description={todayLabel}
        actions={
          <>
            <Link href="/admin/attendance" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 transition-colors">
              <Clock3 className="w-4 h-4 text-slate-500" />
              Live Monitor
            </Link>
            <Link href="/admin/employees" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-medium transition-colors">
              <UserRoundPlus className="w-4 h-4" />
              Add Employee
            </Link>
          </>
        }
      />

      {/* KPI cards */}
      <section className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {kpiCards.map(({ title, value, hint, icon, href }, i) => (
          <Link key={title} href={href} className="block">
            <StatCard
              label={title}
              value={value}
              hint={hint}
              icon={icon}
              tone={kpiTones[i]}
              loading={employeesLoading || attendanceLoading}
            />
          </Link>
        ))}
      </section>

      {/* Attendance today + department breakdown */}
      <section className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        <Card className="flex flex-col">
          <CardHeader
            title="Attendance Today"
            subtitle={`${totalEmployeesCount} enlisted personnel`}
            action={<Link href="/admin/attendance" className={linkCls}>Monitor <ArrowRight className="w-3.5 h-3.5" /></Link>}
          />
          <div className="p-5 flex-1 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-6">
            <DonutChart data={attendanceChart} centerValue={`${attendanceRate}%`} centerLabel="Attendance" />
            <ChartLegend data={attendanceChart} total={totalEmployeesCount} />
          </div>
        </Card>

        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader
            title="Department Attendance"
            subtitle="Present vs enlisted, today"
            icon={Building2}
            action={<span className="text-[11.5px] text-slate-400">Present / Enlisted</span>}
          />
          <div className="p-5 flex-1">
            <BarList
              rows={deptPage.pageItems.map((d) => ({ id: d.id, label: d.name, value: d.present, total: d.total }))}
              emptyText="No departments assigned yet."
            />
          </div>
          <Pagination page={deptPage.page} pageCount={deptPage.pageCount} total={deptPage.total} pageSize={deptPage.pageSize} onPageChange={deptPage.setPage} />
        </Card>
      </section>

      {/* Best employees: month-wise punctuality ranking */}
      <PunctualityLeaderboard />

      {/* Live activity + day off + birthdays */}
      <section className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        <Card className="flex flex-col">
          <CardHeader
            title="Today at a Glance"
            subtitle={`${attendance.length} punches recorded`}
            action={<Link href="/admin/attendance" className={linkCls}>Full log <ArrowRight className="w-3.5 h-3.5" /></Link>}
          />
          <div className="flex-1 divide-y divide-slate-100">
            {attendanceLoading ? (
              [1, 2, 3, 4].map((n) => (
                <div key={n} className="flex items-center gap-3 px-5 py-3">
                  <div className="h-8 w-8 rounded-full bg-slate-100 animate-pulse" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-32 bg-slate-100 rounded animate-pulse" />
                    <div className="h-2.5 w-20 bg-slate-100 rounded animate-pulse" />
                  </div>
                </div>
              ))
            ) : glance.total > 0 ? (
              glance.pageItems.map((record: any) => (
                <div key={record.id} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/60 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={record.user?.fullName} src={record.user?.avatarUrl} />
                    <div className="min-w-0">
                      <Link href={`/admin/employees/${record.user?.id}`} className="text-[13px] font-medium text-slate-900 hover:text-emerald-700 truncate block">
                        {record.user?.fullName}
                      </Link>
                      <p className="text-[11.5px] text-slate-500 truncate">
                        {record.user?.employeeId} · {record.user?.department?.name || "General"}
                      </p>
                    </div>
                  </div>
                  {record.status === "LATE" ? (
                    <Badge tone="rose" dot>Late</Badge>
                  ) : record.currentState === "CHECKED_OUT" ? (
                    <Badge tone="slate">Checked out</Badge>
                  ) : record.currentState === "ON_BREAK" ? (
                    <Badge tone="amber" dot>On break</Badge>
                  ) : (
                    <Badge tone="emerald" dot>Present</Badge>
                  )}
                </div>
              ))
            ) : (
              <EmptyState icon={Clock3} title="No attendance yet" description="Punches will appear here live." />
            )}
          </div>
          <Pagination page={glance.page} pageCount={glance.pageCount} total={glance.total} pageSize={glance.pageSize} onPageChange={glance.setPage} />
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            title="Day Off Today"
            subtitle={`${dayOffToday.length} employee${dayOffToday.length === 1 ? "" : "s"}`}
            icon={CalendarOff}
            action={<Link href="/admin/shifts" className={linkCls}>Roster <ArrowRight className="w-3.5 h-3.5" /></Link>}
          />
          <div className="flex-1 divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
            {dayOffToday.length > 0 ? (
              dayOffToday.map((person: any) => (
                <div key={person.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={person.fullName} src={person.avatarUrl} />
                    <div className="min-w-0">
                      <Link href={`/admin/employees/${person.userId || person.id}`} className="text-[13px] font-medium text-slate-900 hover:text-emerald-700 truncate block">
                        {person.fullName}
                      </Link>
                      <p className="text-[11.5px] text-slate-500 truncate">{person.department}</p>
                    </div>
                  </div>
                  <Badge tone="amber">{person.offDayType || "Day Off"}</Badge>
                </div>
              ))
            ) : (
              <EmptyState icon={CheckCircle2} title="No day off today" description="Everyone is scheduled to work." />
            )}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            title="Birthdays"
            subtitle={currentMonthName}
            icon={Cake}
            action={
              <button onClick={() => setIsBirthdayModalOpen(true)} className={linkCls}>
                View all <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="flex-1 divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
            {birthdays.length > 0 ? (
              birthdays.map((person) => (
                <div key={person.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={person.fullName} src={person.avatarUrl} />
                    <div className="min-w-0">
                      <Link href={`/admin/employees/${person.id}`} className="text-[13px] font-medium text-slate-900 hover:text-emerald-700 truncate block">
                        {person.fullName}
                      </Link>
                      <p className="text-[11.5px] text-slate-500 truncate">{person.department}</p>
                    </div>
                  </div>
                  <Badge tone="emerald">
                    <Calendar className="w-3 h-3" />
                    {person.displayDate}
                  </Badge>
                </div>
              ))
            ) : (
              <EmptyState icon={Cake} title="No birthdays this month" description="Keep birth dates updated in employee profiles." />
            )}
          </div>
        </Card>
      </section>

      {/* Events + quick actions */}
      <section className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader title="Upcoming Events" subtitle="Company internal" icon={CalendarDays} />
          <div className="p-3 grid gap-2 sm:grid-cols-2">
            {staticEvents.map((event) => {
              const Icon = event.icon;
              return (
                <div key={event.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-100 hover:border-slate-200 hover:bg-slate-50/60 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" strokeWidth={1.75} />
                    </span>
                    <p className="text-[13px] font-medium text-slate-800 truncate">{event.title}</p>
                  </div>
                  <span className="text-[11.5px] font-medium text-slate-500 tabular-nums shrink-0">{event.dateBadge}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title="Quick Actions" icon={Zap} />
          <div className="p-3 grid grid-cols-2 gap-2">
            {[
              { href: "/admin/employees", label: "Add Employee", icon: UserRoundPlus },
              { href: "/admin/attendance", label: "Attendance", icon: Clock3 },
              { href: "/admin/outwork", label: "Out of Work", icon: Briefcase },
              { href: "/admin/leave", label: "Leave", icon: Palmtree },
            ].map((a) => (
              <Link
                key={a.label}
                href={a.href}
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-lg border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors text-center group"
              >
                <a.icon className="w-5 h-5 text-slate-500 group-hover:text-emerald-600 transition-colors" strokeWidth={1.75} />
                <span className="text-[12.5px] font-medium text-slate-700">{a.label}</span>
              </Link>
            ))}
          </div>
          <div className="mt-auto px-5 py-3 border-t border-slate-100 flex items-center justify-between text-[12px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Shifts & late rules
            </span>
            <Link href="/admin/shifts" className={linkCls}>Manage <ArrowRight className="w-3.5 h-3.5" /></Link>
          </div>
        </Card>
      </section>

      {/* Birthday Modal for full list with search */}
      <EmployeeBirthdaysModal
        isOpen={isBirthdayModalOpen}
        onClose={() => setIsBirthdayModalOpen(false)}
        birthdays={birthdays}
        currentMonthName={currentMonthName}
      />
    </div>
  );
}
