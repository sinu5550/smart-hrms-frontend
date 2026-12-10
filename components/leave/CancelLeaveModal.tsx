"use client";

import React, { useMemo, useState } from "react";
import { Ban, X } from "lucide-react";
import { apiClient, parseApiError } from "@/services/api";
import { useConfirm } from "@/components/providers/ConfirmProvider";

export interface CancellableLeave {
  id: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  status: string;
  leaveDates?: string[] | null;
  leaveType?: { name: string } | null;
  user?: { fullName?: string } | null;
}

const toStr = (v: string) => String(v).slice(0, 10);
const fmt = (ds: string) => {
  const [y, m, d] = ds.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

export function leaveDatesOf(leave: CancellableLeave): string[] {
  if (Array.isArray(leave.leaveDates) && leave.leaveDates.length > 0) return leave.leaveDates.map(toStr).sort();
  const out: string[] = [];
  const [sy, sm, sd] = toStr(leave.startDate).split("-").map(Number);
  const end = toStr(leave.endDate);
  for (let d = new Date(Date.UTC(sy, sm - 1, sd)); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
    if (out.length > 400) break;
  }
  return out;
}

export function CancelLeaveModal({
  leave,
  onClose,
  onDone,
  selfWithdraw = false,
}: {
  leave: CancellableLeave;
  onClose: () => void;
  onDone: (message: string) => void;
  /** Employee withdrawing their own pending application */
  selfWithdraw?: boolean;
}) {
  const confirm = useConfirm();
  const dates = useMemo(() => leaveDatesOf(leave), [leave]);
  const [mode, setMode] = useState<"FULL" | "PARTIAL">("FULL");
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isApproved = leave.status === "APPROVED";
  const canPartial = !selfWithdraw && dates.length > 1;

  const toggle = (d: string) => setSelected((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const submit = async () => {
    setError(null);
    if (mode === "PARTIAL") {
      if (selected.length === 0) return setError("Select the day(s) to cancel.");
      if (selected.length === dates.length) return setError("All days selected — choose 'Cancel whole leave' instead.");
    }
    if (isApproved && !reason.trim()) return setError("Write the reason (e.g. employee came to office).");
    const ok = await confirm({
      title: selfWithdraw ? "Withdraw this application?" : mode === "PARTIAL" ? `Cancel ${selected.length} day(s) of this leave?` : "Cancel this whole leave?",
      message: selfWithdraw ? "Your leave application will be withdrawn." : "Cancelled days become normal working days again. The record is kept in history.",
      tone: "danger",
      confirmText: selfWithdraw ? "Yes, withdraw" : "Yes, cancel leave",
    });
    if (!ok) return;
    try {
      setSaving(true);
      const { data } = await apiClient.patch(`/leave/${leave.id}/cancel`, {
        cancelDates: mode === "PARTIAL" ? selected : undefined,
        reason: reason.trim() || undefined,
      });
      onDone(data?.message || "Leave cancelled.");
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
              <Ban className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{selfWithdraw ? "Withdraw Leave Application" : "Cancel Leave"}</h3>
              <p className="text-[11px] text-slate-500">
                {leave.user?.fullName ? `${leave.user.fullName} · ` : ""}
                {leave.leaveType?.name || "Leave"} · {leave.totalDays} day{leave.totalDays > 1 ? "s" : ""}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          {error && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}

          {canPartial && (
            <div className="grid grid-cols-2 gap-2">
              {(["FULL", "PARTIAL"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-2 rounded-lg border text-xs font-semibold ${
                    mode === m ? "border-rose-600 bg-rose-50 text-rose-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {m === "FULL" ? "Cancel whole leave" : "Cancel specific days"}
                </button>
              ))}
            </div>
          )}

          {mode === "PARTIAL" ? (
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-700">Select the day(s) to cancel (e.g. days the employee came to office):</p>
              <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                {dates.map((d) => (
                  <label key={d} className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50">
                    <input type="checkbox" checked={selected.includes(d)} onChange={() => toggle(d)} className="accent-rose-600" />
                    <span className="text-slate-800">{fmt(d)}</span>
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Remaining leave after cancel: {dates.length - selected.length} day(s)
              </p>
            </div>
          ) : (
            <p className="text-slate-600">
              {dates.length === 1 ? fmt(dates[0]) : `${fmt(dates[0])} — ${fmt(dates[dates.length - 1])}`} will no longer count as leave.
            </p>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Reason {isApproved ? "*" : "(optional)"}</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={isApproved ? "e.g. Employee came to office on this day" : "Reason for withdrawing"}
              className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
          </div>

          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800 leading-snug">
            The application stays on record with the cancelled dates and reason. Leave balance and attendance reports update automatically.
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Keep Leave
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="flex-1 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-xs font-bold text-white"
          >
            {saving ? "Saving..." : selfWithdraw ? "Withdraw" : mode === "PARTIAL" ? "Cancel Selected Days" : "Cancel Leave"}
          </button>
        </div>
      </div>
    </div>
  );
}
