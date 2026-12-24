"use client";

import { toast } from "@/lib/toast";
import React, { useMemo, useState } from "react";
import { useConfirmWithNote } from "@/components/providers/ConfirmProvider";
import { CalendarOff, CheckCircle2, RefreshCw, Search, XCircle, Ban } from "lucide-react";
import { useActionDayOffRequest, useDayOffRequests } from "@/hooks/useDepartments";
import { parseApiError } from "@/services/api";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDayOffDate } from "@/components/attendance/DayOffRequestPanel";
import type { DayOffRequestItem } from "@/services/department.service";

const todayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());

const STATUS_STYLE: Record<string, string> = {
  APPROVED: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  REJECTED: "bg-rose-100 text-rose-800 border border-rose-200",
  CANCELLED: "bg-slate-100 text-slate-600 border border-slate-200",
  PENDING: "bg-amber-100 text-amber-800 border border-amber-300",
};

export function DayOffRequestsReview({ onMessage }: { onMessage?: (msg: string) => void }) {
  const confirmWithNote = useConfirmWithNote();
  const { data: requests = [], isLoading } = useDayOffRequests();
  const actionMutation = useActionDayOffRequest();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const today = todayStr();

  const list: DayOffRequestItem[] = Array.isArray(requests) ? requests : [];
  const pendingCount = list.filter((r) => r.status === "PENDING").length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list
      .filter((r) => statusFilter === "ALL" || r.status === statusFilter)
      .filter(
        (r) =>
          !q ||
          r.user?.fullName?.toLowerCase().includes(q) ||
          r.user?.employeeId?.toLowerCase().includes(q) ||
          r.user?.department?.name?.toLowerCase().includes(q)
      )
      .sort((a, b) => (a.status === "PENDING" ? a.offDate.localeCompare(b.offDate) : b.createdAt.localeCompare(a.createdAt)));
  }, [list, search, statusFilter]);

  const act = async (r: DayOffRequestItem, action: "APPROVED" | "REJECTED" | "CANCELLED") => {
    const verb = action === "APPROVED" ? "Approve" : action === "REJECTED" ? "Reject" : "Cancel";
    const res0 = await confirmWithNote({
      title: `${verb} day-off?`,
      message: `${r.user?.fullName || "Employee"} · ${formatDayOffDate(r.offDate)}`,
      tone: action === "APPROVED" ? "success" : "danger",
      confirmText: `Yes, ${verb.toLowerCase()}`,
      ...(action === "APPROVED" ? { note: undefined } : { note: { label: "Note (optional)", maxLength: 300 } }),
    });
    if (!res0.ok) return;
    const note: string | undefined = res0.note || undefined;
    try {
      setProcessingId(r.id);
      const res = await actionMutation.mutateAsync({ id: r.id, action, actionNote: note });
      onMessage?.(res?.message || "Updated.");
    } catch (err) {
      toast.error(parseApiError(err));
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee name, ID or department..."
            className="h-9 pl-8 text-xs rounded-lg"
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={setStatusFilter}
          triggerClassName="h-9 text-xs w-[180px]"
          options={[
            { value: "PENDING", label: `Pending (${pendingCount})` },
            { value: "APPROVED", label: "Approved" },
            { value: "REJECTED", label: "Rejected" },
            { value: "CANCELLED", label: "Cancelled" },
            { value: "ALL", label: `All Requests (${list.length})` },
          ]}
        />
      </div>

      {isLoading ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-lg">Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-lg space-y-2">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
            <CalendarOff className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-800 text-xs">No Day-Off Requests</h3>
          <p className="text-[11px] text-slate-400">Roster employees can request a day-off for a specific date from their portal.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs divide-y divide-slate-100">
          {filtered.map((r) => {
            const busy = processingId === r.id;
            const canCancelApproved = r.status === "APPROVED" && r.offDate >= today && (!r.workDate || r.workDate >= today);
            return (
              <div key={r.id} className="p-4 hover:bg-slate-50/70 transition flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-xs font-bold text-slate-900">{r.user?.fullName}</h4>
                    <span className="text-[10px] font-mono text-slate-400">{r.user?.employeeId}</span>
                    <span className="text-[10px] bg-slate-100 text-slate-700 font-semibold px-2 rounded border border-slate-200">
                      {r.user?.department?.name || "General"}
                    </span>
                    <span className={`px-2 rounded-full text-[9px] font-bold uppercase tracking-wider ${STATUS_STYLE[r.status] || STATUS_STYLE.PENDING}`}>
                      {r.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
                    <span>
                      Day-off: <strong className="text-emerald-800">{formatDayOffDate(r.offDate)}</strong>
                    </span>
                    {r.workDate && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span>
                          Will work on: <strong className="text-navy-800">{formatDayOffDate(r.workDate)}</strong>
                        </span>
                      </>
                    )}
                    {Array.isArray(r.user?.rosterOffDays) && r.user.rosterOffDays.length > 0 && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span className="text-slate-500">Weekly off: {r.user.rosterOffDays.map((d) => d.slice(0, 3)).join(", ")}</span>
                      </>
                    )}
                  </div>
                  {r.reason && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-md border border-slate-100 italic">Reason: &quot;{r.reason}&quot;</p>
                  )}
                  {r.actionNote && <p className="text-[11px] text-slate-500">Note: {r.actionNote}</p>}
                </div>

                {r.status === "PENDING" ? (
                  <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(r, "APPROVED")}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs shadow-xs flex items-center gap-1.5"
                    >
                      {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(r, "REJECTED")}
                      className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs shadow-xs flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                ) : canCancelApproved ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act(r, "CANCELLED")}
                    className="px-3 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-50 font-semibold rounded-lg text-xs flex items-center gap-1.5 shrink-0 self-end md:self-center"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Cancel Day-Off</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400 shrink-0 self-end md:self-center">Resolved</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
