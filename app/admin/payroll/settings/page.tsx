"use client";

import { toast } from "@/lib/toast";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { parseApiError } from "@/services/api";
import { PayrollService, type PayrollSettings } from "@/services/payroll.service";
import { payrollAccess } from "@/lib/payrollAccess";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg">
      <div className="px-4 py-3 border-b border-slate-100">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {hint && <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>}
      </div>
      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 p-2.5 rounded-md border border-slate-200 ${disabled ? "opacity-60" : "cursor-pointer hover:bg-slate-50"}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`mt-0.5 w-9 h-5 rounded-full relative shrink-0 transition-colors ${checked ? "bg-emerald-500" : "bg-slate-300"}`}
      >
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </button>
      <span>
        <span className="font-semibold text-slate-800 block">{label}</span>
        {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

export default function PayrollSettingsPage() {
  const { user } = useAuth();
  const access = payrollAccess(user);
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["payroll", "settings"], queryFn: PayrollService.getSettings, enabled: access.canView });
  const [s, setS] = useState<PayrollSettings | null>(null);
  const [saving, setSaving] = useState(false);
  // Feedback is shown as a toast
  const setMsg = (m: { ok: boolean; text: string } | null) => {
    if (!m) return;
    if (m.ok) toast.success(m.text);
    else toast.error(m.text);
  };

  useEffect(() => {
    if (data) setS(data);
  }, [data]);

  if (!access.canView) return <div className="p-10 text-center text-sm text-slate-500">You do not have permission to view payroll.</div>;
  if (!s) return <div className="p-10 text-center text-sm text-slate-400">Loading...</div>;

  const ro = !access.canManage;
  const set = <K extends keyof PayrollSettings>(k: K, v: PayrollSettings[K]) => setS({ ...s, [k]: v });
  const splitTotal = s.salarySplit.basic + s.salarySplit.houseRent + s.salarySplit.medical + s.salarySplit.conveyance;
  const input = "w-full h-8 px-2 rounded-md border border-slate-200 text-xs bg-white disabled:bg-slate-50";
  const label = "text-[11px] font-semibold text-slate-700 block mb-1";
  const help = "text-[10px] text-slate-500 mt-1 block";

  const save = async () => {
    setMsg(null);
    if (Math.abs(splitTotal - 100) > 0.01) return setMsg({ ok: false, text: `Salary split must total 100% (now ${splitTotal}%).` });
    const ok = await confirm({
      title: "Save payroll rules?",
      message: "New rules apply when a DRAFT payroll is generated or re-calculated. Approved / disbursed months are not changed.",
      tone: "info",
      confirmText: "Save rules",
    });
    if (!ok) return;
    try {
      setSaving(true);
      const saved = await PayrollService.saveSettings(s);
      setS(saved);
      queryClient.setQueryData(["payroll", "settings"], saved);
      setMsg({ ok: true, text: "Rules saved." });
    } catch (err) {
      setMsg({ ok: false, text: parseApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const viewKeys: Array<[keyof PayrollSettings["employeeView"], string, string]> = [
    ["showBreakdown", "Salary structure", "Gross, basic, house rent, medical, conveyance"],
    ["showAttendance", "Attendance summary", "Present, absent, leave, late days used for salary"],
    ["showDeductions", "Deduction details", "Absent, late, unpaid leave, loan, PF, tax"],
    ["showOvertime", "Overtime", "OT hours and amount, off-day duty allowance"],
    ["showAdjustments", "Bonus & adjustments", "Festival bonus, arrear, advance, etc."],
  ];

  return (
    <div className="space-y-4 w-full max-w-4xl min-w-0">
      <div className="flex items-end justify-between gap-3">
        <div>
          <Link href="/admin/payroll" className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1">
            <ArrowLeft className="w-3 h-3" /> Payroll
          </Link>
          <h1 className="text-lg font-bold text-slate-900">Payroll Rules</h1>
          <p className="text-xs text-slate-500">Late, absence, overtime and salary rules for the whole organization.</p>
        </div>
        {!ro && (
          <button disabled={saving} onClick={save} className="h-9 px-4 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
            <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save rules"}
          </button>
        )}
      </div>
      

      <Section title="Late deduction" hint="A day counts as late for salary only if check-in is later than shift start + shift grace + the extra payroll grace below.">
        <div>
          <span className={label}>Extra payroll grace (minutes)</span>
          <input type="number" disabled={ro} value={s.lateExtraGraceMins} onChange={(e) => set("lateExtraGraceMins", Number(e.target.value))} className={input} />
          <span className={help}>Example: shift grace 15 + extra 15 → late for salary after 30 minutes.</span>
        </div>
        <div>
          <span className={label}>Late days for 1 day salary cut</span>
          <input type="number" disabled={ro} value={s.lateDaysPerDeduction} onChange={(e) => set("lateDaysPerDeduction", Number(e.target.value))} className={input} />
          <span className={help}>Example: 3 → 3 late days = 1 day, 7 late days = 2 days. 0 = no late deduction.</span>
        </div>
        <div>
          <span className={label}>Late deduction based on</span>
          <select disabled={ro} value={s.lateDeductionBase} onChange={(e) => set("lateDeductionBase", e.target.value as PayrollSettings["lateDeductionBase"])} className={input}>
            <option value="BASIC">Basic salary (BD Labour Act)</option>
            <option value="GROSS">Gross salary</option>
          </select>
        </div>
      </Section>

      <Section title="Absence & daily rate" hint="Calendar days = the real length of each month (28 / 29 / 30 / 31), detected automatically.">
        <div>
          <span className={label}>Daily rate for existing employees</span>
          <select disabled={ro} value={s.existingEmployeeDivisor} onChange={(e) => set("existingEmployeeDivisor", e.target.value as PayrollSettings["existingEmployeeDivisor"])} className={input}>
            <option value="CALENDAR_DAYS">Salary ÷ calendar days of the month</option>
            <option value="WORKING_DAYS">Salary ÷ working days of the month</option>
            <option value="FIXED_30">Salary ÷ 30</option>
          </select>
        </div>
        <div>
          <span className={label}>New joiner (first month)</span>
          <select disabled={ro} value={s.newJoinerDivisor} onChange={(e) => set("newJoinerDivisor", e.target.value as PayrollSettings["newJoinerDivisor"])} className={input}>
            <option value="WORKING_DAYS">Paid for working days from joining ÷ working days of the month</option>
            <option value="CALENDAR_DAYS">Paid for calendar days from joining ÷ calendar days of the month</option>
          </select>
        </div>
        <div>
          <span className={label}>Absent deduction based on</span>
          <select disabled={ro} value={s.absentDeductionBase} onChange={(e) => set("absentDeductionBase", e.target.value as PayrollSettings["absentDeductionBase"])} className={input}>
            <option value="GROSS">Gross salary</option>
            <option value="BASIC">Basic salary</option>
          </select>
        </div>
        <Toggle disabled={ro} checked={s.deductUnpaidLeave} onChange={(v) => set("deductUnpaidLeave", v)} label="Deduct unpaid leave" hint="Approved leave of an unpaid leave type is deducted like an absent day." />
      </Section>

      <Section title="Overtime" hint="Overtime is taken from attendance after shift end (office cutoff respected). Only OT-eligible employees get it.">
        <Toggle disabled={ro} checked={s.overtimeEnabled} onChange={(v) => set("overtimeEnabled", v)} label="Pay overtime" />
        <Toggle
          disabled={ro}
          checked={s.overtimeRequiresApproval}
          onChange={(v) => set("overtimeRequiresApproval", v)}
          label="Overtime needs admin approval"
          hint="OT is paid only after it is switched on for the employee in the payroll run."
        />
        <div>
          <span className={label}>OT rate based on</span>
          <select disabled={ro} value={s.overtimeRateBase} onChange={(e) => set("overtimeRateBase", e.target.value as PayrollSettings["overtimeRateBase"])} className={input}>
            <option value="BASIC">Basic salary (BD Labour Act)</option>
            <option value="GROSS">Gross salary</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className={label}>Multiplier</span>
            <input type="number" step="0.5" disabled={ro} value={s.overtimeMultiplier} onChange={(e) => set("overtimeMultiplier", Number(e.target.value))} className={input} />
          </div>
          <div>
            <span className={label}>Hours per month</span>
            <input type="number" disabled={ro} value={s.overtimeHourDivisor} onChange={(e) => set("overtimeHourDivisor", Number(e.target.value))} className={input} />
          </div>
          <span className={`${help} col-span-2`}>
            OT per hour = {s.overtimeRateBase === "BASIC" ? "basic" : "gross"} ÷ {s.overtimeHourDivisor} × {s.overtimeMultiplier}
          </span>
        </div>
        <div>
          <span className={label}>Off-day / holiday duty allowance</span>
          <select disabled={ro} value={s.offDayDutyAllowance} onChange={(e) => set("offDayDutyAllowance", e.target.value as PayrollSettings["offDayDutyAllowance"])} className={input}>
            <option value="NONE">None</option>
            <option value="ONE_DAY_GROSS">1 day gross salary per duty day</option>
            <option value="ONE_DAY_BASIC">1 day basic salary per duty day</option>
          </select>
        </div>
      </Section>

      <Section title="Salary structure split" hint="Used when salary components are split automatically from gross.">
        <div className="grid grid-cols-4 gap-2 md:col-span-2">
          {(
            [
              ["basic", "Basic %"],
              ["houseRent", "House rent %"],
              ["medical", "Medical %"],
              ["conveyance", "Conveyance %"],
            ] as const
          ).map(([k, l]) => (
            <div key={k}>
              <span className={label}>{l}</span>
              <input type="number" disabled={ro} value={s.salarySplit[k]} onChange={(e) => set("salarySplit", { ...s.salarySplit, [k]: Number(e.target.value) })} className={input} />
            </div>
          ))}
          <p className={`col-span-4 text-[11px] ${Math.abs(splitTotal - 100) > 0.01 ? "text-rose-600 font-semibold" : "text-slate-500"}`}>Total: {splitTotal}% (must be 100%)</p>
        </div>
        <Toggle disabled={ro} checked={s.roundNetPay} onChange={(v) => set("roundNetPay", v)} label="Round net pay to whole taka" />
      </Section>

      <Section title="What employees can see in their portal" hint="By default employees see only their net salary. Switch on the parts you want to show.">
        <Toggle
          disabled={ro}
          checked={s.employeeView.showPayslips !== false}
          onChange={(v) => set("employeeView", { ...s.employeeView, showPayslips: v })}
          label="Show payslips to employees"
          hint="Off = employees cannot see any payslip or salary in their portal."
        />
        {viewKeys.map(([k, l, h]) => (
          <Toggle key={k} disabled={ro || s.employeeView.showPayslips === false} checked={Boolean(s.employeeView[k])} onChange={(v) => set("employeeView", { ...s.employeeView, [k]: v })} label={l} hint={h} />
        ))}
      </Section>
    </div>
  );
}
