'use client';

import React, { useMemo, useState } from "react";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, parseApiError } from "@/services/api";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  CalendarDays,
  Clock,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Plus,
  X,
  Download,
  UserRound,
  Phone,
  AlertCircle,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import { generateLeaveApplicationPdf } from "@/lib/leaveFormPdf";

interface LeaveRequestItem {
  id: string;
  type?: string;
  startDate: string;
  endDate: string;
  days?: number;
  totalDays: number;
  reason: string;
  createdAt: string;
  status: "APPROVED" | "PENDING" | "REJECTED" | "CANCELLED";
  cancelledDates?: string[] | null;
  cancelNote?: string | null;
  deptHeadStatus?: "APPROVED" | "PENDING" | "REJECTED" | null;
  deptHeadNote?: string | null;
  deptHeadActionedAt?: string | null;
  rejectionNote?: string | null;
  leaveDates?: string[] | null;
  handoverNote?: string | null;
  contactDuringLeave?: string | null;
  handoverTo?: { id: string; fullName: string; employeeId: string } | null;
  leaveType?: { name: string; isPaid?: boolean };
  user?: {
    id: string;
    fullName: string;
    employeeId: string;
    phone?: string | null;
    department?: { name: string } | null;
    designation?: { name: string } | null;
  };
}

interface BalanceItem {
  leaveTypeId: string;
  name: string;
  isPaid: boolean;
  allowed: number;
  used: number;
  pending: number;
  remaining: number;
}

interface Colleague {
  id: string;
  fullName: string;
  employeeId: string;
  designation?: { name: string } | null;
  department?: { name: string } | null;
  group?: "DEPARTMENT" | "DEPT_HEAD";
  headOf?: string | null;
}

type LeaveCategory = "CASUAL" | "SICK" | "ANNUAL" | "MATERNITY" | "PATERNITY" | "UNPAID" | "SHORT_LEAVE";
type DateMode = "SINGLE" | "RANGE" | "MULTIPLE";

const CATEGORY_OPTIONS: { value: LeaveCategory; label: string }[] = [
  { value: "CASUAL", label: "Casual" },
  { value: "SICK", label: "Sick" },
  { value: "ANNUAL", label: "Earned / Annual" },
  { value: "MATERNITY", label: "Maternity" },
  { value: "PATERNITY", label: "Paternity" },
  { value: "UNPAID", label: "Unpaid" },
  { value: "SHORT_LEAVE", label: "Short Leave (Gate Pass)" },
];

const TYPE_LABEL: Record<string, string> = {
  CASUAL: "Casual",
  SICK: "Sick",
  ANNUAL: "Earned / Annual",
  MATERNITY: "Maternity",
  PATERNITY: "Paternity",
  UNPAID: "Unpaid",
};

const todayStr = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

const inclusiveDays = (a: string, b: string) =>
  Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000) + 1);

const statusBadge = (status?: string | null) =>
  status === "APPROVED"
    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : status === "REJECTED"
    ? "bg-rose-50 text-rose-800 border-rose-200"
    : status === "CANCELLED"
    ? "bg-slate-100 text-slate-600 border-slate-300"
    : "bg-amber-50 text-amber-800 border-amber-200";

import { CancelLeaveModal } from "@/components/leave/CancelLeaveModal";

// Character limits keep the printed application on a single A4 page
const LIMITS = { reason: 600, handoverNote: 300, contact: 100 } as const;

function CharCount({ value, max }: { value: string; max: number }) {
  const over = value.length > max;
  return (
    <span className={`text-[10px] tabular-nums ${over ? "text-rose-600 font-semibold" : "text-slate-400"}`}>
      {value.length}/{max}
      {over ? ` · ${value.length - max} too many` : ""}
    </span>
  );
}

export default function MobileLeavePortalPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const [cancelTarget, setCancelTarget] = useState<{ item: LeaveRequestItem; self: boolean } | null>(null);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"HISTORY" | "APPLY" | "DEPT_REQUESTS">("HISTORY");

  // Form state
  const [leaveType, setLeaveType] = useState<LeaveCategory>("CASUAL");
  const [dateMode, setDateMode] = useState<DateMode>("SINGLE");
  const [singleDate, setSingleDate] = useState(todayStr());
  const [startDate, setStartDate] = useState(todayStr());
  const [endDate, setEndDate] = useState(todayStr());
  const [pickDate, setPickDate] = useState(todayStr());
  const [multiDates, setMultiDates] = useState<string[]>([]);
  const [shortLeaveHours, setShortLeaveHours] = useState("2");
  const [reason, setReason] = useState("");
  const [handoverToId, setHandoverToId] = useState("");
  const [handoverNote, setHandoverNote] = useState("");
  const [contactDuringLeave, setContactDuringLeave] = useState("");

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const { data: serverLeaves = [], isLoading } = useQuery<LeaveRequestItem[]>({
    queryKey: ["portal", "leave"],
    queryFn: async () => {
      const { data } = await apiClient.get<LeaveRequestItem[]>("/leave?portal=true");
      return data;
    },
  });

  const { data: balanceData } = useQuery<{ year: number; balances: BalanceItem[] }>({
    queryKey: ["portal", "leave", "balance"],
    queryFn: async () => {
      const { data } = await apiClient.get("/leave/balance");
      return data;
    },
  });

  const { data: colleagues = [] } = useQuery<Colleague[]>({
    queryKey: ["portal", "leave", "handover-candidates"],
    queryFn: async () => {
      const { data } = await apiClient.get<Colleague[]>("/leave/handover-candidates");
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });

  const isDeptHead = Boolean(
    (user as any)?.isDeptHead ||
    (Array.isArray((user as any)?.headedDepartments) && (user as any).headedDepartments.length > 0)
  );
  const isDeptHeadOrManager = isDeptHead || user?.role === "OWNER" || user?.role === "ADMIN";
  const teamRequests = serverLeaves.filter((l) => l.user && l.user.id !== user?.id);
  const myLeaves = serverLeaves.filter((l) => !l.user || l.user.id === user?.id);

  const balances = balanceData?.balances || [];

  const computedDays = useMemo(() => {
    if (leaveType === "SHORT_LEAVE") return parseFloat(shortLeaveHours) / 8;
    if (dateMode === "SINGLE") return 1;
    if (dateMode === "RANGE") return startDate && endDate && endDate >= startDate ? inclusiveDays(startDate, endDate) : 0;
    return multiDates.length;
  }, [leaveType, shortLeaveHours, dateMode, startDate, endDate, multiDates]);

  const selectedBalance = balances.find((b) => b.name === leaveType);

  const resetForm = () => {
    setReason("");
    setMultiDates([]);
    setHandoverToId("");
    setHandoverNote("");
    setContactDuringLeave("");
  };

  const leaveMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await apiClient.post("/leave", payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal", "leave"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "leaves"] });
      resetForm();
      setMessage({ type: "success", text: "Leave application submitted. Awaiting Department Head & HR approval." });
      setActiveTab("HISTORY");
    },
    onError: (err) => setMessage({ type: "error", text: parseApiError(err) }),
  });

  const deptHeadMutation = useMutation({
    mutationFn: async ({ id, deptHeadStatus }: { id: string; deptHeadStatus: "APPROVED" | "REJECTED" }) => {
      const { data } = await apiClient.patch(`/leave/${id}/dept-head-status`, { deptHeadStatus });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal", "leave"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "leaves"] });
      setProcessingId(null);
      setMessage({ type: "success", text: "Department recommendation submitted." });
    },
    onError: (err) => {
      setMessage({ type: "error", text: parseApiError(err) });
      setProcessingId(null);
    },
  });

  const addMultiDate = () => {
    if (!pickDate) return;
    setMultiDates((prev) => (prev.includes(pickDate) ? prev : [...prev, pickDate].sort()));
  };

  const handleSubmitLeave = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!reason.trim()) {
      setMessage({ type: "error", text: "Please write the reason for your leave." });
      return;
    }
    if (reason.trim().length > LIMITS.reason || handoverNote.trim().length > LIMITS.handoverNote || contactDuringLeave.trim().length > LIMITS.contact) {
      setMessage({ type: "error", text: "Some text is too long. Please shorten the fields marked in red." });
      return;
    }

    const common = {
      reason: reason.trim(),
      handoverToId: handoverToId || undefined,
      handoverNote: handoverNote.trim() || undefined,
      contactDuringLeave: contactDuringLeave.trim() || undefined,
    };

    if (leaveType === "SHORT_LEAVE") {
      leaveMutation.mutate({
        ...common,
        leaveTypeName: "CASUAL",
        dateMode: "SINGLE",
        startDate: singleDate,
        endDate: singleDate,
        totalDays: computedDays,
        reason: `[Short Leave ${shortLeaveHours}h] ${reason.trim()}`,
      });
      return;
    }

    if (dateMode === "SINGLE") {
      leaveMutation.mutate({ ...common, leaveTypeName: leaveType, dateMode, startDate: singleDate, endDate: singleDate, totalDays: 1 });
    } else if (dateMode === "RANGE") {
      if (!startDate || !endDate || endDate < startDate) {
        setMessage({ type: "error", text: "End date must be the same as or after the start date." });
        return;
      }
      leaveMutation.mutate({ ...common, leaveTypeName: leaveType, dateMode, startDate, endDate, totalDays: computedDays });
    } else {
      if (multiDates.length === 0) {
        setMessage({ type: "error", text: "Add at least one date." });
        return;
      }
      leaveMutation.mutate({ ...common, leaveTypeName: leaveType, dateMode, leaveDates: multiDates, totalDays: multiDates.length });
    }
  };

  const downloadPdf = (item: LeaveRequestItem) => {
    const bal = balances.find((b) => b.name === item.leaveType?.name) || null;
    generateLeaveApplicationPdf(
      {
        ...item,
        user: {
          fullName: item.user?.fullName || user?.fullName,
          employeeId: item.user?.employeeId || user?.employeeId,
          phone: item.user?.phone,
          department: item.user?.department || (user as any)?.department,
          designation: item.user?.designation || (user as any)?.designation,
        },
      } as any,
      { organizationName: user?.organization?.name, balance: bal }
    );
  };

  const describeDates = (item: LeaveRequestItem) => {
    if (Array.isArray(item.leaveDates) && item.leaveDates.length > 0) return null;
    return item.startDate === item.endDate
      ? formatDate(item.startDate)
      : `${formatDate(item.startDate)} – ${formatDate(item.endDate)}`;
  };

  const inputCls =
    "w-full mt-1 px-3 py-2 text-sm rounded-md border border-slate-300 bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15";
  const labelCls = "text-xs font-semibold text-slate-700";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-emerald-600" />
          Leave & Gate Pass
        </h1>
        <p className="text-[13px] text-slate-500 mt-0.5">Submit formal leaves or gate-passes. Track Department Head and HR approvals in real time.</p>
      </div>

      {/* Live balance */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">Leave Balance {balanceData?.year ? `· ${balanceData.year}` : ""}</span>
          <span className="text-[10px] text-slate-400">Remaining / Allowed</span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-slate-100">
          {(balances.filter((b) => b.allowed > 0).length ? balances.filter((b) => b.allowed > 0) : balances).slice(0, 3).map((b) => (
            <div key={b.leaveTypeId} className="p-3 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{TYPE_LABEL[b.name] || b.name}</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">
                {b.remaining}
                <span className="text-[11px] font-normal text-slate-400"> / {b.allowed}</span>
              </p>
              {b.pending > 0 && <p className="text-[10px] text-amber-700">{b.pending} pending</p>}
            </div>
          ))}
          {balances.length === 0 && <p className="col-span-3 p-3 text-center text-xs text-slate-400">Loading balance…</p>}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex bg-slate-100 p-1 rounded-md border border-slate-200 text-xs font-semibold">
        {[
          { id: "HISTORY", label: `My Applications (${myLeaves.length})` },
          { id: "APPLY", label: "Apply New" },
          ...(isDeptHeadOrManager ? [{ id: "DEPT_REQUESTS", label: `Team (${teamRequests.length})` }] : []),
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setActiveTab(t.id as any);
              setMessage(null);
            }}
            className={`flex-1 py-2 rounded transition ${activeTab === t.id ? "bg-white text-emerald-800 shadow-xs" : "text-slate-600"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {message && (
        <div
          className={`p-3 rounded-md text-xs flex items-start gap-2 border ${
            message.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* HISTORY */}
      {activeTab === "HISTORY" && (
        <div className="space-y-2.5">
          {isLoading ? (
            <p className="text-center py-8 text-xs text-slate-400">Loading leave applications…</p>
          ) : myLeaves.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-lg py-10 text-center">
              <p className="text-xs text-slate-500">No leave applications yet.</p>
              <button onClick={() => setActiveTab("APPLY")} className="mt-3 text-xs font-semibold text-emerald-700">
                Apply for leave →
              </button>
            </div>
          ) : (
            myLeaves.map((item) => (
              <div key={item.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {TYPE_LABEL[item.leaveType?.name || ""] || item.leaveType?.name || "Leave"}
                      <span className="ml-1.5 text-xs font-normal text-slate-500">
                        · {item.totalDays} day{Number(item.totalDays) === 1 ? "" : "s"}
                      </span>
                    </p>
                    {describeDates(item) && <p className="text-xs text-slate-600 mt-0.5">{describeDates(item)}</p>}
                  </div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border uppercase ${statusBadge(item.status)}`}>
                    {item.status}
                  </span>
                </div>

                {Array.isArray(item.leaveDates) && item.leaveDates.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {item.leaveDates.map((d) => (
                      <span key={d} className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-[10px] font-medium text-slate-700">
                        {formatDate(d)}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-xs text-slate-600">{item.reason}</p>

                {Array.isArray(item.cancelledDates) && item.cancelledDates.length > 0 && (
                  <p className="text-[11px] text-slate-500">
                    Not granted / cancelled: <span className="font-semibold text-slate-700">{item.cancelledDates.map((d) => formatDate(d)).join(", ")}</span>
                  </p>
                )}

                {item.handoverTo && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <UserRound className="w-3 h-3" /> Handover to <span className="font-semibold text-slate-700">{item.handoverTo.fullName}</span>
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] flex items-center gap-1">
                    {item.deptHeadStatus === "APPROVED" ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700 font-medium">Dept Head approved</span>
                      </>
                    ) : item.deptHeadStatus === "REJECTED" ? (
                      <>
                        <XCircle className="w-3.5 h-3.5 text-rose-600" />
                        <span className="text-rose-700 font-medium">Dept Head declined</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5 text-amber-600" />
                        <span className="text-amber-700 font-medium">Waiting for Dept Head</span>
                      </>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.status === "PENDING" && (
                      <button
                        onClick={() => setCancelTarget({ item, self: true })}
                        className="text-[11px] font-semibold text-rose-700 flex items-center gap-1 px-2 py-1 rounded border border-rose-200 hover:bg-rose-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Withdraw
                      </button>
                    )}
                    <button
                      onClick={() => downloadPdf(item)}
                      className="text-[11px] font-semibold text-slate-600 hover:text-emerald-700 flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:border-emerald-300"
                    >
                      <Download className="w-3.5 h-3.5" /> Form PDF
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* APPLY */}
      {activeTab === "APPLY" && (
        <form onSubmit={handleSubmitLeave} className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {/* 1. Type */}
          <div className="p-4">
            <label className={labelCls}>Leave Type *</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => setLeaveType(opt.value)}
                  className={`px-3 py-2 rounded-md border text-left text-xs font-medium transition ${
                    opt.value === "SHORT_LEAVE" ? "col-span-2 sm:col-span-3" : ""
                  } ${
                    leaveType === opt.value
                      ? "bg-emerald-50 text-emerald-800 border-emerald-500"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {selectedBalance && (
              <p className="text-[11px] text-slate-500 mt-2">
                Remaining: <span className="font-semibold text-slate-800">{selectedBalance.remaining}</span> of {selectedBalance.allowed} days
                {selectedBalance.pending > 0 ? ` · ${selectedBalance.pending} pending` : ""}
              </p>
            )}
          </div>

          {/* 2. Dates */}
          <div className="p-4 space-y-3">
            {leaveType === "SHORT_LEAVE" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Date *</label>
                  <input type="date" value={singleDate} onChange={(e) => setSingleDate(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Duration *</label>
                  <select value={shortLeaveHours} onChange={(e) => setShortLeaveHours(e.target.value)} className={inputCls}>
                    <option value="1">1 Hour</option>
                    <option value="2">2 Hours</option>
                    <option value="3">3 Hours (Max)</option>
                  </select>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className={labelCls}>Leave Dates *</label>
                  <div className="grid grid-cols-3 mt-2 border border-slate-300 rounded-md overflow-hidden text-xs font-medium">
                    {[
                      { id: "SINGLE", label: "Single Day" },
                      { id: "RANGE", label: "Date Range" },
                      { id: "MULTIPLE", label: "Multiple Dates" },
                    ].map((m, i) => (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => setDateMode(m.id as DateMode)}
                        className={`py-2 ${i > 0 ? "border-l border-slate-300" : ""} ${
                          dateMode === m.id ? "bg-navy-800 text-white" : "bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {dateMode === "SINGLE" && (
                  <input type="date" value={singleDate} onChange={(e) => setSingleDate(e.target.value)} className={inputCls} />
                )}

                {dateMode === "RANGE" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-slate-500">From</label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          if (endDate < e.target.value) setEndDate(e.target.value);
                        }}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">To</label>
                      <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
                    </div>
                  </div>
                )}

                {dateMode === "MULTIPLE" && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-slate-500">
                      Pick separate dates (e.g. exam routine). Only these dates will be counted as leave.
                    </p>
                    <div className="flex gap-2">
                      <input type="date" value={pickDate} onChange={(e) => setPickDate(e.target.value)} className={inputCls + " mt-0"} />
                      <button
                        type="button"
                        onClick={addMultiDate}
                        className="shrink-0 px-3 rounded-md bg-navy-800 hover:bg-navy-900 text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                    {multiDates.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {multiDates.map((d) => (
                          <span
                            key={d}
                            className="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded border border-emerald-200 bg-emerald-50 text-[11px] font-medium text-emerald-900"
                          >
                            {formatDate(d)}
                            <button
                              type="button"
                              onClick={() => setMultiDates((p) => p.filter((x) => x !== d))}
                              className="p-0.5 rounded hover:bg-emerald-100"
                              aria-label={`Remove ${d}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">No dates added yet.</p>
                    )}
                  </div>
                )}
              </>
            )}

            {computedDays > 0 && (
              <div className="flex items-center justify-between px-3 py-2 rounded-md bg-slate-50 border border-slate-200 text-xs">
                <span className="text-slate-600">Total</span>
                <span className="font-semibold text-slate-900">
                  {leaveType === "SHORT_LEAVE" ? `${shortLeaveHours} hour(s)` : `${computedDays} day${computedDays === 1 ? "" : "s"}`}
                </span>
              </div>
            )}
          </div>

          {/* 3. Reason */}
          <div className="p-4">
            <div className="flex items-center justify-between">
              <label className={labelCls}>Reason for Leave *</label>
              <CharCount value={reason} max={LIMITS.reason} />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Briefly explain the purpose of your leave…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={`${inputCls} ${reason.length > LIMITS.reason ? "!border-rose-500 !ring-rose-500 bg-rose-50/40" : ""}`}
            />
          </div>

          {/* 4. Handover (optional) */}
          <div className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <label className={labelCls}>Work Handover</label>
              <span className="text-[10px] text-slate-400">Optional</span>
            </div>
            <select value={handoverToId} onChange={(e) => setHandoverToId(e.target.value)} className={inputCls}>
              <option value="">— No handover —</option>
              {(() => {
                const label = (c: Colleague) =>
                  `${c.fullName} (${c.employeeId})${c.designation?.name ? ` · ${c.designation.name}` : ""}`;
                const own = colleagues.filter((c) => c.group !== "DEPT_HEAD");
                const heads = colleagues.filter((c) => c.group === "DEPT_HEAD");
                // Heads of other departments are only returned for department heads
                if (heads.length === 0) {
                  return own.map((c) => (
                    <option key={c.id} value={c.id}>
                      {label(c)}
                    </option>
                  ));
                }
                return (
                  <>
                    {own.length > 0 && (
                      <optgroup label="My Department">
                        {own.map((c) => (
                          <option key={c.id} value={c.id}>
                            {label(c)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Department Heads">
                      {heads.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName} ({c.employeeId}) · Head of {c.headOf || c.department?.name || "Department"}
                        </option>
                      ))}
                    </optgroup>
                  </>
                );
              })()}
            </select>
            {colleagues.length === 0 && (
              <p className="text-[11px] text-slate-400">No other colleagues found.</p>
            )}
            {handoverToId && (
              <>
                <textarea
                  rows={2}
                  placeholder="What should they take care of? (optional)"
                  value={handoverNote}
                  onChange={(e) => setHandoverNote(e.target.value)}
                  className={`${inputCls} ${handoverNote.length > LIMITS.handoverNote ? "!border-rose-500 !ring-rose-500 bg-rose-50/40" : ""}`}
                />
                <div className="flex justify-end">
                  <CharCount value={handoverNote} max={LIMITS.handoverNote} />
                </div>
              </>
            )}
          </div>

          {/* 5. Contact */}
          <div className="p-4">
            <div className="flex items-center justify-between">
              <label className={labelCls}>Contact During Leave</label>
              <span className="text-[10px] text-slate-400">Optional</span>
            </div>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 mt-0.5" />
              <input
                type="text"
                placeholder="Phone number or other contact"
                value={contactDuringLeave}
                onChange={(e) => setContactDuringLeave(e.target.value)}
                className={`${inputCls} pl-8 ${contactDuringLeave.length > LIMITS.contact ? "!border-rose-500 !ring-rose-500 bg-rose-50/40" : ""}`}
              />
            </div>
            {contactDuringLeave.length > LIMITS.contact * 0.8 && (
              <div className="flex justify-end mt-1">
                <CharCount value={contactDuringLeave} max={LIMITS.contact} />
              </div>
            )}
          </div>

          <div className="p-4">
            <button
              type="submit"
              disabled={
                leaveMutation.isPending ||
                reason.length > LIMITS.reason ||
                handoverNote.length > LIMITS.handoverNote ||
                contactDuringLeave.length > LIMITS.contact
              }
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-md transition disabled:opacity-50"
            >
              {leaveMutation.isPending ? "Submitting…" : "Submit Leave Application"}
            </button>
          </div>
        </form>
      )}

      {/* TEAM REQUESTS (Dept Head) */}
      {activeTab === "DEPT_REQUESTS" && (
        <div className="space-y-2.5">
          {teamRequests.length === 0 ? (
            <p className="text-center py-8 text-xs text-slate-400">No member leave requests in your department.</p>
          ) : (
            teamRequests.map((item) => (
              <div key={item.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.user?.fullName}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {item.user?.employeeId} · {item.user?.department?.name || "Unit"}
                    </p>
                  </div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border uppercase ${statusBadge(item.deptHeadStatus)}`}>
                    {item.deptHeadStatus === "APPROVED" ? "Recommended" : item.deptHeadStatus === "REJECTED" ? "Declined" : "Awaiting you"}
                  </span>
                </div>

                <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">{TYPE_LABEL[item.leaveType?.name || ""] || item.leaveType?.name || "Leave"}</span>
                    <span className="font-semibold text-emerald-700">{item.totalDays} day(s)</span>
                  </div>
                  {describeDates(item) ? (
                    <p className="text-[11px] text-slate-500">{describeDates(item)}</p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {(item.leaveDates || []).map((d) => (
                        <span key={d} className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px]">
                          {formatDate(d)}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-700 pt-1 border-t border-slate-200/70">{item.reason}</p>
                  {item.handoverTo && <p className="text-[11px] text-slate-500">Handover: {item.handoverTo.fullName}</p>}
                </div>

                {item.status === "APPROVED" && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-emerald-700">Final: Approved</span>
                    <button
                      onClick={() => setCancelTarget({ item, self: false })}
                      className="text-[11px] font-semibold text-rose-700 flex items-center gap-1 px-2 py-1 rounded border border-rose-200 hover:bg-rose-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel Leave
                    </button>
                  </div>
                )}
                {item.status === "CANCELLED" && <p className="text-[11px] font-semibold text-slate-500">Final: Cancelled</p>}

                {item.deptHeadStatus === "PENDING" && item.status === "PENDING" && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        if (!(await confirm({ title: "Recommend this leave?", message: `${item.user?.fullName || "Employee"} · ${item.totalDays} day(s)`, tone: "success", confirmText: "Yes, recommend" }))) return;
                        setProcessingId(item.id);
                        deptHeadMutation.mutate({ id: item.id, deptHeadStatus: "APPROVED" });
                      }}
                      disabled={processingId === item.id}
                      className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Recommend
                    </button>
                    <button
                      onClick={async () => {
                        if (!(await confirm({ title: "Decline this leave?", message: `${item.user?.fullName || "Employee"} · ${item.totalDays} day(s)`, tone: "danger", confirmText: "Yes, decline" }))) return;
                        setProcessingId(item.id);
                        deptHeadMutation.mutate({ id: item.id, deptHeadStatus: "REJECTED" });
                      }}
                      disabled={processingId === item.id}
                      className="flex-1 py-2 bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold rounded-md flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {cancelTarget && (
        <CancelLeaveModal
          leave={cancelTarget.item}
          selfWithdraw={cancelTarget.self}
          onClose={() => setCancelTarget(null)}
          onDone={(msg) => {
            setCancelTarget(null);
            setCancelMsg(msg);
            queryClient.invalidateQueries({ queryKey: ["portal", "leave"] });
            queryClient.invalidateQueries({ queryKey: ["admin", "leaves"] });
            setTimeout(() => setCancelMsg(null), 4000);
          }}
        />
      )}

      {cancelMsg && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-[70] px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold shadow-2xl">
          {cancelMsg}
        </div>
      )}
    </div>
  );
}
