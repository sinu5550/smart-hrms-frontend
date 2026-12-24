'use client';

import { Avatar } from "@/components/ui/kit";
import { toast } from "@/lib/toast";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { parseApiError } from "@/services/api";
import { useAttendanceByDate, useAdminLateRequests, useShifts, useOrganization, QUERY_KEYS } from "@/hooks";
import LocationMapModal, { hasCoords, type PunchLocation } from "@/components/attendance/LocationMapModal";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { deviceService } from "@/services/device.service";
import { AttendanceService } from "@/services/attendance.service";
import {
  CalendarCheck,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Coffee,
  AlertTriangle,
  RefreshCw,
  User,
  Radio,
  Printer,
  UserCheck,
  ShieldAlert,
  Check,
  X,
  MessageSquare,
  MapPin,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  PremiumDateRangePicker,
  DateRangeValue,
} from "@/components/ui/PremiumDateRangePicker";
import { formatDate } from "@/lib/utils";

interface AttendanceRecord {
  id: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string | null;
  status: "PRESENT" | "LATE" | "HALF_DAY" | "ABSENT";
  currentState: "NOT_CHECKED_IN" | "CHECKED_IN" | "ON_BREAK" | "CHECKED_OUT";
  totalWorkMinutes?: number;
  totalBreakMinutes?: number;
  isOvertime?: boolean;
  overtimeMinutes?: number;
  ipAddress?: string;
  punchInDeviceType?: string;
  lateReason?: string | null;
  lateReasonStatus?: "PENDING" | "APPROVED" | "REJECTED" | null;
  lateReasonReviewNote?: string | null;
  manualAdjustedAt?: string | null;
  punchInLatitude?: number | null;
  punchInLongitude?: number | null;
  punchOutLatitude?: number | null;
  punchOutLongitude?: number | null;
  user: {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
    workMode?: string | null;
    department?: { id?: string; name: string } | null;
    designation?: { id?: string; name?: string; title?: string } | null;
  };
  breaks?: Array<{
    id: string;
    breakType: string;
    startTime: string;
    endTime?: string | null;
    durationMinutes?: number | null;
  }>;
}

export default function AdminAttendancePage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: orgInfo } = useOrganization();
  const remoteLocationRequired = Boolean(orgInfo?.remoteLocationRequired);
  const [mapRecord, setMapRecord] = useState<AttendanceRecord | null>(null);
  const isRemoteRecord = (r: AttendanceRecord) => r.user.workMode === "REMOTE" || r.punchInDeviceType === "WFH_REMOTE";
  const recordLocations = (r: AttendanceRecord): PunchLocation[] => {
    const out: PunchLocation[] = [];
    if (hasCoords(r.punchInLatitude, r.punchInLongitude)) {
      out.push({ label: "Check-in", time: r.checkInTime, latitude: r.punchInLatitude as number, longitude: r.punchInLongitude as number });
    }
    if (hasCoords(r.punchOutLatitude, r.punchOutLongitude)) {
      out.push({ label: "Check-out", time: r.checkOutTime, latitude: r.punchOutLatitude as number, longitude: r.punchOutLongitude as number });
    }
    return out;
  };
  // Remote rows show a location button when a location exists, or "No location" when the company requires it
  const renderLocationCell = (r: AttendanceRecord, compact = false) => {
    if (!isRemoteRecord(r)) return null;
    const locs = recordLocations(r);
    if (locs.length === 0) {
      return remoteLocationRequired ? (
        <span className={`${compact ? "" : "mt-1 "}inline-flex items-center gap-1 text-[10px] text-slate-400`}>
          <MapPin className="w-3 h-3" /> No location
        </span>
      ) : null;
    }
    return (
      <button
        type="button"
        onClick={() => setMapRecord(r)}
        className={`${compact ? "" : "mt-1 "}inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 print:hidden`}
        title="View location on map"
      >
        <MapPin className="w-3 h-3" /> Location
      </button>
    );
  };
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isPulling, setIsPulling] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  const todayStr = new Date().toLocaleDateString("en-CA");
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    preset: "TODAY",
    startDate: todayStr,
    endDate: todayStr,
  });

  // Query parameter: single date if start === end, else range
  const queryArg =
    dateRange.startDate === dateRange.endDate
      ? { date: dateRange.startDate }
      : { startDate: dateRange.startDate, endDate: dateRange.endDate };

  const { data, error, isLoading } = useAttendanceByDate(queryArg);
  // Department heads (role EMPLOYEE) get a read-only view of their own department
  const isReadOnlyViewer = Boolean(
    user &&
      !["PLATFORM_ADMIN", "OWNER", "ADMIN", "HR"].includes(String(user.role)) &&
      !(user as any).isOwner
  );
  const { data: lateRequests = [], refetch: refetchLateRequests } = useAdminLateRequests(undefined, Boolean(user) && !isReadOnlyViewer);
  const [activeTab, setActiveTab] = useState<"LOGS" | "LATE_REQUESTS">("LOGS");
  // Delay requests are an opt-in feature: the tab only shows when a shift has it switched on
  // (or older requests are still waiting for a decision).
  const { data: shiftList = [] } = useShifts();
  const delayRequestEnabled =
    shiftList.some((s) => s.requireLateReason) ||
    lateRequests.some((r: any) => r.lateReasonStatus === "PENDING");
  const [actioningId, setActioningId] = useState<string | null>(null);

  // Sync recent punches on page load if date is today
  useEffect(() => {
    let isMounted = true;
    const fetchLatestOnMount = async () => {
      try {
        await deviceService.syncAllDevices();
        if (isMounted) {
          queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.list(queryArg) });
        }
      } catch {
        // Silently skip if devices are offline during initial mount
      }
    };
    fetchLatestOnMount();
    return () => {
      isMounted = false;
    };
  }, []);

  const handlePullLatest = async () => {
    setIsPulling(true);
    setSyncFeedback(null);
    try {
      const isCustomRange = dateRange.startDate && dateRange.endDate;
      const res = await deviceService.syncAllDevices(
        isCustomRange
          ? { startDate: dateRange.startDate, endDate: dateRange.endDate, quick: false }
          : { quick: true }
      );
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.list(queryArg) });
      setSyncFeedback(res.message || "Attendance synced successfully!");
      setTimeout(() => setSyncFeedback(null), 4000);
    } catch (err: any) {
      setSyncFeedback(parseApiError(err) || "Failed to pull punches from terminal.");
      setTimeout(() => setSyncFeedback(null), 5000);
    } finally {
      setIsPulling(false);
    }
  };

  const records = data || [];

  const filteredRecords = records
    .filter((r) => {
      const q = searchTerm.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (r.user?.fullName || "").toLowerCase().includes(q) ||
        (r.user?.employeeId || "").toLowerCase().includes(q) ||
        (r.user?.email || "").toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === "ALL" || r.status === statusFilter || r.currentState === statusFilter;

      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      return (a.user?.employeeId || "").localeCompare(b.user?.employeeId || "", undefined, {
        numeric: true,
        sensitivity: "base",
      });
    });

  const stats = {
    totalCheckedIn: records.length,
    present: records.filter((r) => r.status === "PRESENT").length,
    late: records.filter((r) => r.status === "LATE").length,
    onBreak: records.filter((r) => r.currentState === "ON_BREAK").length,
    overtimeCount: records.filter((r) => (r.overtimeMinutes || 0) > 0).length,
    totalOvertimeMins: records.reduce((acc, r) => acc + (r.overtimeMinutes || 0), 0),
  };

  return (
    <div className="flex-1 md:h-full flex flex-col md:min-h-0 gap-4 md:overflow-hidden print:overflow-visible print:h-auto print:gap-2">
      {/* Official PDF Print Letterhead - Only shown during Print / PDF Export */}
      <div className="hidden print:flex items-center justify-between pb-3 mb-2 border-b-2 border-slate-900">
        <div className="flex items-center gap-3">
          {user?.organization?.logoUrl ? (
            <img
              src={user.organization.logoUrl}
              alt="Logo"
              className="w-12 h-12 object-contain rounded"
            />
          ) : (
            <div className="w-10 h-10 bg-emerald-800 text-white font-bold flex items-center justify-center rounded-lg text-lg">
              {user?.organization?.name ? user.organization.name.charAt(0).toUpperCase() : "E"}
            </div>
          )}
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 uppercase">
              {user?.organization?.name || "Ekhone HRM"}
            </h2>
            <p className="text-xs font-semibold text-emerald-800 tracking-wide">
              ATTENDANCE MONITORING REPORT
            </p>
          </div>
        </div>

        <div className="text-right text-xs">
          <p className="font-bold text-slate-900">
            Date / Range:{" "}
            <span className="font-mono text-emerald-900">
              {dateRange.startDate === dateRange.endDate
                ? formatDate(dateRange.startDate)
                : `${formatDate(dateRange.startDate)} — ${formatDate(dateRange.endDate)}`}
            </span>
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Total Employees Logged: <span className="font-bold text-slate-800">{filteredRecords.length}</span> · Generated: {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>
      </div>

      {/* Header Row - Sticky / Fixed at top */}
      <div className="shrink-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800 flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-emerald-700" /> Attendance Monitoring
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time biometric terminal punches, dynamic QR scans, and active work sessions.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap print:hidden">
          <Link
            href="/admin/attendance/individual"
            className="h-9 flex items-center gap-2 px-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold shadow-xs transition"
            title="Open Individual Attendance Report"
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Individual Report</span>
          </Link>

          <PremiumDateRangePicker
            value={dateRange}
            onChange={(val) => setDateRange(val)}
          />

          <button
            onClick={() => window.print()}
            disabled={filteredRecords.length === 0}
            className="h-9 flex items-center gap-2 px-3 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer"
            title="Print or Export Attendance Table to PDF"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-400" />
            <span>Print PDF</span>
          </button>

          <button
            onClick={handlePullLatest}
            disabled={isPulling}
            className="h-9 flex items-center gap-2 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-xs font-medium shadow-xs transition"
            title="Fetch latest punches directly from all active biometric machines"
          >
            <Radio className={`w-3.5 h-3.5 ${isPulling ? "animate-ping text-white" : ""}`} />
            <span>{isPulling ? "Pulling..." : "Pull Latest Attendance"}</span>
          </button>

          <button
            onClick={() => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.list(queryArg) })}
            className="h-9 w-9 flex items-center justify-center bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700 transition shadow-xs"
            title="Refresh logs"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-emerald-700" : ""}`} />
          </button>
        </div>
      </div>

      {syncFeedback && (
        <div className="shrink-0 flex items-center justify-between px-3.5 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg animate-in fade-in duration-200">
          <span>{syncFeedback}</span>
          <button onClick={() => setSyncFeedback(null)} className="text-emerald-600 hover:text-emerald-900 font-bold ml-2">×</button>
        </div>
      )}

      {/* Metrics Row - Sticky / Fixed */}
      <div className="shrink-0 grid grid-cols-2 sm:grid-cols-5 gap-3 print:hidden">
        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-800">
            <span>Logged Today</span>
            <CheckCircle2 className="w-4 h-4 text-slate-800" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-1.5">{stats.totalCheckedIn}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-800">
            <span>On-Time</span>
            <Clock className="w-4 h-4 text-slate-800" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-1.5">{stats.present}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-800">
            <span>Late Arrivals</span>
            <AlertTriangle className="w-4 h-4 text-rose-700" />
          </div>
          <p className="text-2xl font-bold text-rose-700 mt-1.5">{stats.late}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-800">
            <span>Currently on Break</span>
            <Coffee className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-600 mt-1.5">{stats.onBreak}</p>
        </div>

        <div className="bg-white border border-emerald-200 rounded-lg p-3 sm:p-4 col-span-2 sm:col-span-1 shadow-xs">
          <div className="flex items-center justify-between text-xs text-emerald-800">
            <span>Overtime</span>
            <Clock className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-1.5 mt-1.5">
            <span className="text-2xl font-bold text-emerald-700">{stats.overtimeCount}</span>
            <span className="text-xs text-emerald-600 font-mono">
              ({Math.floor(stats.totalOvertimeMins / 60)}h {stats.totalOvertimeMins % 60}m)
            </span>
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="shrink-0 flex items-center gap-2 border-b border-slate-200 print:hidden pb-1">
        <button
          onClick={() => setActiveTab("LOGS")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-t-lg transition flex items-center gap-1.5 ${
            activeTab === "LOGS"
              ? "bg-white text-emerald-700 border-b-2 border-emerald-600 font-bold"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <CalendarCheck className="w-3.5 h-3.5" />
          <span>Attendance Logs</span>
        </button>

        {!isReadOnlyViewer && delayRequestEnabled && (
        <button
          onClick={() => setActiveTab("LATE_REQUESTS")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-t-lg transition flex items-center gap-1.5 relative ${
            activeTab === "LATE_REQUESTS"
              ? "bg-white text-amber-700 border-b-2 border-amber-600 font-bold"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Late Reason Approvals</span>
          {lateRequests.filter((r: any) => r.lateReasonStatus === "PENDING").length > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white animate-pulse">
              {lateRequests.filter((r: any) => r.lateReasonStatus === "PENDING").length}
            </span>
          )}
        </button>
        )}
        {isReadOnlyViewer && (
          <span className="ml-auto text-[11px] font-medium text-slate-500">Department view · read only</span>
        )}
      </div>

      {activeTab === "LATE_REQUESTS" && !isReadOnlyViewer && delayRequestEnabled ? (
        <div className="flex-1 md:min-h-0 bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm flex flex-col p-4 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <span>Late Arrival Reason Approvals</span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Review employee explanations for late check-in. Approving retains their actual punch-in time; rejecting marks them absent.
              </p>
            </div>
            <button
              onClick={() => refetchLateRequests()}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
          </div>

          {lateRequests.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-xs">
              No late reason submissions found.
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3">
              {lateRequests.map((req: any) => (
                <div
                  key={req.id}
                  className="p-4 rounded-lg border border-slate-200 bg-white shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900">{req.user?.fullName}</span>
                        <span className="text-[10px] text-slate-500 font-mono">({req.user?.employeeId})</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {req.user?.department?.name || "General"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Date: <span className="font-medium text-slate-700">{formatDate(req.date)}</span> · Shift:{" "}
                        <span className="font-medium text-slate-700">
                          {req.user?.shift?.shiftName || "Standard"} ({req.user?.shift?.startTime} - {req.user?.shift?.endTime})
                        </span>{" "}
                        · Real Check-In:{" "}
                        <span className="font-mono font-bold text-rose-600">
                          {new Date(req.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </p>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        req.lateReasonStatus === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          : req.lateReasonStatus === "REJECTED"
                          ? "bg-rose-100 text-rose-800 border border-rose-200"
                          : "bg-amber-100 text-amber-800 border border-amber-200 animate-pulse"
                      }`}
                    >
                      {req.lateReasonStatus === "APPROVED"
                        ? "Approved"
                        : req.lateReasonStatus === "REJECTED"
                        ? "Rejected (Absent)"
                        : "Pending Action"}
                    </span>
                  </div>

                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs space-y-1">
                    <span className="font-bold text-amber-900 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                      Employee&apos;s Explanation:
                    </span>
                    <p className="text-slate-800 pl-5 italic">
                      &quot;{req.lateReason || "No explanation provided."}&quot;
                    </p>
                  </div>

                  {req.lateReasonStatus === "PENDING" && (
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                      <button
                        disabled={actioningId === req.id}
                        onClick={async () => {
                          const note = prompt("Optional note for rejection:") || "";
                          try {
                            setActioningId(req.id);
                            await AttendanceService.actionAdminLateRequest(req.id, "REJECT", note);
                            toast.success("Late reason rejected. Marked absent.");
                            await refetchLateRequests();
                            await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.list(queryArg) });
                          } catch (err) {
                            toast.error(parseApiError(err));
                          } finally {
                            setActioningId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject (Mark Absent)</span>
                      </button>

                      <button
                        disabled={actioningId === req.id}
                        onClick={async () => {
                          try {
                            setActioningId(req.id);
                            await AttendanceService.actionAdminLateRequest(req.id, "APPROVE");
                            toast.success("Late reason approved.");
                            await refetchLateRequests();
                            await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.attendance.list(queryArg) });
                          } catch (err) {
                            toast.error(parseApiError(err));
                          } finally {
                            setActioningId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1 shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve (Keep Real Check-In)</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Filters Bar - Sticky / Fixed */}
      <div className="print:hidden shrink-0 flex flex-col sm:flex-row gap-2.5 bg-white border border-slate-200 p-2.5 rounded-lg shadow-xs">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <Input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by employee name or ID..."
            className="h-8 rounded-lg pl-9 text-[12px]"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <Select
            value={statusFilter}
            onValueChange={setStatusFilter}
            triggerClassName="h-8 min-w-44 text-[12px]"
            options={[{value:"ALL",label:"All Statuses"},{value:"PRESENT",label:"On-Time (Present)"},{value:"LATE",label:"Late"},{value:"ON_BREAK",label:"Currently on Break"},{value:"CHECKED_OUT",label:"Shift Concluded"}]}
          />
        </div>
      </div>

      {/* Attendance Records Table Container */}
      <div className="flex-1 md:min-h-0 bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm flex flex-col">
        {error ? (
          <div className="p-8 text-center text-xs text-rose-700 bg-rose-50/50 border-b border-rose-100 flex flex-col items-center justify-center gap-2">
            <span className="font-semibold text-rose-800">Connection Error</span>
            <span>{parseApiError(error)}</span>
          </div>
        ) : isLoading && records.length === 0 ? (
          <div className="overflow-y-auto no-scrollbar">
            <div className="sm:hidden p-3 space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="p-3.5 space-y-2.5 rounded-lg border border-slate-100 bg-white">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 bg-slate-200/80 rounded-md animate-pulse" />
                      <div className="h-2.5 w-24 bg-slate-200/80 rounded-md animate-pulse" />
                    </div>
                    <div className="h-5 w-16 bg-slate-200/80 rounded-full animate-pulse" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 p-2 rounded-lg bg-slate-50">
                    <div className="h-6 bg-slate-200/60 rounded-md animate-pulse" />
                    <div className="h-6 bg-slate-200/60 rounded-md animate-pulse" />
                    <div className="h-6 bg-slate-200/60 rounded-md animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="flex items-center justify-between gap-4 py-2 border-b border-slate-100">
                  <div className="h-4 w-40 bg-slate-200/80 rounded-md animate-pulse" />
                  <div className="h-4 w-24 bg-slate-200/80 rounded-md animate-pulse" />
                  <div className="h-4 w-28 bg-slate-200/80 rounded-md animate-pulse" />
                  <div className="h-4 w-20 bg-slate-200/80 rounded-md animate-pulse" />
                  <div className="h-5 w-16 bg-slate-200/80 rounded-full animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center text-slate-800 space-y-2">
            <User className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-xs">No attendance records found for this criteria.</p>
          </div>
        ) : (
          <div className="flex-1 md:overflow-y-auto overflow-x-auto table-scrollbar print:overflow-visible print:max-h-none print:h-auto">
            {/* Mobile Card List (Hidden on sm/md/lg and print) */}
            <div className="sm:hidden print:hidden divide-y divide-slate-200">
              {filteredRecords.map((item) => (
                <div key={item.id} className={`p-3.5 space-y-2.5 ${item.manualAdjustedAt ? "bg-rose-50" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                    <Avatar name={item.user.fullName} src={item.user.avatarUrl} size={32} />
                    <div className="min-w-0">
                      <p className="font-bold text-xs text-slate-900 truncate">{item.user.fullName}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {item.user.employeeId} · {item.user.department?.name || "General"}
                      </p>
                      {isRemoteRecord(item) && <div className="mt-1">{renderLocationCell(item, true)}</div>}
                    </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.currentState === "CHECKED_IN" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active
                        </span>
                      )}
                      {item.currentState === "ON_BREAK" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">
                          Break
                        </span>
                      )}
                      {item.currentState === "CHECKED_OUT" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          Ended
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        item.status === "PRESENT" ? "text-emerald-700 bg-emerald-50 border border-emerald-200" :
                        item.status === "LATE" ? "text-rose-700 bg-rose-50 border border-rose-200" :
                        "text-amber-700 bg-amber-50 border border-amber-200"
                      }`}>
                        {item.status === "PRESENT" ? "On-Time" : item.status === "LATE" ? "Late" : item.status === "HALF_DAY" ? "Half Day" : item.status}
                      </span>
                      {item.extremeDelay && (
                        <span className="text-[10px] font-medium text-rose-600">Extreme</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 text-[10px]">
                    <div>
                      <span className="text-slate-400 block">Check In</span>
                      <span className="font-mono font-bold text-slate-800">
                        {new Date(item.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Check Out</span>
                      <span className="font-mono font-bold text-slate-800">
                        {item.checkOutTime ? new Date(item.checkOutTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Work Time</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {item.totalWorkMinutes !== undefined ? `${Math.floor(item.totalWorkMinutes / 60)}h ${item.totalWorkMinutes % 60}m` : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Overtime</span>
                      <span className={`font-mono font-bold ${(item.overtimeMinutes || 0) > 0 ? "text-indigo-600" : "text-slate-400"}`}>
                        {(item.overtimeMinutes || 0) > 0 ? `${Math.floor(item.overtimeMinutes! / 60)}h ${item.overtimeMinutes! % 60}m` : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Full Table */}
            <div className="hidden sm:block print:block min-w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-20 bg-slate-100 text-slate-800 shadow-xs border-b border-slate-300">
                  <tr>
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Employee</th>
                    {dateRange.startDate !== dateRange.endDate && (
                      <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Date</th>
                    )}
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Department</th>
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Check-In</th>
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Check-Out</th>
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">State</th>
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Status</th>
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Work / Break</th>
                    <th className="py-3 px-4 font-bold bg-slate-100 tracking-wide text-slate-700 border-b border-slate-200">Overtime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredRecords.map((item) => (
                    <tr
                      key={item.id}
                      className={`transition border-b border-slate-200 ${item.manualAdjustedAt ? "bg-rose-50 hover:bg-rose-100/70" : "hover:bg-slate-50"}`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                        <Avatar name={item.user.fullName} src={item.user.avatarUrl} size={32} />
                        <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/admin/attendance/individual?userId=${item.user.id}`}
                            className="font-semibold text-slate-900 hover:text-emerald-700 transition"
                            title="Open Individual Report"
                          >
                            {item.user.fullName}
                          </Link>
                          <Link
                            href={`/admin/attendance/individual?userId=${item.user.id}`}
                            className="text-slate-400 hover:text-emerald-600 transition p-0.5 rounded hover:bg-emerald-50 print:hidden"
                            title="View Individual Attendance Report"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {item.user.employeeId}
                        </div>
                        </div>
                        </div>
                      </td>
                      {dateRange.startDate !== dateRange.endDate && (
                        <td className="py-3.5 px-4 font-mono text-slate-700">
                          {formatDate(item.date)}
                        </td>
                      )}
                      <td className="py-3.5 px-4 text-slate-800">
                        <div className="font-medium">{item.user.department?.name || "General"}</div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          {item.user.designation?.name || item.user.designation?.title || "Staff"}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 font-mono">
                        {new Date(item.checkInTime).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {isRemoteRecord(item) && <div className="font-sans">{renderLocationCell(item)}</div>}
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 font-mono">
                        {item.checkOutTime
                          ? new Date(item.checkOutTime).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "-"}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.currentState === "CHECKED_IN" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold text-slate-800 border border-emerald-200 bg-emerald-50/50">
                            Active
                          </span>
                        )}
                        {item.currentState === "ON_BREAK" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">
                            On Break
                          </span>
                        )}
                        {item.currentState === "CHECKED_OUT" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            Ended
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.status === "PRESENT" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            On-Time
                          </span>
                        )}
                        {item.status === "LATE" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            Late
                          </span>
                        )}
                        {item.extremeDelay && (
                          <div className="mt-1 text-[11px] font-medium text-rose-600">
                            Extreme Delay
                          </div>
                        )}
                        {item.status === "HALF_DAY" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Half Day
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 font-mono">
                        {item.totalWorkMinutes !== undefined
                          ? `${Math.floor(item.totalWorkMinutes / 60)}h ${
                              item.totalWorkMinutes % 60
                            }m`
                          : "-"}{" "}
                        / <span className="text-slate-500">{item.totalBreakMinutes || 0}m break</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono">
                        {(item.overtimeMinutes || 0) > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            +{Math.floor(item.overtimeMinutes! / 60)}h {item.overtimeMinutes! % 60}m
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      </>
      )}
      {mapRecord && (
        <LocationMapModal
          employeeName={mapRecord.user.fullName}
          employeeCode={mapRecord.user.employeeId}
          locations={recordLocations(mapRecord)}
          onClose={() => setMapRecord(null)}
        />
      )}
    </div>
  );
}
