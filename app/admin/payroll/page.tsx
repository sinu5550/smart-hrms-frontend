"use client";

import React, { useMemo, useState } from "react";
import { usePagination, Pagination } from "@/components/ui/kit";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ExcelJS from "exceljs";
import {
  Banknote,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Users,
  Wallet,
  X,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useOrganization } from "@/hooks";
import { parseApiError } from "@/services/api";
import { MONTHS, PayrollService, money, type PayrollRun, type PayrollSlip, type SlipOverrides } from "@/services/payroll.service";
import { payrollAccess } from "@/lib/payrollAccess";
import { downloadAllPayslipsPdf, downloadPayslipPdf, rowsFromBreakdown } from "@/lib/payslipPdf";

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-navy-50 text-navy-800 border-navy-200",
  DISBURSED: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

function previousMonth() {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

export default function PayrollRunPage() {
  const { user } = useAuth();
  const access = payrollAccess(user);
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const { data: org } = useOrganization();

  const [{ year, month }, setPeriod] = useState(previousMonth);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [missing, setMissing] = useState<Array<{ id: string; employeeId: string; fullName: string }>>([]);
  const [editing, setEditing] = useState<PayrollSlip | null>(null);

  const key = ["payroll", "run", year, month];
  const { data, isLoading, refetch } = useQuery({ queryKey: key, queryFn: () => PayrollService.getRun(year, month), enabled: access.canView });
  const { data: settings } = useQuery({ queryKey: ["payroll", "settings"], queryFn: PayrollService.getSettings, enabled: access.canView });

  const run = data?.run || null;
  const slips = useMemo(() => data?.slips || [], [data]);
  const isDraft = run?.status === "DRAFT";
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return slips.filter(
      (s) => !q || s.user.fullName.toLowerCase().includes(q) || s.user.employeeId.toLowerCase().includes(q) || (s.user.department?.name || "").toLowerCase().includes(q)
    );
  }, [slips, search]);
  const pg = usePagination(filtered, 25, search);

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };
  type RunData = { run: PayrollRun | null; slips: PayrollSlip[] };
  // Optimistic action: the screen changes at once, the request runs once, then payroll data is refetched once.
  // If the server refuses, the previous state is put back.
  const act = async (fn: () => Promise<unknown>, okText?: string, optimistic?: (d: RunData) => RunData) => {
    const previous = queryClient.getQueryData<RunData>(key);
    try {
      setBusy(true);
      if (optimistic && previous) {
        await queryClient.cancelQueries({ queryKey: key });
        queryClient.setQueryData<RunData>(key, optimistic(previous));
      }
      const r = (await fn()) as { message?: string } | undefined;
      notify("ok", r?.message || okText || "Done.");
    } catch (err) {
      if (previous) queryClient.setQueryData(key, previous);
      notify("err", parseApiError(err));
    } finally {
      setBusy(false);
      queryClient.invalidateQueries({ queryKey: ["payroll"] });
    }
  };
  const withStatus =
    (status: PayrollRun["status"]) =>
    (d: RunData): RunData => ({
      run: d.run ? { ...d.run, status } : d.run,
      slips: d.slips.map((x) => ({ ...x, status })),
    });

  const periodLabel = `${MONTHS[month - 1]} ${year}`;

  const generate = async () => {
    const ok = await confirm({
      title: run ? `Re-calculate payroll for ${periodLabel}?` : `Generate payroll for ${periodLabel}?`,
      message: run
        ? "Attendance, salary and adjustments will be read again. Manual changes you made on payslips are kept."
        : "Salary of every active employee with a salary setup will be calculated from attendance.",
      confirmText: run ? "Re-calculate" : "Generate",
      tone: "info",
    });
    if (!ok) return;
    try {
      setBusy(true);
      const r = await PayrollService.generate(year, month);
      setMissing(r.missingSalary || []);
      await queryClient.invalidateQueries({ queryKey: ["payroll"] });
      notify("ok", r.monthIncomplete ? `${r.message} Note: the month is not finished yet; re-calculate after month end.` : r.message);
    } catch (err) {
      notify("err", parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleOt = async (slip: PayrollSlip) => {
    const next = !slip.otApproved;
    const ok = await confirm({
      title: next ? "Approve overtime?" : "Remove overtime approval?",
      message: `${slip.user.fullName}: ${(slip.breakdown.used.otMinutes / 60).toFixed(2)} h = ${money(slip.breakdown.numbers.otAmountCalculated)}`,
      tone: next ? "success" : "warning",
      confirmText: next ? "Approve OT" : "Remove",
    });
    if (!ok) return;
    await act(() => PayrollService.updateSlip(slip.id, { otApproved: next }), next ? "Overtime approved." : "Overtime removed.", (d) => ({
      ...d,
      slips: d.slips.map((x) => (x.id === slip.id ? { ...x, otApproved: next } : x)),
    }));
  };

  const exportSalarySheet = async (bankOnly: boolean) => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(bankOnly ? "Bank Sheet" : "Salary Sheet");
    const title = `${org?.name || "Organization"} — ${bankOnly ? "Bank / MFS Sheet" : "Salary Sheet"} — ${periodLabel}`;
    ws.addRow([title]).font = { bold: true, size: 13 };
    ws.addRow([]);
    const header = bankOnly
      ? ["SL", "Employee ID", "Name", "Department", "Payment", "Bank / MFS", "Account No", "Net Payable"]
      : ["SL", "Employee ID", "Name", "Department", "Designation", "Gross", "Earned Gross", "Working Days", "Present", "Absent", "Paid Leave", "Unpaid Leave", "Late (rule)", "Late Ded. Days", "Absent Ded.", "Unpaid Ded.", "Late Ded.", "OT Hours", "OT Amount", "Other Earnings", "Loan", "PF", "Tax", "Other Ded.", "Total Earnings", "Total Deductions", "Net Payable"];
    const h = ws.addRow(header);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C2F45" } }));
    const list = bankOnly ? slips.filter((s) => s.breakdown.structure.paymentMode !== "CASH") : slips;
    list.forEach((s, i) => {
      const b = s.breakdown;
      const n = b.numbers;
      ws.addRow(
        bankOnly
          ? [i + 1, s.user.employeeId, s.user.fullName, s.user.department?.name || "", b.structure.paymentMode, b.structure.bankName || "", b.structure.bankAccountNo || "", Number(s.netPayable)]
          : [i + 1, s.user.employeeId, s.user.fullName, s.user.department?.name || "", s.user.designation?.name || "", n.gross, n.earnedGross, b.attendance.workingDaysInMonth, b.attendance.presentDays, b.used.absentDays, b.attendance.paidLeaveDays, b.used.unpaidLeaveDays, b.used.payrollLateDays, b.used.lateDeductionDays, n.absentDeduction, n.unpaidLeaveDeduction, n.lateDeduction, Number((b.used.otMinutes / 60).toFixed(2)), n.otAmount, n.adjEarnings + n.offDayAllowance, n.loanDeduction, n.pfDeduction, n.taxDeduction, n.adjDeductions, n.totalEarnings, n.totalDeductions, Number(s.netPayable)]
      );
    });
    const total = list.reduce((s, x) => s + Number(x.netPayable), 0);
    const t = ws.addRow(bankOnly ? ["", "", "TOTAL", "", "", "", "", total] : [...Array(header.length - 2).fill(""), "TOTAL", total]);
    t.font = { bold: true };
    ws.columns.forEach((c) => (c.width = 14));
    ws.getColumn(3).width = 26;
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bankOnly ? "Bank_Sheet" : "Salary_Sheet"}_${year}-${String(month).padStart(2, "0")}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pdfInput = (s: PayrollSlip) => ({
    organizationName: org?.name || "Organization",
    organizationAddress: org?.address,
    year,
    month,
    status: s.status,
    employee: { fullName: s.user.fullName, employeeId: s.user.employeeId, department: s.user.department?.name, designation: s.user.designation?.name },
    netPayable: Number(s.netPayable),
    breakdown: s.breakdown,
  });

  if (!access.canView) {
    return <div className="p-10 text-center text-sm text-slate-500">You do not have permission to view payroll.</div>;
  }

  const t = run?.totals;
  const otPending = slips.filter((s) => s.breakdown.overtime.requiresApproval && s.breakdown.overtime.eligible && !s.otApproved && s.breakdown.numbers.otAmountCalculated > 0);

  return (
    <div className="space-y-4 w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-700" /> Payroll
          </h1>
          <p className="text-xs text-slate-500">Monthly salary from attendance, late, leave, overtime, loans and adjustments.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={month}
            onChange={(e) => setPeriod({ year, month: Number(e.target.value) })}
            className="h-9 px-2 rounded-md border border-slate-300 bg-white text-xs font-semibold"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setPeriod({ year: Number(e.target.value), month })}
            className="h-9 px-2 rounded-md border border-slate-300 bg-white text-xs font-semibold"
          >
            {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 4 + i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <Link href="/admin/payroll/salaries" className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5 hover:bg-slate-50">
            <Users className="w-3.5 h-3.5" /> Salary Setup
          </Link>
          <Link href="/admin/payroll/adjustments" className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5 hover:bg-slate-50">
            <Banknote className="w-3.5 h-3.5" /> Bonus & Adjustments
          </Link>
          <Link href="/admin/payroll/settings" className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5 hover:bg-slate-50">
            <Settings2 className="w-3.5 h-3.5" /> Rules
          </Link>
        </div>
      </div>

      {toast && (
        <div className={`p-3 rounded-md border text-xs font-medium flex items-start justify-between gap-2 ${toast.type === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-700"}`}>
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Status + actions */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">{periodLabel}</p>
            <p className="text-[11px] text-slate-500">
              {run ? (
                <>
                  Status:{" "}
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${STATUS_STYLE[run.status]}`}>{run.status}</span>
                  {run.generatedAt && <> · Calculated {new Date(run.generatedAt).toLocaleString("en-GB")}</>}
                </>
              ) : (
                "Not generated yet"
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {access.canManage && (!run || isDraft) && (
            <button disabled={busy} onClick={generate} className="h-9 px-3 rounded-md bg-navy-700 hover:bg-navy-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} /> {run ? "Re-calculate" : "Generate Payroll"}
            </button>
          )}
          {access.canApprove && isDraft && otPending.length > 0 && (
            <button
              disabled={busy}
              onClick={async () => {
                if (await confirm({ title: `Approve overtime for ${otPending.length} employee(s)?`, tone: "success", confirmText: "Approve all OT" }))
                  act(() => PayrollService.approveOvertime(run!.id, true), "All overtime approved.", (d) => ({
                    ...d,
                    slips: d.slips.map((x) => (otPending.some((p) => p.id === x.id) ? { ...x, otApproved: true } : x)),
                  }));
              }}
              className="h-9 px-3 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold disabled:opacity-50"
            >
              Approve all OT ({otPending.length})
            </button>
          )}
          {access.canApprove && isDraft && slips.length > 0 && (
            <button
              disabled={busy}
              onClick={async () => {
                if (
                  await confirm({
                    title: `Approve payroll for ${periodLabel}?`,
                    message: "Payslips become visible to employees and can no longer be edited (unless you revert to draft).",
                    tone: "success",
                    confirmText: "Approve",
                  })
                )
                  act(() => PayrollService.approve(run!.id), undefined, withStatus("APPROVED"));
              }}
              className="h-9 px-3 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
            </button>
          )}
          {access.canApprove && run?.status === "APPROVED" && (
            <>
              <button
                disabled={busy}
                onClick={async () => {
                  if (await confirm({ title: "Move payroll back to draft?", message: "Employees will no longer see these payslips until approved again.", tone: "warning", confirmText: "Revert to draft" }))
                    act(() => PayrollService.revert(run!.id), undefined, withStatus("DRAFT"));
                }}
                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Revert
              </button>
              <button
                disabled={busy}
                onClick={async () => {
                  if (
                    await confirm({
                      title: "Mark salary as disbursed?",
                      message: "This is final. Loan installments in these payslips will be posted to the loans. It cannot be undone.",
                      tone: "danger",
                      confirmText: "Yes, disbursed",
                    })
                  )
                    act(() => PayrollService.disburse(run!.id), undefined, withStatus("DISBURSED"));
                }}
                className="h-9 px-3 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" /> Mark Disbursed
              </button>
            </>
          )}
          {slips.length > 0 && (
            <>
              <button onClick={() => exportSalarySheet(false)} className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Salary Sheet
              </button>
              <button onClick={() => exportSalarySheet(true)} className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-navy-700" /> Bank Sheet
              </button>
              <button
                onClick={() => downloadAllPayslipsPdf(slips.map(pdfInput), `Payslips_${year}-${String(month).padStart(2, "0")}.pdf`)}
                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-rose-600" /> All Payslips
              </button>
            </>
          )}
        </div>
      </div>

      {missing.length > 0 && (
        <div className="p-3 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-900">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> {missing.length} employee(s) skipped because salary is not set:
          </p>
          <p className="mt-1">{missing.map((m) => `${m.fullName} (${m.employeeId})`).join(", ")}</p>
          <Link href="/admin/payroll/salaries" className="inline-block mt-1 font-bold underline">
            Set salaries
          </Link>
        </div>
      )}

      {/* Totals */}
      {t && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            ["Employees", String(t.employees)],
            ["Total earnings", money(t.totalEarnings)],
            ["Total deductions", money(t.totalDeductions)],
            ["Overtime (approved)", money(t.totalOvertime)],
            ["Net payable", money(t.netPayable)],
          ].map(([k, v], i) => (
            <div key={k} className={`bg-white border rounded-lg p-3 ${i === 4 ? "border-emerald-300 col-span-2 md:col-span-1" : "border-slate-200"}`}>
              <p className="text-[11px] text-slate-500">{k}</p>
              <p className={`text-lg font-bold ${i === 4 ? "text-emerald-700" : "text-slate-900"}`}>{v}</p>
            </div>
          ))}
        </div>
      )}

      {/* Rules hint */}
      {settings && (
        <p className="text-[11px] text-slate-500">
          Rules: late counts after shift grace + {settings.lateExtraGraceMins} min ·{" "}
          {settings.lateDaysPerDeduction > 0 ? `every ${settings.lateDaysPerDeduction} late = 1 day ${settings.lateDeductionBase.toLowerCase()} deducted` : "no late deduction"} · absent per day ={" "}
          {settings.absentDeductionBase.toLowerCase()} / {settings.existingEmployeeDivisor === "WORKING_DAYS" ? "working days" : settings.existingEmployeeDivisor === "CALENDAR_DAYS" ? "calendar days" : "30"} (new joiner: {settings.newJoinerDivisor === "CALENDAR_DAYS" ? "calendar days" : "working days"}) · OT ={" "}
          {settings.overtimeRateBase.toLowerCase()}/{settings.overtimeHourDivisor} × {settings.overtimeMultiplier}
          {settings.overtimeRequiresApproval ? " (needs approval)" : ""}
        </p>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-3 border-b border-slate-100 flex items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee, ID, department"
              className="w-full h-8 pl-8 pr-2 rounded-md border border-slate-200 text-xs"
            />
          </div>
          <button onClick={() => refetch()} className="h-8 w-8 rounded-md border border-slate-200 flex items-center justify-center" title="Refresh">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr className="text-left">
                <th className="px-3 py-2.5 font-semibold">Employee</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gross</th>
                <th className="px-3 py-2.5 font-semibold text-center">Present / Work</th>
                <th className="px-3 py-2.5 font-semibold text-center">Absent</th>
                <th className="px-3 py-2.5 font-semibold text-center">Late → Ded. days</th>
                <th className="px-3 py-2.5 font-semibold text-right">Deductions</th>
                <th className="px-3 py-2.5 font-semibold text-right">Overtime</th>
                <th className="px-3 py-2.5 font-semibold text-right">+ / − Adj.</th>
                <th className="px-3 py-2.5 font-semibold text-right">Net Payable</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-slate-400">
                    {run ? "No payslips match." : `Payroll for ${periodLabel} has not been generated yet.`}
                  </td>
                </tr>
              ) : (
                pg.pageItems.map((s) => {
                  const b = s.breakdown;
                  const n = b.numbers;
                  const ov = s.overrides || {};
                  const hasOverride = ["absentDays", "lateDeductionDays", "unpaidLeaveDays", "otHours", "offDayDutyDays", "skipLoan"].some((k) => (ov as Record<string, unknown>)[k] != null);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{s.user.fullName}</p>
                        <p className="text-[10px] text-slate-500 font-mono">
                          {s.user.employeeId} · {s.user.department?.name || "-"}
                          {b.joinedThisMonth && <span className="ml-1 px-1 rounded bg-sky-50 text-sky-700 font-sans font-semibold">New joiner</span>}
                          {hasOverride && <span className="ml-1 px-1 rounded bg-amber-50 text-amber-700 font-sans font-semibold">Edited</span>}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {money(n.gross)}
                        {b.joinedThisMonth && <p className="text-[10px] text-slate-500">earned {money(n.earnedGross)}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {b.attendance.presentDays} / {b.attendance.eligibleWorkingDays}
                      </td>
                      <td className="px-3 py-2.5 text-center">{b.used.absentDays}</td>
                      <td className="px-3 py-2.5 text-center">
                        {b.used.payrollLateDays} → <span className="font-semibold">{b.used.lateDeductionDays}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-rose-700">{money(n.totalDeductions)}</td>
                      <td className="px-3 py-2.5 text-right">
                        {b.overtime.eligible && n.otAmountCalculated > 0 ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <span className={s.otApproved ? "text-emerald-700 font-semibold" : "text-slate-400 line-through"}>{money(n.otAmountCalculated)}</span>
                            {b.overtime.requiresApproval && (
                              <button
                                disabled={!isDraft || !access.canApprove || busy}
                                onClick={() => toggleOt(s)}
                                title={s.otApproved ? "Approved — click to remove" : "Not approved — click to approve"}
                                className={`w-8 h-4 rounded-full relative transition disabled:opacity-50 ${s.otApproved ? "bg-emerald-500" : "bg-slate-300"}`}
                              >
                                <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${s.otApproved ? "left-[18px]" : "left-0.5"}`} />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                        {b.used.otMinutes > 0 && <p className="text-[10px] text-slate-500">{(b.used.otMinutes / 60).toFixed(2)} h</p>}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {n.adjEarnings + n.offDayAllowance > 0 && <p className="text-emerald-700">+{money(n.adjEarnings + n.offDayAllowance)}</p>}
                        {n.adjDeductions + n.loanDeduction > 0 && <p className="text-rose-700">−{money(n.adjDeductions + n.loanDeduction)}</p>}
                        {n.adjEarnings + n.offDayAllowance + n.adjDeductions + n.loanDeduction === 0 && <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900">{money(s.netPayable)}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button onClick={() => setEditing(s)} className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 mr-1" title={isDraft ? "Details / edit" : "Details"}>
                          <Pencil className="w-3.5 h-3.5 text-slate-600" />
                        </button>
                        <button onClick={() => downloadPayslipPdf(pdfInput(s))} className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100" title="Payslip PDF">
                          <Download className="w-3.5 h-3.5 text-slate-600" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onPageChange={pg.setPage} />
      </div>

      {editing && (
        <SlipEditor
          slip={slips.find((s) => s.id === editing.id) || editing}
          editable={isDraft && access.canManage}
          onClose={() => setEditing(null)}
          onSaved={async (msg) => {
            await queryClient.invalidateQueries({ queryKey: ["payroll"] });
            notify("ok", msg);
          }}
        />
      )}
    </div>
  );
}

function SlipEditor({ slip, editable, onClose, onSaved }: { slip: PayrollSlip; editable: boolean; onClose: () => void; onSaved: (msg: string) => void }) {
  const confirm = useConfirm();
  const b = slip.breakdown;
  const n = b.numbers;
  const ov = (slip.overrides || {}) as SlipOverrides;
  const auto = {
    absentDays: b.attendance.absentDays,
    lateDeductionDays: b.used.autoLateDeductionDays,
    unpaidLeaveDays: b.attendance.unpaidLeaveDays,
    otHours: Number((b.attendance.overtimeMinutes / 60).toFixed(2)),
    offDayDutyDays: b.attendance.offDayDutyDays,
  };
  const [form, setForm] = useState({
    absentDays: ov.absentDays != null ? String(ov.absentDays) : "",
    lateDeductionDays: ov.lateDeductionDays != null ? String(ov.lateDeductionDays) : "",
    unpaidLeaveDays: ov.unpaidLeaveDays != null ? String(ov.unpaidLeaveDays) : "",
    otHours: ov.otHours != null ? String(ov.otHours) : "",
    offDayDutyDays: ov.offDayDutyDays != null ? String(ov.offDayDutyDays) : "",
    skipLoan: Boolean(ov.skipLoan),
    note: ov.note || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = rowsFromBreakdown(b);

  const save = async () => {
    const ok = await confirm({ title: "Save changes and re-calculate this payslip?", tone: "info", confirmText: "Save" });
    if (!ok) return;
    try {
      setSaving(true);
      setError(null);
      const body: Record<string, unknown> = { skipLoan: form.skipLoan, note: form.note };
      (["absentDays", "lateDeductionDays", "unpaidLeaveDays", "otHours", "offDayDutyDays"] as const).forEach((k) => (body[k] = form[k] === "" ? null : Number(form[k])));
      await PayrollService.updateSlip(slip.id, body);
      onSaved("Payslip updated.");
      onClose();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof typeof auto, label: string, hint: string) => (
    <div>
      <label className="text-[11px] font-semibold text-slate-700">{label}</label>
      <div className="flex items-center gap-1.5 mt-0.5">
        <input
          type="number"
          step="0.5"
          min={0}
          disabled={!editable}
          value={form[key]}
          placeholder={`Auto: ${auto[key]}`}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          className={`w-full h-8 px-2 rounded-md border text-xs ${form[key] !== "" ? "border-amber-400 bg-amber-50/50" : "border-slate-200"}`}
        />
        {editable && form[key] !== "" && (
          <button onClick={() => setForm({ ...form, [key]: "" })} className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 whitespace-nowrap" title="Use automatic value">
            Auto
          </button>
        )}
      </div>
      <p className="text-[10px] text-slate-400 mt-0.5">{hint}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex justify-end" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-lg h-full bg-white shadow-2xl overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-100 px-5 py-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{slip.user.fullName}</h3>
            <p className="text-[11px] text-slate-500">
              {slip.user.employeeId} · {MONTHS[slip.month - 1]} {slip.year} · {slip.status}
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Earnings", money(n.totalEarnings), "text-slate-900"],
              ["Deductions", money(n.totalDeductions), "text-rose-700"],
              ["Net", money(slip.netPayable), "text-emerald-700"],
            ].map(([k, v, c]) => (
              <div key={k} className="rounded-md border border-slate-200 p-2.5">
                <p className="text-[10px] text-slate-500">{k}</p>
                <p className={`text-sm font-bold ${c}`}>{v}</p>
              </div>
            ))}
          </div>

          <div>
            <p className="font-bold text-slate-800 mb-1.5">Attendance (from system)</p>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              {[
                ["Working days", b.attendance.workingDaysInMonth],
                ["Eligible days", `${b.attendance.eligibleWorkingDays}${b.joinedThisMonth ? " (joined)" : ""}`],
                ["Present", b.attendance.presentDays],
                ["Absent", b.attendance.absentDays],
                ["Leave paid/unpaid", `${b.attendance.paidLeaveDays}/${b.attendance.unpaidLeaveDays}`],
                ["Late (grace)", `${b.attendance.lateDays} (${b.attendance.shiftGraceMins}m)`],
                ["Late (salary)", `${b.attendance.payrollLateDays} (${b.attendance.payrollGraceMins}m)`],
                ["Off-day duty", b.attendance.offDayDutyDays],
                ["Overtime", `${(b.attendance.overtimeMinutes / 60).toFixed(2)} h`],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded bg-slate-50 px-2 py-1.5">
                  <span className="text-slate-500">{k}</span>
                  <p className="font-semibold text-slate-900">{v}</p>
                </div>
              ))}
            </div>
            {b.attendance.futureDays > 0 && <p className="mt-1 text-[10px] text-amber-700">{b.attendance.futureDays} day(s) of this month are still upcoming.</p>}
          </div>

          <div>
            <p className="font-bold text-slate-800 mb-1">Manual adjustment {editable ? "" : "(locked)"}</p>
            <p className="text-[10px] text-slate-500 mb-2">Leave a box empty to use the automatic value. Changed boxes are highlighted.</p>
            <div className="grid grid-cols-2 gap-3">
              {field("absentDays", "Absent days to deduct", `${money(b.rates.absentPerDay)} per day (÷ ${b.rates.divisor} ${b.rates.divisorLabel})`)}
              {field("lateDeductionDays", "Late deduction days", `Auto ${b.used.autoLateDeductionDays} · ${money(b.rates.latePerDay)} per day`)}
              {field("unpaidLeaveDays", "Unpaid leave days", `${money(b.rates.absentPerDay)} per day`)}
              {field("otHours", "Overtime hours", `${money(b.rates.otHourly)} per hour${b.overtime.eligible ? "" : " (not OT eligible)"}`)}
              {field("offDayDutyDays", "Off-day duty days", b.rates.offDayRate ? `${money(b.rates.offDayRate)} per day` : "Allowance off in rules")}
              <div className="flex items-end pb-5">
                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                  <input type="checkbox" disabled={!editable || b.loans.length === 0} checked={form.skipLoan} onChange={(e) => setForm({ ...form, skipLoan: e.target.checked })} />
                  Skip loan installment this month
                </label>
              </div>
            </div>
            <textarea
              disabled={!editable}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Reason for the change (kept with the payslip)"
              rows={2}
              className="mt-2 w-full p-2 rounded-md border border-slate-200 text-xs"
            />
            {error && <p className="mt-1 text-rose-600">{error}</p>}
            {editable && (
              <button disabled={saving} onClick={save} className="mt-2 w-full h-9 rounded-md bg-navy-700 hover:bg-navy-800 text-white font-bold disabled:opacity-50">
                {saving ? "Saving..." : "Save & Re-calculate"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="font-bold text-emerald-800 mb-1">Earnings</p>
              {rows.earnings.map(([k, v]) => (
                <div key={k} className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">{k}</span>
                  <span className="font-semibold">{money(v)}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="font-bold text-rose-700 mb-1">Deductions</p>
              {rows.deductions.length === 0 && <p className="text-slate-400">None</p>}
              {rows.deductions.map(([k, v]) => (
                <div key={k} className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">{k}</span>
                  <span className="font-semibold">{money(v)}</span>
                </div>
              ))}
            </div>
          </div>
          {b.overtime.requiresApproval && b.overtime.eligible && n.otAmountCalculated > 0 && !b.overtime.approved && (
            <p className="text-[11px] text-amber-700">Overtime {money(n.otAmountCalculated)} is not included until approved (toggle in the table).</p>
          )}
        </div>
      </div>
    </div>
  );
}
