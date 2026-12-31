'use client';

import React, { useEffect, useState, useRef } from "react";
import { useLivePoll } from "@/lib/liveStatus";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { NotificationBell } from "@/components/shared/NotificationBell";
import { apiClient } from "@/services/api";
import { usePendingRegistrationsCount, useRosterShiftRequests, useAdminLateRequests, useDayOffRequests } from "@/hooks";
import {
  Users,
  Sliders,
  ChevronLeft,
  ChevronDown,
  CalendarCheck,
  LogOut,
  LayoutDashboard,
  Building2,
  Check,
  PlusCircle,
  ShieldCheck,
  Cpu,
  Layers,
  FileText,
  Briefcase,
  MapPin,
  HandCoins,
  CalendarDays,
  CalendarRange,
  FileSignature,
  Download,
  UserCheck,
  Award,
  Menu,
  X,
  Clock,
  Wallet,
  Gift,
  Settings2,
  ChevronRight,
  ClipboardCheck,
  type LucideIcon,
  BellRing,
} from "lucide-react";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  perm?: string;
  exact?: boolean;
};

type NavSection = {
  id: string;
  title: string;
  items: NavItem[];
};

// Group icon (shown on the collapsible group row and in the collapsed rail)
const SECTION_ICONS: Record<string, LucideIcon> = {
  workspace: LayoutDashboard,
  attendance: CalendarCheck,
  approvals: ClipboardCheck,
  people: Users,
  payroll: Wallet,
  operations: Cpu,
  settings: Settings2,
  "dept-attendance": CalendarCheck,
  dept: Building2,
};

// Small uppercase label printed above related groups
const SECTION_LABELS: Record<string, string> = {
  workspace: "Overview",
  attendance: "Workforce",
  approvals: "Workforce",
  people: "Workforce",
  payroll: "Finance",
  operations: "Administration",
  settings: "Administration",
  "dept-attendance": "My Department",
  dept: "My Department",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, refreshProfile } = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const workspaceMenuRef = useRef<HTMLDivElement>(null);

  // Desktop Suite Update Checker (Runs only ONCE when application boots/opens)
  const [updateAvailable, setUpdateAvailable] = useState<{
    versionName: string;
    fileSizeMb: number;
    patchZipUrl: string;
    releaseNotes?: string;
  } | null>(null);

  useEffect(() => {
    // Only check if running on Desktop Suite (localhost / 127.0.0.1)
    if (typeof window === "undefined") return;
    const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (!isLocal) return;

    const hasCheckedSession = sessionStorage.getItem("smarthrm_update_checked");
    if (hasCheckedSession) return;
    sessionStorage.setItem("smarthrm_update_checked", "true");

    fetch("http://localhost:7000/api/settings/check-update?currentVersionCode=1")
      .then((res) => res.json())
      .then((data) => {
        if (data?.hasUpdate) {
          setUpdateAvailable({
            versionName: data.versionName || "v2.1.0-Patch",
            fileSizeMb: data.fileSizeMb || 6.8,
            patchZipUrl: data.patchZipUrl || "https://app.creativeboxbd.com/downloads/SmartHRM-Desktop-Patch.zip",
            releaseNotes: data.releaseNotes,
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("access_token")) {
      router.replace("/login");
    } else {
      refreshProfile();
    }
  }, [router]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (workspaceMenuRef.current && !workspaceMenuRef.current.contains(event.target as Node)) {
        setIsWorkspaceMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isOwner = Boolean(
    user?.isOwner ||
    user?.role === "OWNER" ||
    (user?.email && user?.organization?.ownerEmail && user?.email.toLowerCase() === user?.organization?.ownerEmail.toLowerCase())
  );
  const isDeptHeadOnly = Boolean(
    user?.role === "EMPLOYEE" &&
    (user?.isDeptHead || (user?.headedDepartments && user.headedDepartments.length > 0))
  );
  const userPerms = Array.isArray(user?.permissions) ? user.permissions : [];
  const hasFullAccess = user?.role === "PLATFORM_ADMIN" || user?.role === "OWNER" || user?.role === "ADMIN" || isOwner;

  // Department Heads (role EMPLOYEE) may only open their department's attendance views and shift requests
  const DEPT_HEAD_ROUTES = ["/admin/attendance", "/admin/attendance/reports", "/admin/attendance/individual", "/admin/departments"];
  useEffect(() => {
    if (isDeptHeadOnly && !DEPT_HEAD_ROUTES.includes(pathname)) {
      router.replace("/admin/attendance");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDeptHeadOnly, pathname, router]);

  const hasPerm = (requiredPerm?: string) => {
    if (hasFullAccess || !requiredPerm) return true;
    if (userPerms.includes(requiredPerm)) return true;
    // If user has no permissions explicitly listed yet and is HR, default to standard HR items
    if (userPerms.length === 0 && user?.role === "HR") {
      const defaultHrExcluded = ["employees.permissions", "employees.roles", "organization.settings", "employees.delete"];
      return !defaultHrExcluded.includes(requiredPerm);
    }
    return false;
  };

  // Well-structured, grouped navigation
  const allSections: NavSection[] = [
    {
      id: "workspace",
      title: "Workspace",
      items: [{ label: "Overview", href: "/admin", icon: LayoutDashboard, exact: true }],
    },
    {
      id: "attendance",
      title: "Time & Attendance",
      items: [
        { label: "Attendance Monitor", href: "/admin/attendance", icon: CalendarCheck, perm: "attendance.view", exact: true },
        { label: "Attendance Reports", href: "/admin/attendance/reports", icon: FileText, perm: "attendance.view" },
        { label: "Individual Report", href: "/admin/attendance/individual", icon: UserCheck, perm: "attendance.view" },
        { label: "Shift Schedules", href: "/admin/shifts", icon: Clock, perm: "shift.settings" },
        { label: "Holiday Calendar", href: "/admin/holidays", icon: CalendarRange, perm: "attendance.view" },
      ],
    },
    {
      id: "approvals",
      title: "Requests & Approvals",
      items: [
        { label: "Leave Requests", href: "/admin/leave", icon: CalendarDays },
        { label: "Outwork & Visits", href: "/admin/outwork", icon: MapPin },
        { label: "Company Loans", href: "/admin/loans", icon: HandCoins },
        { label: "Departments / Shift Requests", href: "/admin/departments", icon: Building2, perm: "departments.manage" },
      ],
    },
    {
      id: "people",
      title: "People",
      items: [
        { label: "Employee Directory", href: "/admin/employees", icon: Users, perm: "employees.view" },
        { label: "Registration Forms", href: "/admin/employee-registration", icon: FileSignature, perm: "employees.registration" },
        { label: "Designations", href: "/admin/designations", icon: Award, perm: "designations.manage" },
        { label: "Lifecycle & ATS", href: "/admin/lifecycle", icon: Briefcase, perm: "employees.view" },
      ],
    },
    {
      id: "payroll",
      title: "Payroll",
      items: [
        { label: "Payroll Run", href: "/admin/payroll", icon: Wallet, perm: "payroll.view", exact: true },
        { label: "Salary Setup", href: "/admin/payroll/salaries", icon: HandCoins, perm: "payroll.view" },
        { label: "Bonus & Adjustments", href: "/admin/payroll/adjustments", icon: Gift, perm: "payroll.view" },
        { label: "Payroll Rules", href: "/admin/payroll/settings", icon: Settings2, perm: "payroll.view" },
      ],
    },
    {
      id: "operations",
      title: "Operations",
      items: [
        { label: "Biometric & Hardware", href: "/admin/devices", icon: Cpu, perm: "devices.view" },
        { label: "MIS & Compliance", href: "/admin/reports", icon: Sliders, perm: "reports.export" },
      ],
    },
    {
      id: "settings",
      title: "Settings",
      items: [
        { label: "Core HR & Branches", href: "/admin/settings/core-hr", icon: Layers, perm: "organization.settings" },
        { label: "Permission & Access", href: "/admin/settings/permissions", icon: ShieldCheck, perm: "employees.permissions" },
        { label: "Organization & Branding", href: "/admin/settings/organization", icon: Building2, perm: "organization.settings" },
        { label: "Notifications", href: "/admin/settings/notifications", icon: BellRing, perm: "organization.settings" },
      ],
    },
  ];

  // Department Heads (without Admin/HR role) only see Departments & Shift Requests
  const sections: NavSection[] = isDeptHeadOnly
    ? [
        {
          id: "dept-attendance",
          title: "My Department",
          items: [
            { label: "Attendance Monitor", href: "/admin/attendance", icon: CalendarCheck, exact: true },
            { label: "Attendance Reports", href: "/admin/attendance/reports", icon: FileText },
            { label: "Individual Report", href: "/admin/attendance/individual", icon: UserCheck },
          ],
        },
        {
          id: "dept",
          title: "Requests",
          items: [{ label: "Departments & Shift Requests", href: "/admin/departments", icon: Building2 }],
        },
      ]
    : allSections
        .map((sec) => ({ ...sec, items: sec.items.filter((i) => hasPerm(i.perm)) }))
        .filter((sec) => sec.items.length > 0);

  const isItemActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");

  // Pending activity badges: updated by live push; 10s poll only if the live connection is down
  const livePoll = useLivePoll(10000);
  const { data: outworkRecords = [] } = useQuery<any[]>({
    queryKey: ["admin", "outwork"],
    queryFn: async () => {
      const { data } = await apiClient.get<any[]>("/outwork");
      return data;
    },
    refetchInterval: livePoll,
    staleTime: 5000,
  });

  const { data: leaveRecords = [] } = useQuery<any[]>({
    queryKey: ["admin", "leaves"],
    queryFn: async () => {
      const { data } = await apiClient.get<any[]>("/leave");
      return data;
    },
    refetchInterval: livePoll,
    staleTime: 5000,
  });

  const { count: pendingRegistrationCount = 0 } = usePendingRegistrationsCount();

  const { data: loanRecords = [] } = useQuery<any[]>({
    queryKey: ["admin", "loans"],
    queryFn: async () => {
      const { data } = await apiClient.get<any[]>("/loans");
      return data;
    },
    refetchInterval: livePoll,
    staleTime: 5000,
  });

  const { data: rosterShiftRequests = [] } = useRosterShiftRequests();
  const { data: lateRequests = [] } = useAdminLateRequests("PENDING", !isDeptHeadOnly);

  const pendingOutworkCount = Array.isArray(outworkRecords) ? outworkRecords.filter((r) => r.status === "PENDING").length : 0;
  const pendingLeaveCount = Array.isArray(leaveRecords) ? leaveRecords.filter((l) => l.status === "PENDING").length : 0;
  const pendingLoanCount = Array.isArray(loanRecords) ? loanRecords.filter((l) => l.status === "PENDING").length : 0;
  const { data: dayOffRequests = [] } = useDayOffRequests("PENDING");
  const pendingRosterShiftCount =
    (Array.isArray(rosterShiftRequests) ? rosterShiftRequests.filter((r) => r.status === "PENDING").length : 0) +
    (Array.isArray(dayOffRequests) ? dayOffRequests.filter((r) => r.status === "PENDING").length : 0);
  const pendingLateReasonCount = Array.isArray(lateRequests) ? lateRequests.length : 0;

  const badgeCounts: Record<string, number> = isDeptHeadOnly ? { "/admin/departments": pendingRosterShiftCount } : {
    "/admin/outwork": pendingOutworkCount,
    "/admin/leave": pendingLeaveCount,
    "/admin/employee-registration": pendingRegistrationCount,
    "/admin/loans": pendingLoanCount,
    "/admin/departments": pendingRosterShiftCount,
    "/admin/attendance": pendingLateReasonCount,
  };

  const totalPendingBadges = isDeptHeadOnly
    ? pendingRosterShiftCount
    : pendingOutworkCount + pendingLeaveCount + pendingRegistrationCount + pendingLoanCount + pendingRosterShiftCount + pendingLateReasonCount;

  const orgName = user?.organization?.name || "Ekhone IT";
  const orgLogo = user?.organization?.logoUrl;

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Close mobile drawer when route changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  const expanded = isSidebarOpen || isMobileMenuOpen;

  // Current page title for header breadcrumb
  const currentItem = sections.flatMap((s) => s.items).find((i) => isItemActive(i));
  const currentSection = sections.find((s) => s.items.some((i) => isItemActive(i)));
  const pageTitle =
    currentItem?.label ||
    (pathname.startsWith("/admin/employees/") ? "Employee Profile" : pathname.split("/").pop()?.replace(/-/g, " ") || "Dashboard");

  return (
    <div className="min-h-screen md:h-screen bg-page text-slate-800 flex flex-col md:flex-row md:overflow-hidden">
      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 md:hidden"
        />
      )}

      {/* Sidebar: Desktop fixed/collapsible + Mobile sliding drawer */}
      <aside
        className={`print:hidden fixed md:sticky top-0 bottom-0 left-0 z-50 bg-white border-r border-slate-200 transition-[width,transform] duration-300 ease-in-out flex flex-col h-screen shrink-0 ${
          isMobileMenuOpen ? "translate-x-0 w-72 max-w-[85vw] shadow-xl" : "-translate-x-full md:translate-x-0"
        } ${isSidebarOpen ? "md:w-64" : "md:w-20"}`}
      >
        {/* Brand / Workspace */}
        <div className="h-14 flex items-center gap-2 px-3 border-b border-slate-200 shrink-0 relative" ref={workspaceMenuRef}>
          <button
            onClick={() => expanded && setIsWorkspaceMenuOpen(!isWorkspaceMenuOpen)}
            className={`flex-1 min-w-0 flex items-center gap-2.5 h-10 px-1.5 rounded-md transition-colors ${
              expanded ? "hover:bg-slate-50" : "justify-center"
            }`}
            title={!expanded ? orgName : undefined}
          >
            {orgLogo ? (
              <img src={orgLogo} alt={orgName} className="w-8 h-8 rounded-md object-contain bg-white border border-slate-100 p-0.5 shrink-0" />
            ) : (
              <div className="w-8 h-8 rounded-md bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                {orgName.charAt(0).toUpperCase()}
              </div>
            )}
            {expanded && (
              <>
                <div className="min-w-0 flex-1 text-left leading-tight">
                  <p className="text-[13px] font-semibold text-slate-900 truncate">{orgName}</p>
                  <p className="text-[11px] text-slate-500 truncate">{isDeptHeadOnly ? "Department Console" : "Admin Console"}</p>
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${isWorkspaceMenuOpen ? "rotate-180" : ""}`} />
              </>
            )}
          </button>

          <button
            onClick={() => setIsMobileMenuOpen(false)}
            className="md:hidden p-2 rounded-md text-slate-500 hover:bg-slate-100"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>

          {isWorkspaceMenuOpen && expanded && (
            <div className="absolute left-3 right-3 top-[52px] bg-white text-slate-700 border border-slate-200 rounded-lg shadow-lg z-50 overflow-hidden">
              <div className="px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 bg-slate-50 border-b border-slate-100">Workspace</div>
              <div className="p-1.5 space-y-0.5">
                <div className="flex items-center justify-between px-2.5 py-2 rounded-md bg-emerald-50 text-[13px] font-medium text-emerald-800">
                  <span className="truncate">{orgName}</span>
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
                <Link
                  href="/admin/settings/organization"
                  onClick={() => setIsWorkspaceMenuOpen(false)}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <Building2 className="w-4 h-4 text-slate-400" />
                  <span>Workspace Settings & Logo</span>
                </Link>
                <Link
                  href="/register-organization"
                  onClick={() => setIsWorkspaceMenuOpen(false)}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <PlusCircle className="w-4 h-4 text-slate-400" />
                  <span>Create new workspace</span>
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className={`flex-1 sidebar-scroll px-3 py-3 ${expanded ? "overflow-y-auto overflow-x-hidden" : "overflow-visible"}`}>
          <div className="space-y-0.5">
            {sections.map((section, sIdx) => {
              const GroupIcon = SECTION_ICONS[section.id] || LayoutDashboard;
              const label = SECTION_LABELS[section.id] || section.title;
              const prevLabel = sIdx > 0 ? SECTION_LABELS[sections[sIdx - 1].id] || sections[sIdx - 1].title : null;
              const showLabel = label !== prevLabel;
              const hasActive = section.items.some((i) => isItemActive(i));
              const isOpen = hasActive || !collapsedSections[section.id];
              const groupBadge = section.items.reduce((sum, i) => sum + (badgeCounts[i.href] || 0), 0);
              const isSingle = section.items.length === 1 && section.id === "workspace";

              return (
                <div key={section.id}>
                  {showLabel &&
                    (expanded ? (
                      <div className={`px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 ${sIdx > 0 ? "pt-4" : "pt-1"}`}>
                        {label}
                      </div>
                    ) : (
                      sIdx > 0 && <div className="my-2 mx-3 border-t border-slate-100" />
                    ))}

                  {!expanded ? (
                    /* Collapsed rail: one icon per group, dark tooltip on hover */
                    <Link
                      href={section.items[0].href}
                      className={`relative group flex items-center justify-center p-2.5 rounded-md transition-colors duration-150 ${
                        hasActive ? "bg-emerald-50 text-emerald-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      {isSingle ? (
                        React.createElement(section.items[0].icon, { className: "w-5 h-5", strokeWidth: 1.75 })
                      ) : (
                        <GroupIcon className="w-5 h-5" strokeWidth={1.75} />
                      )}
                      {groupBadge > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
                      <span className="absolute left-full ml-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-slate-900 text-white text-xs rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-lg">
                        {isSingle ? section.items[0].label : section.title}
                      </span>
                    </Link>
                  ) : isSingle ? (
                    (() => {
                      const item = section.items[0];
                      const Icon = item.icon;
                      const active = isItemActive(item);
                      return (
                        <Link
                          href={item.href}
                          className={`flex items-center gap-3 px-3 py-2 rounded-md transition-colors duration-150 ${
                            active ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          }`}
                        >
                          <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? "text-emerald-600" : "text-slate-400"}`} strokeWidth={1.75} />
                          <span className="text-[13.5px] font-medium truncate">{item.label}</span>
                        </Link>
                      );
                    })()
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setCollapsedSections((p) => ({ ...p, [section.id]: isOpen }))}
                        aria-expanded={isOpen}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors duration-150 select-none ${
                          hasActive ? "text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        }`}
                      >
                        <GroupIcon className={`w-[18px] h-[18px] shrink-0 ${hasActive ? "text-emerald-600" : "text-slate-400"}`} strokeWidth={1.75} />
                        <span className="flex-1 min-w-0 text-left text-[13.5px] font-medium truncate">{section.title}</span>
                        {!isOpen && groupBadge > 0 && (
                          <span className="px-1.5 min-w-[18px] text-center rounded-full bg-rose-500 text-white text-[10px] font-semibold leading-[18px]">
                            {groupBadge > 99 ? "99+" : groupBadge}
                          </span>
                        )}
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""} ${
                            hasActive ? "text-emerald-600" : "text-slate-400"
                          }`}
                        />
                      </button>

                      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                        <div className="overflow-hidden">
                          <div className="ml-[21px] mt-0.5 mb-1 space-y-0.5 border-l border-slate-200 pl-3">
                            {section.items.map((item) => {
                              const SubIcon = item.icon;
                              const active = isItemActive(item);
                              const badgeCount = badgeCounts[item.href] || 0;
                              return (
                                <Link
                                  key={item.href}
                                  href={item.href}
                                  className={`relative flex items-center gap-2.5 px-2.5 py-1.5 rounded-md transition-colors duration-150 text-[13px] ${
                                    active ? "bg-emerald-50 text-emerald-700 font-medium" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                  }`}
                                >
                                  {active && <span className="absolute -left-[13px] top-1.5 bottom-1.5 w-[2px] rounded-full bg-emerald-600" />}
                                  <SubIcon className={`w-[15px] h-[15px] shrink-0 ${active ? "text-emerald-600" : "text-slate-400"}`} strokeWidth={1.75} />
                                  <span className="flex-1 min-w-0 truncate">{item.label}</span>
                                  {badgeCount > 0 && (
                                    <span className="px-1.5 min-w-[18px] text-center text-[10px] font-semibold rounded-full leading-[18px] shrink-0 bg-rose-500 text-white">
                                      {badgeCount > 99 ? "99+" : badgeCount}
                                    </span>
                                  )}
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-200 shrink-0">
          <div className={`flex items-center gap-2 ${expanded ? "" : "justify-center"}`}>
            <Link
              href="/portal/profile"
              title="View & Edit My Profile"
              className={`flex items-center gap-2.5 min-w-0 p-1.5 rounded-md hover:bg-slate-50 transition-colors ${expanded ? "flex-1" : ""}`}
            >
              <div className="w-8 h-8 rounded-md bg-emerald-600 text-white flex items-center justify-center font-semibold text-xs shrink-0 overflow-hidden">
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  user?.fullName?.charAt(0) || "U"
                )}
              </div>
              {expanded && (
                <div className="overflow-hidden min-w-0 text-left leading-tight">
                  <p className="text-[13px] font-semibold text-slate-900 truncate">{user?.fullName || "HR Admin"}</p>
                  <p className="text-[11px] text-slate-500 truncate">{user?.email || "Signed in"}</p>
                </div>
              )}
            </Link>
            {expanded && (
              <button
                onClick={logout}
                title="Log out"
                className="p-2 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen md:h-screen md:overflow-hidden pb-16 md:pb-0 print:h-auto print:min-h-0 print:overflow-visible print:pb-0">
        {/* Header */}
        <header className="print:hidden h-14 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 border-b border-slate-200 px-3 md:px-6 flex items-center justify-between gap-2 shrink-0 sticky top-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="md:hidden -ml-1 inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="hidden md:inline-flex -ml-2 h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              title={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              aria-label="Toggle sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0 pl-1 md:pl-2 md:border-l md:border-slate-200">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400 leading-tight">
                <span>{currentSection?.title || "Workspace"}</span>
                <ChevronRight className="w-3 h-3" />
                <span className="text-slate-500 truncate max-w-[200px]">{pageTitle}</span>
              </div>
              <h2 className="text-[15px] font-semibold text-slate-900 capitalize truncate leading-tight">{pageTitle}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            {updateAvailable && (
              <a
                href={updateAvailable.patchZipUrl}
                download="SmartHRM-Desktop-Patch.zip"
                title={`New update ${updateAvailable.versionName} available (${updateAvailable.fileSizeMb}MB). Click to download patch.`}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Update ({updateAvailable.versionName})</span>
              </a>
            )}

            {totalPendingBadges > 0 && (
              <Link
                href={isDeptHeadOnly ? "/admin/departments" : "/admin/leave"}
                className="hidden sm:inline-flex items-center gap-2 h-8 px-3 rounded-md border border-amber-200 bg-amber-50 text-amber-800 font-medium hover:bg-amber-100 transition-colors"
                title="Pending approvals"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                </span>
                {totalPendingBadges} pending
              </Link>
            )}

            <NotificationBell />
            <ThemeToggle />

            <Link
              href="/portal/attendance"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Punch Portal</span>
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <main
          className={`flex-1 p-3 sm:p-4 md:p-6 w-full min-h-0 flex flex-col print:p-0 print:m-0 print:overflow-visible ${
            pathname === "/admin/attendance" || pathname === "/admin/employees" ? "overflow-y-auto md:overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="print:hidden md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/90 backdrop-blur-md border-t border-slate-200/70 pb-safe">
          <div className="h-14 grid grid-cols-5">
            {(isDeptHeadOnly
              ? [
                  { href: "/admin/attendance", label: "Monitor", icon: CalendarCheck, active: pathname === "/admin/attendance" },
                  { href: "/admin/attendance/reports", label: "Reports", icon: CalendarDays, active: pathname === "/admin/attendance/reports" },
                  { href: "/admin/attendance/individual", label: "Individual", icon: Users, active: pathname === "/admin/attendance/individual" },
                  { href: "/admin/departments", label: "Requests", icon: Building2, active: pathname === "/admin/departments", badge: pendingRosterShiftCount },
                ]
              : [
                  { href: "/admin", label: "Home", icon: LayoutDashboard, active: pathname === "/admin" },
                  { href: "/admin/attendance", label: "Attendance", icon: CalendarCheck, active: pathname.startsWith("/admin/attendance") },
                  { href: "/admin/leave", label: "Leave", icon: CalendarDays, active: pathname.startsWith("/admin/leave"), badge: pendingLeaveCount },
                  { href: "/admin/employees", label: "People", icon: Users, active: pathname.startsWith("/admin/employees") },
                ]
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                    tab.active ? "text-emerald-700" : "text-slate-500"
                  }`}
                >
                  {tab.active && <span className="absolute top-0 h-0.5 w-8 bg-emerald-600" />}
                  <Icon className="w-5 h-5" />
                  <span>{tab.label}</span>
                  {tab.badge ? (
                    <span className="absolute top-1.5 right-[calc(50%-18px)] min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-4 text-center">
                      {tab.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-500"
            >
              <Menu className="w-5 h-5" />
              <span>Menu</span>
              {totalPendingBadges > 0 && <span className="absolute top-2 right-[calc(50%-14px)] h-2 w-2 rounded-full bg-rose-500" />}
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
