'use client';

import { Avatar } from "@/components/ui/kit";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clock,
  User,
  CalendarDays,
  CalendarRange,
  FileSpreadsheet,
  HandCoins,
  Coins,
  Briefcase,
  MessageSquare,
  LogOut,
  Building2,
  MoreHorizontal,
  X,
  CalendarCheck,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { NotificationBell } from "@/components/shared/NotificationBell";

type PortalNavItem = {
  label: string;
  short?: string;
  description?: string;
  href: string;
  icon: LucideIcon;
};

const NAV_SECTIONS: { title: string; items: PortalNavItem[] }[] = [
  {
    title: "My Day",
    items: [
      { label: "Attendance", short: "Punch", href: "/portal/attendance", icon: Clock, description: "Check in, breaks & check out" },
      { label: "Attendance Logs", short: "Logs", href: "/portal/attendance/logs", icon: CalendarCheck, description: "Date-wise punch history & PDF" },
      { label: "Daily Work Report", short: "DWR", href: "/portal/dwr", icon: FileSpreadsheet, description: "Submit today's work progress" },
      { label: "Holiday Calendar", short: "Holidays", href: "/portal/holidays", icon: CalendarRange, description: "Office holidays & off days" },
    ],
  },
  {
    title: "Requests",
    items: [
      { label: "Leave", short: "Leave", href: "/portal/leave", icon: CalendarDays, description: "Apply for leave & track approvals" },
      { label: "Outwork & Visits", short: "Outwork", href: "/portal/outwork", icon: Briefcase, description: "Field duty & client visits" },
      { label: "Loans & Advances", short: "Loans", href: "/portal/loans", icon: HandCoins, description: "Apply for loans, view installments" },
    ],
  },
  {
    title: "Me",
    items: [
      { label: "Payslips", short: "Payslip", href: "/portal/payslip", icon: Coins, description: "Monthly salary statements" },
      { label: "Team Chat", short: "Chat", href: "/portal/chat", icon: MessageSquare, description: "Message your colleagues" },
      { label: "My Profile", short: "Profile", href: "/portal/profile", icon: User, description: "Personal details, ID card & password" },
    ],
  },
];

// Mobile bottom bar: the 4 most-used destinations + "More"
const MOBILE_PRIMARY = ["/portal/attendance", "/portal/dwr", "/portal/outwork", "/portal/leave"];

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [isMoreDrawerOpen, setIsMoreDrawerOpen] = useState(false);

  useEffect(() => {
    setIsMoreDrawerOpen(false);
  }, [pathname]);

  const allItems = NAV_SECTIONS.flatMap((s) => s.items);
  const isActive = (href: string) =>
    href === "/portal/attendance" ? pathname === href : pathname === href || pathname.startsWith(href + "/");

  const mobilePrimary = MOBILE_PRIMARY.map((h) => allItems.find((i) => i.href === h)!).filter(Boolean);
  const mobileSecondary = allItems.filter((i) => !MOBILE_PRIMARY.includes(i.href));
  const isMoreActive = mobileSecondary.some((i) => isActive(i.href));

  const canOpenAdmin =
    user?.role === "OWNER" ||
    user?.role === "ADMIN" ||
    user?.role === "HR" ||
    user?.role === "PLATFORM_ADMIN" ||
    user?.isOwner ||
    user?.isDeptHead ||
    (user?.headedDepartments && user.headedDepartments.length > 0);

  // Admin / HR open the admin dashboard; department heads open their department's attendance monitor
  const adminHref = user?.role === "EMPLOYEE" ? "/admin/attendance" : "/admin";

  const isRemote = (user as any)?.workMode === "REMOTE";
  const currentItem = allItems.find((i) => isActive(i.href));

  const avatar = (size = 32) => <Avatar name={user?.fullName} src={user?.avatarUrl} size={size} className="bg-emerald-600 text-white" />;

  // Company logo (falls back to the first letter of the company name)
  const orgLogoUrl = user?.organization?.logoUrl || "";
  const [logoFailed, setLogoFailed] = useState(false);
  const companyLogo = () =>
    orgLogoUrl && !logoFailed ? (
      <img
        src={orgLogoUrl}
        alt={user?.organization?.name || ""}
        onError={() => setLogoFailed(true)}
        className="w-8 h-8 rounded-md bg-white border border-slate-100 p-0.5 object-contain shrink-0"
      />
    ) : (
      <div className="w-8 h-8 rounded-md bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
        {(user?.organization?.name || "H").charAt(0)}
      </div>
    );

  return (
    <div className="min-h-screen bg-page md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 h-screen sticky top-0 bg-white border-r border-slate-200">
        <div className="h-14 flex items-center gap-2.5 px-4 border-b border-slate-200">
          {companyLogo()}
          <div className="min-w-0 leading-tight">
            <p className="text-[13px] font-semibold text-slate-900 truncate">{user?.organization?.name || "HRMS Portal"}</p>
            <p className="text-[11px] text-slate-500">Employee Portal</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-3 space-y-4">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">{section.title}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 px-3 py-2 rounded-md text-[13.5px] font-medium transition-colors duration-150 ${
                        active ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? "text-emerald-600" : "text-slate-400"}`} strokeWidth={1.75} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          {canOpenAdmin && (
            <div>
              <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">Management</p>
              <Link
                href={adminHref}
                className="flex items-center gap-3 px-3 py-2 rounded-md text-[13.5px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <Building2 className="w-[18px] h-[18px] text-slate-400" strokeWidth={1.75} />
                <span>{user?.role === "EMPLOYEE" ? "Dept Head Console" : "Admin Console"}</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <div className="flex items-center gap-2">
            <Link href="/portal/profile" className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 rounded-md hover:bg-slate-50">
              {avatar()}
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-900 truncate">{user?.fullName}</p>
                <p className="text-[10px] text-slate-400 font-mono truncate">{user?.employeeId}</p>
              </div>
            </Link>
            <button onClick={logout} title="Log out" className="p-2 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col pb-20 md:pb-0">
        {/* Top Header */}
        <header className="h-14 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 border-b border-slate-200 px-4 md:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden">{companyLogo()}</div>
            <div className="min-w-0">
              <p className="md:hidden text-xs font-semibold text-slate-900 leading-tight truncate">
                {user?.organization?.name || "HRMS Portal"}
              </p>
              <p className="md:hidden text-[10px] text-slate-500 leading-tight truncate">
                {user?.employeeId} &bull; {user?.fullName}
              </p>
              <h1 className="hidden md:block text-[15px] font-semibold text-slate-900">{currentItem?.label || "Employee Portal"}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
            {isRemote && (
              <span className="px-2 py-0.5 rounded bg-navy-50 border border-navy-200 text-navy-700 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                Work From Home
              </span>
            )}
            {canOpenAdmin && (
              <Link
                href={adminHref}
                className="md:hidden text-xs font-semibold text-white bg-navy-800 hover:bg-navy-900 px-2.5 py-1.5 rounded-md flex items-center gap-1.5"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{user?.role === "EMPLOYEE" ? "Dept" : "Admin"}</span>
              </Link>
            )}
            <button
              onClick={logout}
              className="md:hidden p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
              title="Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-lg md:max-w-3xl mx-auto p-4 md:p-8">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-40 pb-safe">
        <div className="h-16 grid grid-cols-5">
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 ${active ? "text-emerald-700" : "text-slate-500"}`}
              >
                {active && <span className="absolute top-0 h-0.5 w-8 bg-emerald-600" />}
                <Icon className="w-5 h-5" />
                <span className={`text-[10px] ${active ? "font-semibold" : "font-medium"}`}>{item.short}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMoreDrawerOpen(true)}
            className={`relative flex flex-col items-center justify-center gap-0.5 ${
              isMoreActive || isMoreDrawerOpen ? "text-emerald-700" : "text-slate-500"
            }`}
          >
            {isMoreActive && <span className="absolute top-0 h-0.5 w-8 bg-emerald-600" />}
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" bottom sheet */}
      {isMoreDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div onClick={() => setIsMoreDrawerOpen(false)} className="fixed inset-0 bg-black/40 backdrop-blur-sm" />

          <div className="relative bg-white rounded-t-xl z-10 w-full max-h-[85vh] flex flex-col overflow-hidden pb-safe">
            <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                {avatar(40)}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{user?.fullName}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {user?.employeeId} &bull; {user?.department?.name || "General"}
                  </p>
                </div>
              </div>
              <button onClick={() => setIsMoreDrawerOpen(false)} className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-1 overflow-y-auto">
              {mobileSecondary.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center justify-between p-3 rounded-md border ${
                      active ? "bg-emerald-50 border-emerald-200" : "bg-white border-slate-100 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-md flex items-center justify-center ${active ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-slate-800 leading-tight">{item.label}</p>
                        <p className="text-[11px] text-slate-500 leading-tight mt-0.5">{item.description}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </Link>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setIsMoreDrawerOpen(false);
                  logout();
                }}
                className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 rounded-md border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
