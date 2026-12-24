"use client";

import { toast } from "@/lib/toast";
import React, { useMemo, useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight, Plus, Edit2, Trash2, Repeat, X } from "lucide-react";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useHolidays, useCreateHoliday, useUpdateHoliday, useDeleteHoliday, useOrganization } from "@/hooks";
import { parseApiError } from "@/services/api";
import type { Holiday } from "@/services/core-hr.service";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

function fmtDate(s: string) {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}
function fmtDayMonth(s: string) {
  const [, m, d] = s.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

// Same rule as the server: one-time holidays as given; yearly holidays repeat on the same
// month/day every year starting from the year they were set.
function holidaysForYear(list: Holiday[], year: number) {
  const map = new Map<string, Holiday[]>();
  const add = (start: Date, span: number, h: Holiday) => {
    const d = new Date(start);
    for (let i = 0; i <= span; i++) {
      const key = d.toISOString().slice(0, 10);
      if (key.startsWith(`${year}-`)) map.set(key, [...(map.get(key) || []), h]);
      d.setUTCDate(d.getUTCDate() + 1);
    }
  };
  for (const h of list) {
    const from = new Date(`${h.fromDate.slice(0, 10)}T00:00:00Z`);
    const to = new Date(`${h.toDate.slice(0, 10)}T00:00:00Z`);
    if (isNaN(from.getTime()) || isNaN(to.getTime()) || to < from) continue;
    const span = Math.min(366, Math.round((to.getTime() - from.getTime()) / 86400000));
    if (!h.isRecurring) {
      add(from, span, h);
      continue;
    }
    const m = from.getUTCMonth();
    const day = from.getUTCDate();
    for (const y of [year - 1, year]) {
      if (y < from.getUTCFullYear()) continue;
      if (m === 1 && day === 29 && !isLeap(y)) continue;
      add(new Date(Date.UTC(y, m, day)), span, h);
    }
  }
  return map;
}

type FormState = { id?: string; title: string; mode: "SINGLE" | "RANGE"; fromDate: string; toDate: string; isRecurring: boolean; description: string };
const emptyForm = (date = ""): FormState => ({ title: "", mode: "SINGLE", fromDate: date, toDate: date, isRecurring: false, description: "" });

export default function HolidayCalendar({ canEdit = false }: { canEdit?: boolean }) {
  const confirm = useConfirm();
  const { data: holidays = [], isLoading } = useHolidays();
  const { data: org } = useOrganization();
  const createMutation = useCreateHoliday();
  const updateMutation = useUpdateHoliday();
  const deleteMutation = useDeleteHoliday();

  const today = new Date();
  const todayKey = ymd(today.getFullYear(), today.getMonth(), today.getDate());
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState("");

  const weekendDays: string[] = useMemo(() => {
    const w = (org as { weekendDays?: string[] } | undefined)?.weekendDays;
    return Array.isArray(w) ? w : ["Friday"];
  }, [org]);

  const yearMap = useMemo(() => holidaysForYear(holidays, year), [holidays, year]);

  // Holidays that fall in the selected year, one row per holiday (first date in the year)
  const yearList = useMemo(() => {
    const seen = new Map<string, { h: Holiday; first: string; last: string; days: number }>();
    [...yearMap.keys()].sort().forEach((key) => {
      for (const h of yearMap.get(key) || []) {
        const cur = seen.get(h.id);
        if (cur) {
          cur.last = key;
          cur.days += 1;
        } else seen.set(h.id, { h, first: key, last: key, days: 1 });
      }
    });
    return [...seen.values()].sort((a, b) => a.first.localeCompare(b.first));
  }, [yearMap]);

  const totalHolidayDays = yearMap.size;

  const cells = useMemo(() => {
    const first = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const out: (number | null)[] = Array(first).fill(null);
    for (let d = 1; d <= days; d++) out.push(d);
    while (out.length % 7) out.push(null);
    return out;
  }, [year, month]);

  const shiftMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  };

  const openEdit = (h: Holiday) => {
    const f = h.fromDate.slice(0, 10);
    const t = h.toDate.slice(0, 10);
    setError("");
    setForm({ id: h.id, title: h.title, mode: f === t ? "SINGLE" : "RANGE", fromDate: f, toDate: t, isRecurring: Boolean(h.isRecurring), description: h.description || "" });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const toDate = form.mode === "SINGLE" ? form.fromDate : form.toDate;
    if (!form.title.trim()) return setError("Holiday name is required.");
    if (!form.fromDate || !toDate) return setError("Please select the date.");
    if (toDate < form.fromDate) return setError("End date cannot be before start date.");
    const payload = { title: form.title.trim(), fromDate: form.fromDate, toDate, isRecurring: form.isRecurring, description: form.description.trim() || null };
    try {
      if (form.id) await updateMutation.mutateAsync({ id: form.id, payload });
      else await createMutation.mutateAsync(payload);
      toast.success(form.id ? "Holiday updated." : "Holiday added.");
      setForm(null);
    } catch (err) {
      setError(parseApiError(err));
    }
  };

  const remove = async (h: Holiday) => {
    const ok = await confirm({
      title: `Delete holiday "${h.title}"?`,
      message: h.isRecurring ? "This yearly holiday will be removed from every year." : "These dates will count as normal working days again.",
      tone: "danger",
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      await deleteMutation.mutateAsync(h.id);
      toast.success("Holiday deleted.");
    } catch (err) {
      toast.error(parseApiError(err));
    }
  };

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-emerald-700" /> Holiday Calendar
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Holidays apply to every employee and count as off days.{" "}
            <span className="font-semibold text-slate-700">{year}: {totalHolidayDays} holiday day{totalHolidayDays === 1 ? "" : "s"}</span>
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setForm(emptyForm());
            }}
            className="h-9 rounded-lg px-4 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-2 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" /> Add Holiday
          </button>
        )}
      </div>

      {error && !form && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Month grid */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg shadow-xs p-3 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <button type="button" onClick={() => shiftMonth(-1)} className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600" aria-label="Previous month">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-800">{MONTHS[month]} {year}</span>
              {(year !== today.getFullYear() || month !== today.getMonth()) && (
                <button
                  type="button"
                  onClick={() => {
                    setYear(today.getFullYear());
                    setMonth(today.getMonth());
                  }}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Today
                </button>
              )}
            </div>
            <button type="button" onClick={() => shiftMonth(1)} className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600" aria-label="Next month">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w) => (
              <div key={w} className={`text-[10px] font-semibold uppercase py-1 ${weekendDays.includes(w) ? "text-amber-600" : "text-slate-400"}`}>
                {w.slice(0, 3)}
              </div>
            ))}
            {cells.map((d, i) => {
              if (d === null) return <div key={`e${i}`} />;
              const key = ymd(year, month, d);
              const hs = yearMap.get(key) || [];
              const isWeekend = weekendDays.includes(WEEKDAYS[new Date(year, month, d).getDay()]);
              const isToday = key === todayKey;
              const base = hs.length
                ? "bg-sky-50 border-sky-300 text-sky-800"
                : isWeekend
                ? "bg-amber-50/60 border-amber-100 text-amber-700"
                : "bg-white border-slate-100 text-slate-700";
              const clickable = canEdit && !hs.length;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => {
                    if (!canEdit) return;
                    setError("");
                    if (hs.length) openEdit(hs[0]);
                    else setForm(emptyForm(key));
                  }}
                  title={hs.length ? hs.map((h) => h.title).join(", ") : clickable ? "Add holiday on this date" : undefined}
                  className={`min-h-[52px] sm:min-h-[64px] rounded-md border p-1 text-left flex flex-col ${base} ${isToday ? "ring-2 ring-emerald-500" : ""} ${canEdit ? "hover:border-emerald-400 cursor-pointer" : "cursor-default"}`}
                >
                  <span className="text-xs font-semibold">{d}</span>
                  {hs.length > 0 && (
                    <span className="mt-auto text-[9px] sm:text-[10px] leading-tight font-medium line-clamp-2">{hs[0].title}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3 mt-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-sky-50 border border-sky-300" /> Holiday</span>
            {weekendDays.length > 0 && <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-amber-50 border border-amber-100" /> Weekly off ({weekendDays.join(", ")})</span>}
            {canEdit && <span>Click a date to add or edit a holiday.</span>}
          </div>
        </div>

        {/* Year list */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg shadow-xs flex flex-col">
          <div className="flex items-center justify-between p-3 border-b border-slate-100">
            <span className="text-sm font-bold text-slate-800">Holidays in {year}</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setYear(year - 1)} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Previous year">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => setYear(year + 1)} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Next year">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading...</div>
            ) : yearList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No holidays set for {year}.</div>
            ) : (
              yearList.map(({ h, first, last, days }) => (
                <div key={h.id} className="p-3 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setYear(Number(first.slice(0, 4)));
                      setMonth(Number(first.slice(5, 7)) - 1);
                    }}
                    className="w-11 shrink-0 rounded-md bg-sky-50 border border-sky-200 text-center py-1"
                  >
                    <div className="text-[9px] font-semibold uppercase text-sky-600">{MONTHS[Number(first.slice(5, 7)) - 1].slice(0, 3)}</div>
                    <div className="text-sm font-bold text-sky-800 leading-tight">{Number(first.slice(8, 10))}</div>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-800 truncate">{h.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {first === last ? fmtDate(first) : `${fmtDayMonth(first)} – ${fmtDate(last)}`} · {days} day{days === 1 ? "" : "s"}
                    </div>
                    {h.isRecurring && (
                      <div className="mt-0.5 text-[11px] text-emerald-700 flex items-center gap-1">
                        <Repeat className="w-3 h-3" /> Every year
                      </div>
                    )}
                    {h.description && <div className="mt-0.5 text-[11px] text-slate-400">{h.description}</div>}
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => openEdit(h)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" aria-label="Edit">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => remove(h)} className="p-1.5 rounded hover:bg-rose-50 text-rose-500" aria-label="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add / edit form */}
      {canEdit && form && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setForm(null)}>
          <form
            onSubmit={save}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-md rounded-t-xl sm:rounded-xl shadow-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{form.id ? "Edit Holiday" : "Add Holiday"}</h3>
              <button type="button" onClick={() => setForm(null)} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600">Holiday name</label>
              <input
                autoFocus
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Victory Day"
                className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(["SINGLE", "RANGE"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setForm({ ...form, mode: m, toDate: m === "SINGLE" ? form.fromDate : form.toDate || form.fromDate })}
                  className={`h-8 rounded-lg text-xs font-semibold border ${form.mode === m ? "bg-emerald-50 border-emerald-400 text-emerald-800" : "bg-white border-slate-200 text-slate-600"}`}
                >
                  {m === "SINGLE" ? "Single date" : "Date range"}
                </button>
              ))}
            </div>

            <div className={`grid gap-2 ${form.mode === "RANGE" ? "grid-cols-2" : "grid-cols-1"}`}>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">{form.mode === "RANGE" ? "From" : "Date"}</label>
                <input
                  type="date"
                  value={form.fromDate}
                  onChange={(e) => setForm({ ...form, fromDate: e.target.value, toDate: form.mode === "SINGLE" || !form.toDate || form.toDate < e.target.value ? e.target.value : form.toDate })}
                  className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              {form.mode === "RANGE" && (
                <div>
                  <label className="text-[11px] font-semibold text-slate-600">To</label>
                  <input
                    type="date"
                    min={form.fromDate || undefined}
                    value={form.toDate}
                    onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                    className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              )}
            </div>

            <label className="flex items-start gap-3 p-2.5 rounded-lg border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isRecurring}
                onChange={(e) => setForm({ ...form, isRecurring: e.target.checked })}
                className="mt-0.5 accent-emerald-700"
              />
              <span>
                <span className="block text-xs font-semibold text-slate-800">Repeat every year</span>
                <span className="block text-[11px] text-slate-500">
                  Same date every year from {form.fromDate ? form.fromDate.slice(0, 4) : "this year"} onward (e.g. 21 February, 16 December). Leave off for dates that change each year (Eid, Puja).
                </span>
              </span>
            </label>

            <div>
              <label className="text-[11px] font-semibold text-slate-600">Note (optional)</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            {error && <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}

            <div className="flex items-center justify-between gap-2 pt-1">
              {form.id ? (
                <button
                  type="button"
                  onClick={async () => {
                    const h = holidays.find((x) => x.id === form.id);
                    if (h) {
                      setForm(null);
                      await remove(h);
                    }
                  }}
                  className="h-9 px-3 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Delete
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm(null)} className="h-9 px-4 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-60">
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
