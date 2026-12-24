"use client";

import { toast } from "@/lib/toast";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Gift, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { parseApiError } from "@/services/api";
import { DepartmentService } from "@/services/department.service";
import { ADJUSTMENT_CATEGORIES, MONTHS, PayrollService, categoryLabel, money } from "@/services/payroll.service";
import { payrollAccess } from "@/lib/payrollAccess";

const BONUS_BASIS = [
  { value: "FULL_GROSS", label: "100% of gross" },
  { value: "HALF_GROSS", label: "50% of gross" },
  { value: "FULL_BASIC", label: "100% of basic" },
  { value: "HALF_BASIC", label: "50% of basic" },
  { value: "PERCENT_GROSS", label: "Custom % of gross" },
  { value: "PERCENT_BASIC", label: "Custom % of basic" },
  { value: "FIXED", label: "Fixed amount" },
];

export default function PayrollAdjustmentsPage() {
  const { user } = useAuth();
  const access = payrollAccess(user);
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [tab, setTab] = useState<"LIST" | "BONUS">("LIST");

  const { data: adjustments = [], isLoading } = useQuery({
    queryKey: ["payroll", "adjustments", year, month],
    queryFn: () => PayrollService.getAdjustments(year, month),
    enabled: access.canView,
  });
  const { data: employees = [] } = useQuery({ queryKey: ["payroll", "salaries"], queryFn: PayrollService.getSalaries, enabled: access.canView });
  const { data: departments = [] } = useQuery({ queryKey: ["departments"], queryFn: DepartmentService.getAll, enabled: access.canView });

  const activeEmployees = useMemo(() => employees.filter((e) => !["RESIGNED", "TERMINATED"].includes(e.status)), [employees]);
  const totals = useMemo(() => {
    let earn = 0;
    let ded = 0;
    adjustments.forEach((a) => (a.kind === "EARNING" ? (earn += Number(a.amount)) : (ded += Number(a.amount))));
    return { earn, ded };
  }, [adjustments]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["payroll"] });

  // ---------- single adjustment form ----------
  const [form, setForm] = useState({ userId: "", category: "FESTIVAL_BONUS", title: "", amount: "", note: "" });
  const [saving, setSaving] = useState(false);
  // Feedback is shown as a toast
  const setMsg = (m: { ok: boolean; text: string } | null) => {
    if (!m) return;
    if (m.ok) toast.success(m.text);
    else toast.error(m.text);
  };
  const cat = ADJUSTMENT_CATEGORIES.find((c) => c.value === form.category)!;

  const addOne = async () => {
    setMsg(null);
    if (!form.userId) return setMsg({ ok: false, text: "Select an employee." });
    if (!(Number(form.amount) > 0)) return setMsg({ ok: false, text: "Enter an amount." });
    try {
      setSaving(true);
      await PayrollService.addAdjustment({ ...form, kind: cat.kind, amount: Number(form.amount), year, month });
      setForm({ ...form, userId: "", title: "", amount: "", note: "" });
      setMsg({ ok: true, text: "Added. Re-calculate the payroll run to apply it." });
      refresh();
    } catch (err) {
      setMsg({ ok: false, text: parseApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string, name: string, amount: unknown) => {
    const ok = await confirm({ title: "Delete this entry?", message: `${name} · ${money(amount)} will be removed from ${MONTHS[month - 1]} ${year}.`, tone: "danger", confirmText: "Delete" });
    if (!ok) return;
    try {
      await PayrollService.deleteAdjustment(id);
      refresh();
    } catch (err) {
      setMsg({ ok: false, text: parseApiError(err) });
    }
  };

  // ---------- bulk bonus ----------
  const [bonus, setBonus] = useState({ title: "", category: "FESTIVAL_BONUS", basis: "FULL_BASIC", value: "", minServiceMonths: "6", departmentId: "ALL" });
  const [bonusMsg, setBonusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bonusSaving, setBonusSaving] = useState(false);
  const needsValue = bonus.basis.startsWith("PERCENT") || bonus.basis === "FIXED";

  const runBonus = async () => {
    setBonusMsg(null);
    if (!bonus.title.trim()) return setBonusMsg({ ok: false, text: "Enter a title, e.g. Eid-ul-Fitr Bonus 2027." });
    if (needsValue && !(Number(bonus.value) > 0)) return setBonusMsg({ ok: false, text: "Enter the percent / amount." });
    const ok = await confirm({
      title: "Give this bonus?",
      message: `"${bonus.title}" will be added to ${MONTHS[month - 1]} ${year} for every eligible employee${bonus.departmentId !== "ALL" ? " of the selected department" : ""}. Employees who already have it are skipped.`,
      tone: "success",
      confirmText: "Give bonus",
    });
    if (!ok) return;
    try {
      setBonusSaving(true);
      const r = await PayrollService.bulkBonus({ ...bonus, value: Number(bonus.value || 0), minServiceMonths: Number(bonus.minServiceMonths || 0), year, month });
      setBonusMsg({
        ok: true,
        text: `Bonus added for ${r.created} employee(s). Skipped: ${r.skippedService} below service length, ${r.skippedNoSalary} without salary, ${r.alreadyHad} already had it.`,
      });
      refresh();
    } catch (err) {
      setBonusMsg({ ok: false, text: parseApiError(err) });
    } finally {
      setBonusSaving(false);
    }
  };

  if (!access.canView) return <div className="p-10 text-center text-sm text-slate-500">You do not have permission to view payroll.</div>;

  const input = "w-full h-8 px-2 rounded-md border border-slate-200 text-xs bg-white";
  const label = "text-[11px] font-semibold text-slate-700";
  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-4 w-full min-w-0">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <Link href="/admin/payroll" className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1">
            <ArrowLeft className="w-3 h-3" /> Payroll
          </Link>
          <h1 className="text-lg font-bold text-slate-900">Bonus & Adjustments</h1>
          <p className="text-xs text-slate-500">Festival / attendance bonus, arrear, tiffin, TA/DA, advance recovery, one-off tax and other earnings or deductions for a month.</p>
        </div>
        <div className="flex gap-2">
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="h-9 px-2 rounded-md border border-slate-200 text-xs bg-white">
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-9 px-2 rounded-md border border-slate-200 text-xs bg-white">
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-slate-500 text-[11px]">Entries</p>
          <p className="font-bold text-slate-900">{adjustments.length}</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          <p className="text-emerald-700 text-[11px]">Total earnings</p>
          <p className="font-bold text-emerald-800">{money(totals.earn)}</p>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          <p className="text-rose-700 text-[11px]">Total deductions</p>
          <p className="font-bold text-rose-800">{money(totals.ded)}</p>
        </div>
      </div>

      {access.canManage && (
        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg w-fit">
          {(
            [
              ["LIST", "Single entry", Plus],
              ["BONUS", "Bonus for many", Gift],
            ] as const
          ).map(([k, l, Icon]) => (
            <button key={k} onClick={() => setTab(k)} className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 ${tab === k ? "bg-white shadow text-slate-900" : "text-slate-600"}`}>
              <Icon className="w-3.5 h-3.5" /> {l}
            </button>
          ))}
        </div>
      )}

      {access.canManage && tab === "LIST" && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <div className="md:col-span-2">
              <label className={label}>Employee *</label>
              <select value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} className={input}>
                <option value="">Select employee</option>
                {activeEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Type *</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={input}>
                <optgroup label="Earnings (+)">
                  {ADJUSTMENT_CATEGORIES.filter((c) => c.kind === "EARNING").map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Deductions (−)">
                  {ADJUSTMENT_CATEGORIES.filter((c) => c.kind === "DEDUCTION").map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div>
              <label className={label}>Amount *</label>
              <input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={input} />
            </div>
            <div className="md:col-span-2">
              <label className={label}>Title / note</label>
              <input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Eid bonus, March arrear" className={input} />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button disabled={saving} onClick={addOne} className={`h-8 px-4 rounded-md text-white text-xs font-bold disabled:opacity-50 ${cat.kind === "EARNING" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"}`}>
              {saving ? "Adding..." : cat.kind === "EARNING" ? "Add earning" : "Add deduction"}
            </button>
            
          </div>
        </div>
      )}

      {access.canManage && tab === "BONUS" && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <div className="md:col-span-2">
              <label className={label}>Bonus title *</label>
              <input value={bonus.title} maxLength={120} onChange={(e) => setBonus({ ...bonus, title: e.target.value })} placeholder="e.g. Eid-ul-Fitr Bonus 2027" className={input} />
            </div>
            <div>
              <label className={label}>Type</label>
              <select value={bonus.category} onChange={(e) => setBonus({ ...bonus, category: e.target.value })} className={input}>
                <option value="FESTIVAL_BONUS">Festival Bonus</option>
                <option value="ATTENDANCE_BONUS">Attendance Bonus</option>
                <option value="OTHER_ALLOWANCE">Other</option>
              </select>
            </div>
            <div>
              <label className={label}>Amount basis</label>
              <select value={bonus.basis} onChange={(e) => setBonus({ ...bonus, basis: e.target.value })} className={input}>
                {BONUS_BASIS.map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>{bonus.basis === "FIXED" ? "Amount" : "Percent"}</label>
              <input type="number" disabled={!needsValue} value={bonus.value} onChange={(e) => setBonus({ ...bonus, value: e.target.value })} className={`${input} disabled:bg-slate-50`} />
            </div>
            <div>
              <label className={label}>Min. service (months)</label>
              <input type="number" value={bonus.minServiceMonths} onChange={(e) => setBonus({ ...bonus, minServiceMonths: e.target.value })} className={input} />
            </div>
            <div className="md:col-span-2">
              <label className={label}>Department</label>
              <select value={bonus.departmentId} onChange={(e) => setBonus({ ...bonus, departmentId: e.target.value })} className={input}>
                <option value="ALL">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Service length is counted from joining date to the end of {MONTHS[month - 1]} {year}. Employees without a joining date are included.
          </p>
          <div className="flex items-center gap-3">
            <button disabled={bonusSaving} onClick={runBonus} className="h-8 px-4 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50">
              {bonusSaving ? "Working..." : "Give bonus"}
            </button>
            {bonusMsg && <p className={`text-xs ${bonusMsg.ok ? "text-emerald-700" : "text-rose-600"}`}>{bonusMsg.text}</p>}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 text-left">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Employee</th>
                <th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 font-semibold">Title</th>
                <th className="px-3 py-2.5 font-semibold text-right">Amount</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : adjustments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    No entries for {MONTHS[month - 1]} {year}.
                  </td>
                </tr>
              ) : (
                adjustments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{a.user?.fullName || "-"}</p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {a.user?.employeeId} · {a.user?.department?.name || "-"}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${a.kind === "EARNING" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{categoryLabel(a.category)}</span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{a.title || "-"}</td>
                    <td className={`px-3 py-2.5 text-right font-semibold ${a.kind === "EARNING" ? "text-emerald-700" : "text-rose-700"}`}>
                      {a.kind === "EARNING" ? "+" : "−"}
                      {money(a.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {access.canManage && (
                        <button onClick={() => remove(a.id, a.user?.fullName || "Entry", a.amount)} className="p-1.5 rounded-md border border-slate-200 hover:bg-rose-50" title="Delete">
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
