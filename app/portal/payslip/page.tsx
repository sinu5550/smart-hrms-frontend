'use client';

import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { CalendarDays, CheckCircle2, Clock, Download, HandCoins, TrendingDown, TrendingUp } from "lucide-react";
import { MONTHS, PayrollService, categoryLabel, money, type MySlip } from "@/services/payroll.service";
import { downloadPayslipPdf } from "@/lib/payslipPdf";

function Row({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "plus" | "minus" }) {
  return (
    <div className="flex justify-between py-1.5 border-b border-slate-50 last:border-0">
      <span className="text-slate-600">{label}</span>
      <span className={`font-semibold ${tone === "plus" ? "text-emerald-700" : tone === "minus" ? "text-rose-700" : "text-slate-800"}`}>{value}</span>
    </div>
  );
}

function buildRows(s: MySlip) {
  const earnings: Array<[string, number]> = [];
  const deductions: Array<[string, number]> = [];
  if (s.earnings) earnings.push(["Gross salary (earned)", Number(s.earnings.earnedGross || 0)]);
  if (s.overtime) {
    if (s.overtime.amount) earnings.push([`Overtime (${(s.overtime.minutes / 60).toFixed(2)} h)`, Number(s.overtime.amount)]);
    if (s.overtime.offDayAllowance) earnings.push(["Off-day / holiday duty", Number(s.overtime.offDayAllowance)]);
  }
  if (s.adjustments) {
    s.adjustments.forEach((a) => (a.kind === "EARNING" ? earnings : deductions).push([a.title || categoryLabel(a.category), Number(a.amount)]));
  }
  if (s.deductions) {
    const d = s.deductions;
    (
      [
        ["Absent", d.absent],
        ["Unpaid leave", d.unpaidLeave],
        ["Late", d.late],
        ["Loan installment", d.loan],
        ["Provident fund", d.pf],
        ["Income tax", d.tax],
      ] as Array<[string, number]>
    ).forEach(([l, v]) => Number(v) > 0 && deductions.push([l, Number(v)]));
    // other deductions are listed individually only when adjustments are visible
    if (!s.adjustments && Number(d.other) > 0) deductions.push(["Other deductions", Number(d.other)]);
  }
  const attendance: Array<[string, string | number]> = [];
  if (s.attendance) {
    const a = s.attendance;
    attendance.push(["Working days", a.workingDaysInMonth], ["Present", a.presentDays], ["Absent", a.used.absentDays], ["Leave (paid / unpaid)", `${a.paidLeaveDays} / ${a.used.unpaidLeaveDays}`], ["Late (salary rule)", a.used.payrollLateDays]);
  }
  return { earnings, deductions, attendance };
}

export default function PortalPayslipPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ["payroll", "my-slips"], queryFn: PayrollService.mySlips });
  const slips = useMemo(() => data?.slips || [], [data]);
  const hidden = Boolean(data?.hidden);
  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    // Keep the selection valid when payslips change live (e.g. a month is reverted)
    if (slips.length && !slips.some((s) => s.id === selectedId)) setSelectedId(slips[0].id);
  }, [slips, selectedId]);

  const slip = slips.find((s) => s.id === selectedId) || slips[0];
  const rows = useMemo(() => (slip ? buildRows(slip) : null), [slip]);

  const download = () => {
    if (!slip || !rows) return;
    downloadPayslipPdf({
      organizationName: slip.organization?.name || "Organization",
      organizationAddress: slip.organization?.address,
      year: slip.year,
      month: slip.month,
      status: slip.status,
      employee: slip.employee || { fullName: user?.fullName || "Employee", employeeId: user?.employeeId || "" },
      netPayable: slip.netPayable,
      earnings: rows.earnings,
      deductions: rows.deductions,
      attendance: rows.attendance,
    });
  };

  const showDetails = slip && (slip.view.showBreakdown || slip.view.showDeductions || slip.view.showOvertime || slip.view.showAdjustments);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <HandCoins className="w-5 h-5 text-emerald-600" />
            My Payslip
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">Monthly salary statement.</p>
        </div>
        {slips.length > 0 && (
          <select
            value={slip?.id || ""}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-9 px-3 text-[13px] font-medium rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          >
            {slips.map((s) => (
              <option key={s.id} value={s.id}>
                {MONTHS[s.month - 1].slice(0, 3)} {s.year}
              </option>
            ))}
          </select>
        )}
      </div>

      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-400">Loading...</div>
      ) : !slip ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <HandCoins className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 mt-2">{hidden ? "Payslips are not available" : "No payslip yet"}</p>
          <p className="text-xs text-slate-500 mt-1">
            {hidden ? "Your company does not show payslips in the portal. Please contact HR." : "Your payslip appears here after payroll is approved for the month."}
          </p>
        </div>
      ) : (
        <>
          <div className="hero-panel text-white rounded-xl p-5 shadow-md space-y-3">
            <div className="flex items-center justify-between text-xs text-emerald-200">
              <span className="font-semibold uppercase tracking-wider">
                {MONTHS[slip.month - 1]} {slip.year}
              </span>
              <span className="bg-emerald-500/20 text-emerald-200 font-bold px-2 py-0.5 rounded-full border border-emerald-400/30 flex items-center gap-1 text-[10px]">
                {slip.status === "DISBURSED" ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                {slip.status === "DISBURSED" ? "PAID" : "APPROVED"}
              </span>
            </div>
            <div>
              <p className="text-xs text-emerald-100">Net Salary</p>
              <p className="text-3xl font-bold tracking-tight mt-1">{money(slip.netPayable)}</p>
              {slip.status === "DISBURSED" && slip.disbursedAt && (
                <p className="text-[11px] text-emerald-200/80 mt-1">Paid on {new Date(slip.disbursedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
              )}
            </div>
            {slip.structure && (
              <div className="pt-3 border-t border-emerald-700/60 text-[11px]">
                <span className="text-emerald-300">Monthly gross: </span>
                <span className="font-bold">{money(slip.structure.gross)}</span>
              </div>
            )}
          </div>

          {slip.structure && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm text-xs">
              <p className="font-bold text-slate-800 pb-2 mb-1 border-b border-slate-100">Salary structure</p>
              <Row label="Basic" value={money(slip.structure.basic)} />
              <Row label="House rent" value={money(slip.structure.houseRent)} />
              <Row label="Medical" value={money(slip.structure.medical)} />
              <Row label="Conveyance" value={money(slip.structure.conveyance)} />
              {Number(slip.structure.other) > 0 && <Row label="Other allowance" value={money(slip.structure.other)} />}
            </div>
          )}

          {showDetails && rows && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm text-xs">
                <div className="flex items-center gap-1.5 pb-2 mb-1 border-b border-slate-100 font-bold text-slate-800">
                  <TrendingUp className="w-4 h-4 text-emerald-600" /> Earnings
                </div>
                {rows.earnings.length ? rows.earnings.map(([l, v], i) => <Row key={i} label={l} value={money(v)} tone={i === 0 && slip.earnings ? undefined : "plus"} />) : <p className="text-slate-400 py-2">-</p>}
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm text-xs">
                <div className="flex items-center gap-1.5 pb-2 mb-1 border-b border-slate-100 font-bold text-slate-800">
                  <TrendingDown className="w-4 h-4 text-rose-600" /> Deductions
                </div>
                {rows.deductions.length ? rows.deductions.map(([l, v], i) => <Row key={i} label={l} value={`−${money(v)}`} tone="minus" />) : <p className="text-slate-400 py-2">No deductions</p>}
                {slip.deductions && <Row label="Total deductions" value={money(slip.deductions.total)} />}
              </div>
            </div>
          )}

          {slip.attendance && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm text-xs">
              <div className="flex items-center gap-1.5 pb-2 mb-2 border-b border-slate-100 font-bold text-slate-800">
                <CalendarDays className="w-4 h-4 text-navy-600" /> Attendance used for salary
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {rows?.attendance.map(([l, v]) => (
                  <div key={l} className="rounded-md bg-slate-50 border border-slate-100 p-2 text-center">
                    <p className="text-[10px] text-slate-500">{l}</p>
                    <p className="font-bold text-slate-900">{v}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={download}
            className="w-full py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-xs rounded-lg shadow-sm flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            Download PDF Payslip
          </button>
        </>
      )}
    </div>
  );
}
