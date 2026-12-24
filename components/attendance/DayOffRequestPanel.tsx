"use client";

import { toast } from "@/lib/toast";
import React, { useMemo, useState } from "react";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { CalendarOff, X } from "lucide-react";
import { useActionDayOffRequest, useCreateDayOffRequest, useDayOffRequests } from "@/hooks/useDepartments";
import { parseApiError } from "@/services/api";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Local (Asia/Dhaka) calendar helpers working on YYYY-MM-DD strings
const todayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
const addDays = (dateStr: string, days: number) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};
const dayNameOf = (dateStr: string) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};
const isInList = (list: string[], day: string) =>
  list.some((x) => String(x).trim().toLowerCase().slice(0, 3) === day.toLowerCase().slice(0, 3));
export const formatDayOffDate = (dateStr: string) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const STATUS_STYLE: Record<string, string> = {
  APPROVED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-rose-100 text-rose-800",
  CANCELLED: "bg-slate-100 text-slate-600",
  PENDING: "bg-amber-100 text-amber-800",
};
const STATUS_LABEL: Record<string, string> = {
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  PENDING: "Pending Dept Head",
};

export function DayOffRequestPanel({ weeklyOffDays }: { weeklyOffDays: string[] }) {
  const confirm = useConfirm();
  const { data: myRequests = [] } = useDayOffRequests("ALL", true);
  const createMutation = useCreateDayOffRequest();
  const actionMutation = useActionDayOffRequest();

  const today = todayStr();
  const maxDate = addDays(today, 90);
  const [open, setOpen] = useState(false);
  const [offDate, setOffDate] = useState(addDays(today, 1));
  const [swap, setSwap] = useState(false);
  const [workDate, setWorkDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const offDateIsWeeklyOff = Boolean(offDate) && weeklyOffDays.length > 0 && isInList(weeklyOffDays, dayNameOf(offDate));

  // Upcoming regular weekly off-days that could be worked instead (next 90 days)
  const swapOptions = useMemo(() => {
    if (weeklyOffDays.length === 0) return [] as string[];
    const out: string[] = [];
    for (let i = 0; i <= 90 && out.length < 14; i++) {
      const ds = addDays(today, i);
      if (isInList(weeklyOffDays, dayNameOf(ds))) out.push(ds);
    }
    return out;
  }, [weeklyOffDays, today]);

  const recent = Array.isArray(myRequests) ? myRequests.slice(0, 3) : [];

  const openModal = () => {
    setOffDate(addDays(today, 1));
    setSwap(false);
    setWorkDate("");
    setReason("");
    setError(null);
    setSuccess(null);
    setOpen(true);
  };

  const submit = async () => {
    setError(null);
    if (!offDate) return setError("Select the day-off date.");
    if (offDateIsWeeklyOff) return setError("This date is already your weekly off-day.");
    if (swap && !workDate) return setError("Select the off-day you will work instead.");
    if (!reason.trim()) return setError("Write a short reason.");
    try {
      await createMutation.mutateAsync({ offDate, workDate: swap ? workDate : undefined, reason: reason.trim() });
      setSuccess("Day-off request sent to your Department Head.");
      setTimeout(() => setOpen(false), 1400);
    } catch (err) {
      setError(parseApiError(err));
    }
  };

  return (
    <>
      <div className="mt-3 pt-3 border-t border-purple-200/70 flex items-center justify-between gap-2">
        <span className="text-[11px] text-purple-950 font-medium">Need a day off on a specific date?</span>
        <button
          onClick={openModal}
          className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shadow-xs active:scale-95 transition flex items-center gap-1 cursor-pointer shrink-0"
        >
          <CalendarOff className="w-3 h-3" />
          <span>Request Day Off</span>
        </button>
      </div>

      {recent.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {recent.map((r) => (
            <div
              key={r.id}
              className="px-2.5 py-1.5 rounded-lg bg-white/80 border border-purple-100 flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0 truncate">
                <span className="font-semibold text-slate-800">Off: {formatDayOffDate(r.offDate)}</span>
                {r.workDate && <span className="text-slate-500"> · Work: {formatDayOffDate(r.workDate)}</span>}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_STYLE[r.status] || STATUS_STYLE.PENDING}`}>
                  {STATUS_LABEL[r.status] || r.status}
                </span>
                {r.status === "PENDING" && (
                  <button
                    title="Cancel request"
                    disabled={actionMutation.isPending}
                    onClick={async () => {
                      if (!(await confirm({ title: "Cancel this day-off request?", tone: "danger", confirmText: "Yes, cancel request" }))) return;
                      try {
                        await actionMutation.mutateAsync({ id: r.id, action: "CANCELLED" });
                      } catch (err) {
                        toast.error(parseApiError(err));
                      }
                    }}
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <CalendarOff className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Day-Off Request</h3>
                  <p className="text-[11px] text-slate-500">Goes to your Department Head for approval</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 font-bold text-base">
                &times;
              </button>
            </div>

            {success && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium">{success}</div>
            )}
            {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">{error}</div>}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Day-off date *</label>
                <input
                  type="date"
                  value={offDate}
                  min={today}
                  max={maxDate}
                  onChange={(e) => setOffDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
                {offDate && (
                  <p className={`text-[10px] mt-0.5 ${offDateIsWeeklyOff ? "text-rose-600" : "text-slate-400"}`}>
                    {dayNameOf(offDate)}
                    {offDateIsWeeklyOff ? " is already your weekly off-day." : ""}
                  </p>
                )}
              </div>

              {swapOptions.length > 0 && (
                <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} className="accent-emerald-600" />
                    Swap: I will work on one of my regular off-days instead
                  </label>
                  {swap && (
                    <select
                      value={workDate}
                      onChange={(e) => setWorkDate(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    >
                      <option value="">Select the off-day you will work</option>
                      {swapOptions
                        .filter((d) => d !== offDate)
                        .map((d) => (
                          <option key={d} value={d}>
                            {formatDayOffDate(d)}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Reason *</label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why do you need this day off?"
                  rows={2}
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800 leading-tight">
                Once your Department Head approves, only this date counts as your day-off
                {swap ? " and the selected off-day counts as a working day" : ""}. Your regular off-days stay the same.
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex-1 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createMutation.isPending || Boolean(success)}
                onClick={submit}
                className="flex-1 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-xs font-bold text-white shadow-xs active:scale-95 transition"
              >
                {createMutation.isPending ? "Submitting..." : "Submit Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
