"use client";

import { toast } from "@/lib/toast";
import React, { useMemo, useState } from "react";
import { usePagination, Pagination } from "@/components/ui/kit";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, History, Pencil, Search, TrendingUp, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { parseApiError } from "@/services/api";
import { PayrollService, money, type SalaryRow } from "@/services/payroll.service";
import { payrollAccess } from "@/lib/payrollAccess";

export default function SalarySetupPage() {
  const { user } = useAuth();
  const access = payrollAccess(user);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "SET" | "NOT_SET">("ALL");
  const [editing, setEditing] = useState<SalaryRow | null>(null);
  const [historyFor, setHistoryFor] = useState<SalaryRow | null>(null);

  const { data: rows = [], isLoading } = useQuery({ queryKey: ["payroll", "salaries"], queryFn: PayrollService.getSalaries, enabled: access.canView });
  const { data: settings } = useQuery({ queryKey: ["payroll", "settings"], queryFn: PayrollService.getSettings, enabled: access.canView });

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => !["RESIGNED", "TERMINATED"].includes(r.status) || r.salary)
      .filter((r) => (filter === "SET" ? r.salary : filter === "NOT_SET" ? !r.salary : true))
      .filter((r) => !q || r.fullName.toLowerCase().includes(q) || r.employeeId.toLowerCase().includes(q) || (r.department?.name || "").toLowerCase().includes(q));
  }, [rows, search, filter]);
  const pg = usePagination(list, 25, `${search}|${filter}`);

  const notSet = rows.filter((r) => !r.salary && !["RESIGNED", "TERMINATED"].includes(r.status)).length;
  const totalGross = rows.reduce((s, r) => s + Number(r.salary?.grossSalary || 0), 0);

  if (!access.canView) return <div className="p-10 text-center text-sm text-slate-500">You do not have permission to view payroll.</div>;

  return (
    <div className="space-y-4 w-full min-w-0">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <Link href="/admin/payroll" className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1">
            <ArrowLeft className="w-3 h-3" /> Payroll
          </Link>
          <h1 className="text-lg font-bold text-slate-900">Salary Setup</h1>
          <p className="text-xs text-slate-500">Gross salary, components, payment method, OT eligibility, tax and PF for each employee.</p>
        </div>
        <div className="flex gap-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-lg px-3 py-2">
            <p className="text-slate-500 text-[11px]">Monthly gross (all)</p>
            <p className="font-bold text-slate-900">{money(totalGross)}</p>
          </div>
          <div className={`border rounded-lg px-3 py-2 ${notSet ? "bg-amber-50 border-amber-200" : "bg-white border-slate-200"}`}>
            <p className="text-slate-500 text-[11px]">Salary not set</p>
            <p className="font-bold text-slate-900">{notSet}</p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employee" className="w-full h-8 pl-8 pr-2 rounded-md border border-slate-200 text-xs" />
          </div>
          {(["ALL", "SET", "NOT_SET"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`h-8 px-3 rounded-md text-xs font-semibold ${filter === f ? "bg-slate-900 text-white" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
            >
              {f === "ALL" ? "All" : f === "SET" ? "Salary set" : "Not set"}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 text-left">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Employee</th>
                <th className="px-3 py-2.5 font-semibold">Joining</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gross</th>
                <th className="px-3 py-2.5 font-semibold text-right">Basic</th>
                <th className="px-3 py-2.5 font-semibold">Payment</th>
                <th className="px-3 py-2.5 font-semibold text-center">OT</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : (
                pg.pageItems.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{r.fullName}</p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {r.employeeId} · {r.department?.name || "-"} · {r.designation?.name || "-"}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{r.joiningDate ? new Date(r.joiningDate).toLocaleDateString("en-GB") : "-"}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{r.salary ? money(r.salary.grossSalary) : <span className="text-amber-600">Not set</span>}</td>
                    <td className="px-3 py-2.5 text-right">{r.salary ? money(r.salary.baseSalary) : "-"}</td>
                    <td className="px-3 py-2.5">{r.salary ? `${r.salary.paymentMode}${r.salary.bankName ? ` · ${r.salary.bankName}` : ""}` : "-"}</td>
                    <td className="px-3 py-2.5 text-center">{r.salary ? (r.salary.otEligible ? "Yes" : "No") : "-"}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {r.salary && (
                        <button onClick={() => setHistoryFor(r)} className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 mr-1" title="Salary history">
                          <History className="w-3.5 h-3.5 text-slate-600" />
                        </button>
                      )}
                      {access.canManage && (
                        <button onClick={() => setEditing(r)} className="h-7 px-2.5 rounded-md bg-navy-700 hover:bg-navy-800 text-white text-[11px] font-bold inline-flex items-center gap-1">
                          {r.salary ? <TrendingUp className="w-3 h-3" /> : <Pencil className="w-3 h-3" />} {r.salary ? "Change" : "Set salary"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onPageChange={pg.setPage} />
      </div>

      {editing && settings && <SalaryEditor row={editing} split={settings.salarySplit} onClose={() => setEditing(null)} />}
      {historyFor && <SalaryHistoryModal row={historyFor} onClose={() => setHistoryFor(null)} />}
    </div>
  );
}

function SalaryEditor({ row, split, onClose }: { row: SalaryRow; split: { basic: number; houseRent: number; medical: number; conveyance: number }; onClose: () => void }) {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const s = row.salary;
  const now = new Date();
  const [form, setForm] = useState({
    grossSalary: s ? String(Number(s.grossSalary)) : "",
    autoSplit: true,
    baseSalary: s ? String(Number(s.baseSalary)) : "",
    houseRent: s ? String(Number(s.houseRent)) : "",
    medicalAllow: s ? String(Number(s.medicalAllow)) : "",
    conveyance: s ? String(Number(s.conveyance)) : "",
    otherAllowance: s ? String(Number(s.otherAllowance)) : "0",
    paymentMode: s?.paymentMode || "CASH",
    bankName: s?.bankName || "",
    bankAccountNo: s?.bankAccountNo || "",
    otEligible: s ? s.otEligible : true,
    taxMonthly: s ? String(Number(s.taxMonthly)) : "0",
    pfPercent: s ? String(Number(s.pfPercent)) : "0",
    effectiveFrom: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
    changeType: s ? "INCREMENT" : "SETUP",
    note: "",
  });
  const [incPercent, setIncPercent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const gross = Number(form.grossSalary || 0);
  const preview = form.autoSplit
    ? {
        basic: (gross * split.basic) / 100,
        houseRent: (gross * split.houseRent) / 100,
        medical: (gross * split.medical) / 100,
        conveyance: (gross * split.conveyance) / 100,
        other: 0,
      }
    : {
        basic: Number(form.baseSalary || 0),
        houseRent: Number(form.houseRent || 0),
        medical: Number(form.medicalAllow || 0),
        conveyance: Number(form.conveyance || 0),
        other: Number(form.otherAllowance || 0),
      };
  const componentTotal = preview.basic + preview.houseRent + preview.medical + preview.conveyance + preview.other;
  const mismatch = !form.autoSplit && Math.abs(componentTotal - gross) > 1;

  const save = async () => {
    setError(null);
    if (!(gross > 0)) return setError("Enter gross salary.");
    if (mismatch) return setError("Components must add up to gross salary.");
    const ok = await confirm({
      title: s ? `Change salary of ${row.fullName}?` : `Set salary for ${row.fullName}?`,
      message: (
        <>
          Gross {money(gross)} from {form.effectiveFrom}. Payslips of months before that stay unchanged.
        </>
      ),
      tone: "info",
      confirmText: "Save salary",
    });
    if (!ok) return;
    try {
      setSaving(true);
      await PayrollService.saveSalary(row.id, {
        grossSalary: gross,
        ...(form.autoSplit
          ? {}
          : {
              baseSalary: preview.basic,
              houseRent: preview.houseRent,
              medicalAllow: preview.medical,
              conveyance: preview.conveyance,
              otherAllowance: preview.other,
            }),
        paymentMode: form.paymentMode,
        bankName: form.bankName,
        bankAccountNo: form.bankAccountNo,
        otEligible: form.otEligible,
        taxMonthly: Number(form.taxMonthly || 0),
        pfPercent: Number(form.pfPercent || 0),
        effectiveFrom: form.effectiveFrom,
        changeType: form.changeType,
        note: form.note,
      });
      await queryClient.invalidateQueries({ queryKey: ["payroll"] });
      toast.success("Salary saved.");
      onClose();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const input = "w-full h-8 px-2 rounded-md border border-slate-200 text-xs";
  const label = "text-[11px] font-semibold text-slate-700";

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-lg bg-white rounded-lg shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{s ? "Change Salary / Increment" : "Set Salary"}</h3>
            <p className="text-[11px] text-slate-500">
              {row.fullName} · {row.employeeId}
              {s && <> · current gross {money(s.grossSalary)}</>}
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          {s && (
            <div className="flex items-end gap-2 p-2.5 rounded-md bg-slate-50 border border-slate-200">
              <div className="flex-1">
                <label className={label}>Quick increment %</label>
                <input type="number" value={incPercent} onChange={(e) => setIncPercent(e.target.value)} placeholder="e.g. 10" className={input} />
              </div>
              <button
                type="button"
                onClick={() => {
                  const p = Number(incPercent);
                  if (p > 0) setForm({ ...form, grossSalary: String(Math.round(Number(s.grossSalary) * (1 + p / 100))), changeType: "INCREMENT", autoSplit: true });
                }}
                className="h-8 px-3 rounded-md bg-emerald-600 text-white font-bold"
              >
                Apply
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label}>Gross salary (monthly) *</label>
              <input type="number" value={form.grossSalary} onChange={(e) => setForm({ ...form, grossSalary: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label}>Effective from (month)</label>
              <input type="month" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} className={input} />
            </div>
          </div>

          <div className="rounded-md border border-slate-200 p-3 space-y-2">
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <input type="checkbox" checked={form.autoSplit} onChange={(e) => setForm({ ...form, autoSplit: e.target.checked })} />
              Split automatically ({split.basic}% basic · {split.houseRent}% house rent · {split.medical}% medical · {split.conveyance}% conveyance)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["baseSalary", "Basic", preview.basic],
                  ["houseRent", "House rent", preview.houseRent],
                  ["medicalAllow", "Medical", preview.medical],
                  ["conveyance", "Conveyance", preview.conveyance],
                  ["otherAllowance", "Other", preview.other],
                ] as const
              ).map(([k, l, v]) => (
                <div key={k}>
                  <label className="text-[10px] text-slate-500">{l}</label>
                  <input
                    type="number"
                    disabled={form.autoSplit}
                    value={form.autoSplit ? Math.round(v * 100) / 100 : form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                    className={`${input} disabled:bg-slate-50`}
                  />
                </div>
              ))}
            </div>
            {mismatch && <p className="text-rose-600">Components total {money(componentTotal)} ≠ gross {money(gross)}</p>}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={label}>Payment</label>
              <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value as "CASH" | "BANK" | "MFS" })} className={input}>
                <option value="CASH">Cash</option>
                <option value="BANK">Bank</option>
                <option value="MFS">bKash / Nagad (MFS)</option>
              </select>
            </div>
            <div className="col-span-2 grid grid-cols-2 gap-2">
              <div>
                <label className={label}>Bank / MFS name</label>
                <input disabled={form.paymentMode === "CASH"} value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className={`${input} disabled:bg-slate-50`} />
              </div>
              <div>
                <label className={label}>Account / number</label>
                <input disabled={form.paymentMode === "CASH"} value={form.bankAccountNo} onChange={(e) => setForm({ ...form, bankAccountNo: e.target.value })} className={`${input} disabled:bg-slate-50`} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={label}>Monthly income tax</label>
              <input type="number" value={form.taxMonthly} onChange={(e) => setForm({ ...form, taxMonthly: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label}>Provident fund % of basic</label>
              <input type="number" value={form.pfPercent} onChange={(e) => setForm({ ...form, pfPercent: e.target.value })} className={input} />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input type="checkbox" checked={form.otEligible} onChange={(e) => setForm({ ...form, otEligible: e.target.checked })} />
                Overtime eligible
              </label>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={label}>Type of change</label>
              <select value={form.changeType} onChange={(e) => setForm({ ...form, changeType: e.target.value })} className={input}>
                <option value="SETUP">Initial setup</option>
                <option value="INCREMENT">Increment / promotion</option>
                <option value="CORRECTION">Correction</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className={label}>Note</label>
              <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Yearly increment 2027" className={input} />
            </div>
          </div>

          {error && <p className="text-rose-600">{error}</p>}
        </div>
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex gap-2">
          <button onClick={onClose} className="flex-1 h-9 rounded-md border border-slate-300 bg-white font-semibold text-slate-700 text-xs">
            Close
          </button>
          <button disabled={saving} onClick={save} className="flex-1 h-9 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs disabled:opacity-50">
            {saving ? "Saving..." : "Save Salary"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SalaryHistoryModal({ row, onClose }: { row: SalaryRow; onClose: () => void }) {
  const { data = [], isLoading } = useQuery({ queryKey: ["payroll", "salary-history", row.id], queryFn: () => PayrollService.getSalaryHistory(row.id) });
  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-md bg-white rounded-lg shadow-2xl max-h-[80vh] overflow-y-auto">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Salary history · {row.fullName}</h3>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 text-xs space-y-2">
          {isLoading && <p className="text-slate-400">Loading...</p>}
          {data.map((h) => (
            <div key={h.id} className="p-2.5 rounded-md border border-slate-200 flex justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900">
                  {money(h.grossSalary)} <span className="font-normal text-slate-500">(basic {money(h.baseSalary)})</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  From {new Date(h.effectiveFrom).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
                  {h.note ? ` · ${h.note}` : ""}
                </p>
              </div>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 h-fit">{h.changeType}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
