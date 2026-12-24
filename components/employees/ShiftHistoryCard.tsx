'use client';

import { toast } from "@/lib/toast";
import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Plus, Trash2, Pencil, Check, X, AlertCircle } from "lucide-react";
import { apiClient, parseApiError } from "@/services/api";
import { useShifts } from "@/hooks";
import { useConfirm } from "@/components/providers/ConfirmProvider";

type HistoryRow = {
  id: string;
  shiftId: string | null;
  shiftName: string;
  startTime: string | null;
  endTime: string | null;
  effectiveFrom: string;
  source: string;
  note: string | null;
  createdAt: string;
};

type HistoryResponse = {
  currentShift: { id: string; shiftName: string; startTime: string; endTime: string } | null;
  history: HistoryRow[];
};

const SOURCE_LABEL: Record<string, string> = {
  BASELINE: "Starting shift",
  ADMIN_EDIT: "Employee edit",
  DEPT_ASSIGN: "Department assign",
  ROSTER_REQUEST: "Roster request",
  MANUAL: "Added by admin",
};

const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** Which shift the employee had from which date. Reports use the shift of each date. */
export function ShiftHistoryCard({ employeeId }: { employeeId: string }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { data: shifts = [] } = useShifts();
  const key = ["employees", "shift-history", employeeId];
  const { data, isLoading, isError } = useQuery<HistoryResponse>({
    queryKey: key,
    queryFn: async () => (await apiClient.get(`/employees/${employeeId}/shift-history`)).data,
    retry: false,
  });

  const [adding, setAdding] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newShift, setNewShift] = useState("");
  const [newNote, setNewNote] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editShift, setEditShift] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: key });
    // Reports depend on the history
    await queryClient.invalidateQueries({ queryKey: ["attendance"] });
  };

  const run = async (fn: () => Promise<unknown>, successText?: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
      if (successText) toast.success(successText);
      return true;
    } catch (err) {
      setError(parseApiError(err) || "Something went wrong.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const addEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate) return setError("Choose the date the shift started.");
    const ok = await run(() =>
      apiClient.post(`/employees/${employeeId}/shift-history`, { shiftId: newShift || null, effectiveFrom: newDate, note: newNote.trim() || null }),
      "Shift history entry added."
    );
    if (ok) {
      setAdding(false);
      setNewDate("");
      setNewShift("");
      setNewNote("");
    }
  };

  const saveEdit = async (row: HistoryRow) => {
    const ok = await run(() => apiClient.patch(`/employees/${employeeId}/shift-history/${row.id}`, { shiftId: editShift || null }), "Shift history updated.");
    if (ok) setEditId(null);
  };

  const remove = async (row: HistoryRow) => {
    if (!(await confirm({ title: `Remove the ${fmtDate(row.effectiveFrom)} entry?`, message: "Reports for those dates will use the previous shift in the history.", tone: "danger", confirmText: "Remove" }))) return;
    await run(() => apiClient.delete(`/employees/${employeeId}/shift-history/${row.id}`), "Shift history entry removed.");
  };

  // Only HR / Admin can see the history; hide the card for everyone else
  if (isError) return null;

  const rows = data?.history || [];
  const latest = rows[0];
  const mismatch = Boolean(latest && (latest.shiftId || null) !== (data?.currentShift?.id || null));

  const shiftSelect = (value: string, onChange: (v: string) => void) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
    >
      <option value="">Default shift</option>
      {shifts.map((s) => (
        <option key={s.id} value={s.id}>
          {s.shiftName} ({s.startTime} - {s.endTime})
        </option>
      ))}
    </select>
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900">Shift History</h3>
            <p className="text-[11px] text-slate-500">Which shift applied from which date. Late and extreme delay use the shift of each day.</p>
          </div>
        </div>
        {!adding && (
          <button
            type="button"
            onClick={() => { setAdding(true); setError(null); }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" /> Add change
          </button>
        )}
      </div>

      {error && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-md flex items-center gap-2 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {mismatch && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-2">
          Current shift is <strong>{data?.currentShift?.shiftName || "Default shift"}</strong>, but the latest history entry is{" "}
          <strong>{latest?.shiftName}</strong>. If the shift was changed on a date that is not recorded, add that change here.
        </p>
      )}

      {adding && (
        <form onSubmit={addEntry} className="grid grid-cols-1 sm:grid-cols-[auto_1fr_1fr_auto] gap-2 items-end p-3 rounded-md bg-slate-50 border border-slate-200">
          <label className="text-[11px] text-slate-500">
            From date
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="mt-1 block h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
              required
            />
          </label>
          <label className="text-[11px] text-slate-500">
            Shift
            <div className="mt-1">{shiftSelect(newShift, setNewShift)}</div>
          </label>
          <label className="text-[11px] text-slate-500">
            Note (optional)
            <input
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="e.g. moved back to office shift"
              className="mt-1 block w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
            />
          </label>
          <div className="flex gap-1.5">
            <button type="submit" disabled={busy} className="h-8 px-3 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-60">
              Save
            </button>
            <button type="button" onClick={() => setAdding(false)} className="h-8 px-3 rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-white">
              Cancel
            </button>
          </div>
          <p className="sm:col-span-4 text-[10px] text-slate-500">
            This only records history for reports. To change the shift used for punching from today, edit the employee.
          </p>
        </form>
      )}

      {isLoading ? (
        <p className="text-xs text-slate-400">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-slate-500">
          No shift changes recorded yet. <strong>{data?.currentShift?.shiftName || "Default shift"}</strong> is used for all dates.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left border-b border-slate-100">
                <th className="py-2 pr-3">From</th>
                <th className="py-2 pr-3">Shift</th>
                <th className="py-2 pr-3">Recorded by</th>
                <th className="py-2 pr-3">Note</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, i) => {
                const until = i > 0 ? rows[i - 1].effectiveFrom : null;
                return (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-800">
                      {row.source === "BASELINE" ? "Start" : fmtDate(row.effectiveFrom)}
                      {until && <span className="block text-[11px] text-slate-400">until {fmtDate(until)}</span>}
                      {!until && <span className="block text-[11px] text-emerald-600">till now</span>}
                    </td>
                    <td className="py-2 pr-3">
                      {editId === row.id ? (
                        shiftSelect(editShift, setEditShift)
                      ) : (
                        <>
                          <span className="font-medium text-slate-800">{row.shiftName}</span>
                          {row.startTime && <span className="block text-[11px] text-slate-500 font-mono">{row.startTime} - {row.endTime}</span>}
                        </>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-slate-500 whitespace-nowrap">{SOURCE_LABEL[row.source] || row.source}</td>
                    <td className="py-2 pr-3 text-slate-500">{row.note || "—"}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {editId === row.id ? (
                        <>
                          <button type="button" disabled={busy} onClick={() => saveEdit(row)} className="p-1.5 rounded-md text-emerald-700 hover:bg-emerald-50" title="Save">
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => setEditId(null)} className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100" title="Cancel">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => { setEditId(row.id); setEditShift(row.shiftId || ""); setError(null); }}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
                            title="Change shift"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {row.source !== "BASELINE" && (
                            <button type="button" disabled={busy} onClick={() => remove(row)} className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50" title="Remove">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
