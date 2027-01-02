'use client';

import { toast } from "@/lib/toast";
import React, { useState } from "react";
import { usePagination, Pagination } from "@/components/ui/kit";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, parseApiError } from "@/services/api";
import { useAuth } from "@/components/auth/AuthProvider";
import { useOrganization } from "@/hooks";
import {
  CalendarDays,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  AlertCircle,
  FileText,
  ShieldCheck,
  Building2,
  Download,
  Eye,
  X,
} from "lucide-react";
import Image from "next/image";
import { formatDate } from "@/lib/utils";
import { generateLeaveApplicationPdf } from "@/lib/leaveFormPdf";
import { CancelLeaveModal } from "@/components/leave/CancelLeaveModal";
import { GrantDaysModal } from "@/components/leave/GrantDaysModal";
import { useConfirm } from "@/components/providers/ConfirmProvider";

interface LeaveRequestItem {
  id: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  deptHeadStatus?: "PENDING" | "APPROVED" | "REJECTED" | null;
  deptHeadActionedAt?: string | null;
  deptHeadNote?: string | null;
  rejectionNote?: string | null;
  createdAt: string;
  leaveDates?: string[] | null;
  handoverNote?: string | null;
  contactDuringLeave?: string | null;
  cancelledDates?: string[] | null;
  cancelNote?: string | null;
  cancelledAt?: string | null;
  handoverTo?: { id: string; fullName: string; employeeId: string; designation?: { name: string } | null } | null;
  leaveType: {
    id: string;
    name: string;
    isPaid: boolean;
  };
  user: {
    id: string;
    fullName: string;
    employeeId: string;
    avatarUrl?: string | null;
    email?: string;
    phone?: string | null;
    department?: { id: string; name: string } | null;
    designation?: { id: string; name: string } | null;
    branch?: { id: string; name: string } | null;
  };
}

export default function AdminLeaveManagementPage() {
  const { user: currentUser } = useAuth();
  const { data: organization } = useOrganization();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [viewModalItem, setViewModalItem] = useState<LeaveRequestItem | null>(null);
  const [cancelItem, setCancelItem] = useState<LeaveRequestItem | null>(null);
  // Feedback is shown as a toast
  const setCancelMessage = (m: string | null) => {
    if (m) toast.success(m);
  };
  const [grantItem, setGrantItem] = useState<LeaveRequestItem | null>(null);

  const { data: leaves = [], isLoading, refetch } = useQuery<LeaveRequestItem[]>({
    queryKey: ["admin", "leaves"],
    queryFn: async () => {
      const { data } = await apiClient.get<LeaveRequestItem[]>("/leave");
      return data;
    },
  });

  // Final Admin/HR approval
  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "APPROVED" | "REJECTED" }) => {
      const { data } = await apiClient.patch(`/leave/${id}/status`, { status });
      return data;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "leaves"] });
      queryClient.invalidateQueries({ queryKey: ["portal", "leave"] });
      setProcessingId(null);
      toast.success(vars.status === "APPROVED" ? "Leave approved." : "Leave rejected.");
    },
    onError: (err) => {
      toast.error(parseApiError(err));
      setProcessingId(null);
    },
  });

  // Department Head recommendation / approval
  const deptHeadStatusMutation = useMutation({
    mutationFn: async ({ id, deptHeadStatus }: { id: string; deptHeadStatus: "APPROVED" | "REJECTED" }) => {
      const { data } = await apiClient.patch(`/leave/${id}/dept-head-status`, { deptHeadStatus });
      return data;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "leaves"] });
      queryClient.invalidateQueries({ queryKey: ["portal", "leave"] });
      setProcessingId(null);
      toast.success(vars.deptHeadStatus === "APPROVED" ? "Leave recommended." : "Leave declined.");
    },
    onError: (err) => {
      toast.error(parseApiError(err));
      setProcessingId(null);
    },
  });

  const leaveLabel = (id: string) => {
    const item = leaves.find((l) => l.id === id);
    if (!item) return "this leave request";
    const range = item.startDate === item.endDate ? formatDate(item.startDate) : `${formatDate(item.startDate)} – ${formatDate(item.endDate)}`;
    return `${item.user?.fullName || "Employee"} · ${item.leaveType?.name || "Leave"} · ${range} (${item.totalDays} day${item.totalDays > 1 ? "s" : ""})`;
  };

  const handleUpdateStatus = async (id: string, status: "APPROVED" | "REJECTED") => {
    const ok = await confirm({
      title: status === "APPROVED" ? "Approve this leave?" : "Reject this leave?",
      message: leaveLabel(id),
      tone: status === "APPROVED" ? "success" : "danger",
      confirmText: status === "APPROVED" ? "Yes, approve" : "Yes, reject",
    });
    if (!ok) return;
    setProcessingId(id);
    statusMutation.mutate({ id, status });
  };

  const handleUpdateDeptHeadStatus = async (id: string, deptHeadStatus: "APPROVED" | "REJECTED") => {
    const ok = await confirm({
      title: deptHeadStatus === "APPROVED" ? "Recommend this leave?" : "Decline this leave?",
      message: leaveLabel(id),
      tone: deptHeadStatus === "APPROVED" ? "success" : "danger",
      confirmText: deptHeadStatus === "APPROVED" ? "Yes, recommend" : "Yes, decline",
    });
    if (!ok) return;
    setProcessingId(id);
    deptHeadStatusMutation.mutate({ id, deptHeadStatus });
  };

  // Generate the official printable Leave Application Form (company format) with live balance
  const handleDownloadLeavePDF = async (item: LeaveRequestItem) => {
    let balance: { allowed: number; used: number; remaining: number } | null = null;
    try {
      const { data } = await apiClient.get<{ balances: any[] }>(`/leave/balance?userId=${item.user?.id}`);
      balance = data?.balances?.find((b) => b.name === item.leaveType?.name) || null;
    } catch {
      balance = null;
    }
    try {
      generateLeaveApplicationPdf(item as any, {
        organizationName: organization?.name,
        organizationAddress: (organization as any)?.address,
        balance,
      });
    } catch (err) {
      console.error("Failed to generate leave application PDF:", err);
      toast.error("Failed to generate leave application PDF.");
    }
  };

  const describeDates = (item: LeaveRequestItem) =>
    Array.isArray(item.leaveDates) && item.leaveDates.length > 0
      ? `${item.leaveDates.length} selected dates (${formatDate(item.startDate)} – ${formatDate(item.endDate)})`
      : item.startDate === item.endDate
      ? formatDate(item.startDate)
      : `${formatDate(item.startDate)} – ${formatDate(item.endDate)}`;

  const filtered = leaves.filter((item) => {
    const matchesStatus = filterStatus === "ALL" || item.status === filterStatus;
    const matchesSearch =
      (item.user?.fullName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.user?.employeeId || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.reason || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.leaveType?.name || "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });
  const pg = usePagination(filtered, 12, `${filterStatus}|${searchQuery}`);

  const pendingCount = leaves.filter((l) => l.status === "PENDING").length;
  const approvedCount = leaves.filter((l) => l.status === "APPROVED").length;
  const rejectedCount = leaves.filter((l) => l.status === "REJECTED").length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-emerald-600" />
            Leave Management
          </h1>
          <p className="text-xs text-slate-500">
            Review, recommend, approve, and export formal leave applications.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-xs"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Pending Review</p>
            <p className="text-2xl font-bold text-amber-600 mt-0.5">{pendingCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Approved Leaves</p>
            <p className="text-2xl font-bold text-emerald-600 mt-0.5">{approvedCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Rejected</p>
            <p className="text-2xl font-bold text-rose-600 mt-0.5">{rejectedCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
            <XCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {(["ALL", "PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilterStatus(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                filterStatus === tab
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab === "ALL" ? "All Requests" : tab.charAt(0) + tab.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            placeholder="Search employee, reason..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Leave Requests Table Container */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Mobile View: Card List */}
        <div className="block sm:hidden divide-y divide-slate-100">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading leave requests...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No matching leave requests found.</div>
          ) : (
            pg.pageItems.map((item) => (
              <div key={item.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-slate-700">
                      {item.user?.avatarUrl ? (
                        <Image src={item.user.avatarUrl} alt="" width={32} height={32} unoptimized className="w-full h-full object-cover" />
                      ) : (
                        item.user?.fullName?.charAt(0) || "U"
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-xs text-slate-900">{item.user?.fullName}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{item.user?.employeeId} • {item.user?.department?.name || "General"}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setViewModalItem(item)}
                      className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition border border-slate-200"
                      title="View Details"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-600" />
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        item.status === "APPROVED"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : item.status === "REJECTED"
                          ? "bg-rose-50 text-rose-800 border-rose-200"
                          : item.status === "CANCELLED"
                          ? "bg-slate-100 text-slate-600 border-slate-300"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                </div>

                <div
                  onClick={() => setViewModalItem(item)}
                  className="bg-slate-50 p-2.5 rounded-lg text-xs space-y-1 cursor-pointer hover:bg-slate-100/80 transition"
                  title="Click to view full details"
                >
                  <div className="flex justify-between items-center text-slate-600">
                    <span className="font-semibold text-slate-800">{item.leaveType?.name || "LEAVE"}</span>
                    <span className="font-semibold text-emerald-700">{item.totalDays} Day{item.totalDays > 1 ? "s" : ""}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">{describeDates(item)}</p>
                  <p className="text-slate-700 text-[11px] pt-1 border-t border-slate-200/50 line-clamp-2">
                    <span className="font-medium text-slate-500">Reason: </span>
                    {item.reason}
                  </p>
                </div>

                {/* Mobile Actions: Approve, Reject, View & Download PDF */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setViewModalItem(item)}
                    className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5"
                    title="View Full Details"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-600" />
                    <span>View</span>
                  </button>
                  {(item.status === "PENDING" || item.status === "APPROVED") && (
                    <button
                      type="button"
                      onClick={() => setGrantItem(item)}
                      className="py-1.5 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
                      <span>Days</span>
                    </button>
                  )}
                  {item.status === "PENDING" && (
                    <>
                      <button
                        onClick={() => handleUpdateStatus(item.id, "APPROVED")}
                        disabled={processingId === item.id}
                        className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(item.id, "REJECTED")}
                        disabled={processingId === item.id}
                        className="flex-1 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {item.status === "APPROVED" && (
                    <button
                      type="button"
                      onClick={() => setCancelItem(item)}
                      className="flex-1 py-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel Leave
                    </button>
                  )}
                  <button
                    onClick={() => handleDownloadLeavePDF(item)}
                    className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5"
                    title="Download Official Leave Application Form PDF"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop View: Full Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-800">
            <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Dates</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">Loading leave requests...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">No matching leave requests found.</td>
                </tr>
              ) : (
                pg.pageItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-slate-700">
                          {item.user?.avatarUrl ? (
                            <Image src={item.user.avatarUrl} alt="" width={32} height={32} unoptimized className="w-full h-full object-cover" />
                          ) : (
                            item.user?.fullName?.charAt(0) || "U"
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{item.user?.fullName}</p>
                          <p className="text-[10px] text-slate-400 font-mono">{item.user?.employeeId} • {item.user?.department?.name || "General"}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                      {item.leaveType?.name || "LEAVE"}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-700">{describeDates(item)}</span>
                      {item.handoverTo && (
                        <p className="text-[10px] text-slate-400 mt-0.5">Handover: {item.handoverTo.fullName}</p>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap font-bold text-slate-900">
                      {item.totalDays} Day{item.totalDays > 1 ? "s" : ""}
                    </td>

                    <td 
                      onClick={() => setViewModalItem(item)}
                      className="py-3 px-4 text-slate-600 max-w-[200px] truncate cursor-pointer hover:text-emerald-700 hover:underline transition" 
                      title="Click to view full reason"
                    >
                      {item.reason}
                    </td>

                    {/* Final Status */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          item.status === "APPROVED"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : item.status === "REJECTED"
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : item.status === "CANCELLED"
                            ? "bg-slate-100 text-slate-600 border-slate-300"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>

                    {/* Actions: View Details, Approve / Reject, and Download PDF */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* View Full Application Modal Trigger */}
                        <button
                          type="button"
                          onClick={() => setViewModalItem(item)}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 rounded-lg text-xs font-semibold transition border border-slate-200 cursor-pointer"
                          title="View Full Leave Details & Reason"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-600" />
                        </button>

                        {(item.status === "PENDING" || item.status === "APPROVED") && (
                          <button
                            type="button"
                            onClick={() => setGrantItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold rounded-lg transition"
                            title={item.status === "PENDING" ? "Approve only selected days" : "Change which days are granted"}
                          >
                            <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
                            Days
                          </button>
                        )}

                        {item.status === "PENDING" && (
                          <>
                            <button
                              onClick={() => handleUpdateStatus(item.id, "APPROVED")}
                              disabled={processingId === item.id}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition shadow-xs disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleUpdateStatus(item.id, "REJECTED")}
                              disabled={processingId === item.id}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg transition shadow-xs disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {item.status === "APPROVED" && (
                          <button
                            type="button"
                            onClick={() => setCancelItem(item)}
                            className="px-2.5 py-1 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold rounded-lg transition"
                            title="Cancel this approved leave (whole or specific days)"
                          >
                            Cancel
                          </button>
                        )}

                        {/* Download Official Leave Application PDF */}
                        <button
                          type="button"
                          onClick={() => handleDownloadLeavePDF(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 rounded-lg text-[11px] font-semibold transition shadow-2xs border border-slate-200 cursor-pointer"
                          title="Download Official Leave Application Form (PDF)"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-600" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onPageChange={pg.setPage} />
      </div>

      {/* Leave Application Details Modal */}
      {viewModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div 
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Leave Application Details</h3>
                  <p className="text-[11px] text-slate-500">
                    Submitted on {formatDate(viewModalItem.createdAt)}
                    {viewModalItem.createdAt &&
                      `, ${new Date(viewModalItem.createdAt).toLocaleTimeString("en-US", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hour12: true })}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewModalItem(null)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 flex items-center justify-center transition"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Employee Header Card */}
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-200 border border-slate-300 overflow-hidden flex items-center justify-center text-xs font-bold text-slate-700 shrink-0">
                    {viewModalItem.user?.avatarUrl ? (
                      <Image
                        src={viewModalItem.user.avatarUrl}
                        alt=""
                        width={40}
                        height={40}
                        unoptimized
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      viewModalItem.user?.fullName?.charAt(0) || "U"
                    )}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{viewModalItem.user?.fullName}</h4>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {viewModalItem.user?.employeeId} • {viewModalItem.user?.department?.name || "General"}
                    </p>
                    {viewModalItem.user?.designation?.name && (
                      <p className="text-[10px] text-slate-400">{viewModalItem.user.designation.name}</p>
                    )}
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border shrink-0 ${
                    viewModalItem.status === "APPROVED"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : viewModalItem.status === "REJECTED"
                      ? "bg-rose-50 text-rose-800 border-rose-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {viewModalItem.status}
                </span>
              </div>

              {/* Leave Info Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/60">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Leave Type</span>
                  <p className="font-bold text-slate-900 mt-0.5">{viewModalItem.leaveType?.name || "LEAVE"}</p>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/60">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Total Duration</span>
                  <p className="font-bold text-emerald-700 mt-0.5">
                    {viewModalItem.totalDays} Day{viewModalItem.totalDays > 1 ? "s" : ""}
                  </p>
                </div>
                <div className="col-span-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200/60">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Leave Dates</span>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {formatDate(viewModalItem.startDate)} &mdash; {formatDate(viewModalItem.endDate)}
                  </p>
                  {Array.isArray(viewModalItem.leaveDates) && viewModalItem.leaveDates.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {viewModalItem.leaveDates.map((d) => (
                        <span key={d} className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-medium text-slate-700">
                          {formatDate(d)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {(viewModalItem.handoverTo || viewModalItem.handoverNote) && (
                  <div className="col-span-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200/60">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Work Handover</span>
                    {viewModalItem.handoverTo && (
                      <p className="font-semibold text-slate-800 mt-0.5">
                        {viewModalItem.handoverTo.fullName}{" "}
                        <span className="font-mono text-[10px] text-slate-500">({viewModalItem.handoverTo.employeeId})</span>
                      </p>
                    )}
                    {viewModalItem.handoverNote && <p className="text-[11px] text-slate-600 mt-0.5">{viewModalItem.handoverNote}</p>}
                  </div>
                )}
                {viewModalItem.contactDuringLeave && (
                  <div className="col-span-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200/60">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Contact During Leave</span>
                    <p className="font-semibold text-slate-800 mt-0.5">{viewModalItem.contactDuringLeave}</p>
                  </div>
                )}
              </div>

              {/* Full Reason Statement */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                  Reason for Leave / Statement
                </span>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 leading-relaxed whitespace-pre-wrap max-h-56 overflow-y-auto font-sans text-xs sm:text-[13px]">
                  {viewModalItem.reason || "No detailed statement provided."}
                </div>
              </div>

              {/* Cancellation record */}
              {(viewModalItem.cancelNote || (viewModalItem.cancelledDates && viewModalItem.cancelledDates.length > 0)) && (
                <div className="p-2.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-700 space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Granted Days &amp; Cancellation Record</span>
                  {viewModalItem.cancelledDates && viewModalItem.cancelledDates.length > 0 && (
                    <p className="text-[11px]">
                      Not granted / cancelled:{" "}
                      <span className="font-semibold">{viewModalItem.cancelledDates.map((d) => formatDate(d)).join(", ")}</span>
                    </p>
                  )}
                  {viewModalItem.cancelNote && <p className="text-[11px] whitespace-pre-wrap text-slate-600">{viewModalItem.cancelNote}</p>}
                </div>
              )}

              {/* Department Head Recommendation (if present) */}
              {viewModalItem.deptHeadStatus && (
                <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-slate-600">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-700">Dept Head Recommendation:</span>
                    <span className={`font-bold uppercase ${viewModalItem.deptHeadStatus === "APPROVED" ? "text-emerald-700" : "text-rose-700"}`}>
                      {viewModalItem.deptHeadStatus}
                    </span>
                  </div>
                  {viewModalItem.deptHeadNote && (
                    <p className="text-[11px] text-slate-500 mt-1 italic">&ldquo;{viewModalItem.deptHeadNote}&rdquo;</p>
                  )}
                </div>
              )}
            </div>

            {/* Modal Actions Footer */}
            <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleDownloadLeavePDF(viewModalItem)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-lg text-xs border border-slate-300 transition shadow-2xs"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Download Form (PDF)</span>
              </button>

              <div className="flex items-center gap-2">
                {viewModalItem.status === "PENDING" && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        handleUpdateStatus(viewModalItem.id, "REJECTED");
                        setViewModalItem(null);
                      }}
                      disabled={processingId === viewModalItem.id}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs transition shadow-xs disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleUpdateStatus(viewModalItem.id, "APPROVED");
                        setViewModalItem(null);
                      }}
                      disabled={processingId === viewModalItem.id}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition shadow-xs disabled:opacity-50"
                    >
                      Approve
                    </button>
                  </>
                )}
                {(viewModalItem.status === "PENDING" || viewModalItem.status === "APPROVED") && (
                  <button
                    type="button"
                    onClick={() => {
                      setGrantItem(viewModalItem);
                      setViewModalItem(null);
                    }}
                    className="px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-xs transition"
                  >
                    {viewModalItem.status === "PENDING" ? "Approve Selected Days" : "Change Granted Days"}
                  </button>
                )}
                {viewModalItem.status === "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelItem(viewModalItem);
                      setViewModalItem(null);
                    }}
                    className="px-3 py-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg text-xs transition"
                  >
                    Cancel Leave
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewModalItem(null)}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg text-xs transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {cancelItem && (
        <CancelLeaveModal
          leave={cancelItem}
          onClose={() => setCancelItem(null)}
          onDone={(msg) => {
            setCancelItem(null);
            setCancelMessage(msg);
            queryClient.invalidateQueries({ queryKey: ["admin", "leaves"] });
            refetch();
            setTimeout(() => setCancelMessage(null), 4000);
          }}
        />
      )}

      {grantItem && (
        <GrantDaysModal
          item={grantItem}
          onClose={() => setGrantItem(null)}
          onDone={(msg) => {
            setCancelMessage(msg);
            refetch();
            setTimeout(() => setCancelMessage(null), 4000);
          }}
        />
      )}

    </div>
  );
}
