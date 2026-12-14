'use client';

import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, X } from "lucide-react";
import { apiClient, parseApiError } from "@/services/api";

export type GrantableLeave = {
  id: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  status: string;
  leaveDates?: string[] | null;
  cancelledDates?: string[] | null;
  leaveType?: { name: string } | null;
  user?: { fullName: string; employeeId: string } | null;
};

const day = (s: string) => String(s || "").slice(0, 10);

/** Days currently in the leave (explicit list, or every day from start to end). */
export function currentLeaveDates(item: GrantableLeave): string[] {
  if (Array.isArray(item.leaveDates) && item.leaveDates.length > 0) return [...new Set(item.leaveDates.map(day))].sort();
  const out: string[] = [];
  const end = new Date(`${day(item.endDate)}T00:00:00Z`);
  for (let d = new Date(`${day(item.startDate)}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

const label = (s: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(`${s}T00:00:00Z`));

export function GrantDaysModal({ item, onClose, onDone }: { item: GrantableLeave; onClose: () => void; onDone?: (msg: string) => void }) {
  const queryClient = useQueryClient();
  const current = useMemo(() => currentLeaveDates(item), [item]);
  // Everything the employee asked for = current days + days removed earlier
  const pool = useMemo(
    () => [...new Set([...current, ...(Array.isArray(item.cancelledDates) ? item.cancelledDates.map(day) : [])])].sort(),
    [current, item.cancelledDates]
  );
  const [selected, setSelected] = useState<Set<string>>(() => new Set(current));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPending = item.status === "PENDING";
  const perDate = current.length > 0 ? Number(item.totalDays || current.length) / current.length : 1;
  const grantedDays = Math.round(perDate * selected.size * 100) / 100;
  const unchanged = !isPending && selected.size === current.length && current.every((d) => selected.has(d));

  const toggle = (d: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });

  const submit = async () => {
    if (selected.size === 0) {
      setError("Select at least one day. To refuse the whole leave, use Reject or Cancel.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data } = await apiClient.patch(`/leave/${item.id}/grant-dates`, { dates: [...selected].sort(), note });
      queryClient.invalidateQueries({ queryKey: ["admin", "leaves"] });
      queryClient.invalidateQueries({ queryKey: ["portal", "leave"] });
      queryClient.invalidateQueries({ queryKey: ["attendance"] });
      onDone?.(data?.message || "Leave days updated.");
      onClose();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-[18px] h-[18px]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-slate-900">{isPending ? "Approve selected days" : "Change granted days"}</h3>
              <p className="text-[12.5px] text-slate-500 truncate">
                {item.user?.fullName} · {item.leaveType?.name || "Leave"} · applied for {pool.length} day{pool.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12.5px] font-medium text-slate-700">Tick the days to grant</span>
              <span className="flex items-center gap-2 text-[12px]">
                <button type="button" onClick={() => setSelected(new Set(pool))} className="text-emerald-700 hover:underline">All</button>
                <span className="text-slate-300">|</span>
                <button type="button" onClick={() => setSelected(new Set())} className="text-slate-500 hover:underline">None</button>
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
              {pool.map((d) => {
                const on = selected.has(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggle(d)}
                    className={`flex items-center gap-2 h-9 px-2.5 rounded-md border text-[12.5px] transition-colors ${
                      on ? "border-emerald-500 bg-emerald-50 text-emerald-800 font-medium" : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    }`}
                    aria-pressed={on}
                  >
                    <span className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${on ? "bg-emerald-600 border-emerald-600" : "border-slate-300"}`}>
                      {on && (
                        <svg viewBox="0 0 12 12" className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M2.5 6.5l2.2 2.2 4.8-5" />
                        </svg>
                      )}
                    </span>
                    {label(d)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-medium text-slate-700 mb-1.5">Note (optional)</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              placeholder="e.g. Only 2 days granted due to workload"
              className="w-full h-9 px-3 rounded-md border border-slate-200 bg-white text-[13px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center justify-between rounded-md bg-slate-50 border border-slate-100 px-3 py-2 text-[12.5px]">
            <span className="text-slate-500">Granted</span>
            <span className="font-medium text-slate-900 tabular-nums">
              {grantedDays} day{grantedDays === 1 ? "" : "s"}
              {pool.length - selected.size > 0 && <span className="ml-2 text-slate-400 font-normal">({pool.length - selected.size} not granted)</span>}
            </span>
          </div>

          {error && <p className="text-[12.5px] text-rose-600">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-100">
          <button onClick={onClose} className="h-9 px-3.5 rounded-md border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50">
            Close
          </button>
          <button
            onClick={submit}
            disabled={saving || selected.size === 0 || unchanged}
            className="h-9 px-3.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[13px] font-medium"
          >
            {saving ? "Saving..." : isPending ? `Approve ${grantedDays} day${grantedDays === 1 ? "" : "s"}` : "Update granted days"}
          </button>
        </div>
      </div>
    </div>
  );
}
