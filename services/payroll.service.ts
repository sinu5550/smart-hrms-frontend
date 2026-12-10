import { apiClient } from "@/services/api";

export type Basis = "BASIC" | "GROSS";

export interface PayrollSettings {
  lateExtraGraceMins: number;
  lateDaysPerDeduction: number;
  lateDeductionBase: Basis;
  absentDeductionBase: Basis;
  existingEmployeeDivisor: "WORKING_DAYS" | "CALENDAR_DAYS" | "FIXED_30";
  newJoinerDivisor: "WORKING_DAYS" | "CALENDAR_DAYS";
  deductUnpaidLeave: boolean;
  overtimeEnabled: boolean;
  overtimeRequiresApproval: boolean;
  overtimeRateBase: Basis;
  overtimeMultiplier: number;
  overtimeHourDivisor: number;
  offDayDutyAllowance: "NONE" | "ONE_DAY_GROSS" | "ONE_DAY_BASIC";
  salarySplit: { basic: number; houseRent: number; medical: number; conveyance: number };
  roundNetPay: boolean;
  employeeView: {
    showPayslips?: boolean;
    showBreakdown: boolean;
    showAttendance: boolean;
    showDeductions: boolean;
    showOvertime: boolean;
    showAdjustments: boolean;
  };
}

export interface SalaryStructure {
  id: string;
  userId: string;
  grossSalary: string | number;
  baseSalary: string | number;
  houseRent: string | number;
  medicalAllow: string | number;
  conveyance: string | number;
  otherAllowance: string | number;
  paymentMode: "CASH" | "BANK" | "MFS";
  bankName?: string | null;
  bankAccountNo?: string | null;
  otEligible: boolean;
  taxMonthly: string | number;
  pfPercent: string | number;
  updatedAt: string;
}

export interface SalaryRow {
  id: string;
  employeeId: string;
  fullName: string;
  status: string;
  joiningDate?: string | null;
  avatarUrl?: string | null;
  department?: { id: string; name: string } | null;
  designation?: { name: string } | null;
  salary: SalaryStructure | null;
}

export interface SalaryHistoryRow {
  id: string;
  effectiveFrom: string;
  grossSalary: string | number;
  baseSalary: string | number;
  changeType: "SETUP" | "INCREMENT" | "CORRECTION";
  note?: string | null;
  createdAt: string;
}

export interface PayrollAdjustment {
  id: string;
  userId: string;
  year: number;
  month: number;
  kind: "EARNING" | "DEDUCTION";
  category: string;
  title?: string | null;
  amount: string | number;
  note?: string | null;
  createdAt: string;
  user?: { id: string; fullName: string; employeeId: string; department?: { name: string } | null };
}

export interface PayrollRun {
  id: string;
  year: number;
  month: number;
  status: "DRAFT" | "APPROVED" | "DISBURSED";
  totals?: { employees: number; totalEarnings: number; totalDeductions: number; totalOvertime: number; netPayable: number } | null;
  generatedAt?: string | null;
  approvedAt?: string | null;
  disbursedAt?: string | null;
}

export interface SlipNumbers {
  gross: number;
  basic: number;
  earnedGross: number;
  absentDeduction: number;
  unpaidLeaveDeduction: number;
  lateDeduction: number;
  otAmount: number;
  otAmountCalculated: number;
  offDayAllowance: number;
  adjEarnings: number;
  adjDeductions: number;
  loanDeduction: number;
  pfDeduction: number;
  taxDeduction: number;
  totalEarnings: number;
  totalDeductions: number;
  netPayable: number;
}

export interface SlipBreakdown {
  numbers: SlipNumbers;
  structure: { gross: number; basic: number; houseRent: number; medical: number; conveyance: number; other: number; paymentMode: string; bankName?: string | null; bankAccountNo?: string | null };
  attendance: {
    calendarDays: number;
    workingDaysInMonth: number;
    eligibleCalendarDays: number;
    eligibleWorkingDays: number;
    presentDays: number;
    absentDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    offDays: number;
    holidays: number;
    lateDays: number;
    payrollLateDays: number;
    offDayDutyDays: number;
    overtimeMinutes: number;
    futureDays: number;
    shiftGraceMins: number;
    payrollGraceMins: number;
  };
  joinedThisMonth: boolean;
  earnedDays?: number | null;
  earnedOf?: number | null;
  used: { absentDays: number; unpaidLeaveDays: number; payrollLateDays: number; autoLateDeductionDays: number; lateDeductionDays: number; otMinutes: number; offDayDutyDays: number };
  rates: { divisor: number; divisorLabel: string; absentPerDay: number; latePerDay: number; otHourly: number; offDayRate: number };
  overtime: { eligible: boolean; approved: boolean; requiresApproval: boolean };
  adjustments: Array<{ id: string; kind: string; category: string; title?: string | null; amount: number; note?: string | null }>;
  loans: Array<{ loanId: string; amount: number }>;
  overrides: SlipOverrides;
}

export interface SlipOverrides {
  absentDays?: number;
  lateDeductionDays?: number;
  unpaidLeaveDays?: number;
  otHours?: number;
  offDayDutyDays?: number;
  otApproved?: boolean;
  skipLoan?: boolean;
  note?: string;
}

export interface PayrollSlip {
  id: string;
  userId: string;
  year: number;
  month: number;
  status: "DRAFT" | "APPROVED" | "DISBURSED";
  netPayable: string | number;
  totalEarnings: string | number;
  totalDeductions: string | number;
  otAmount: string | number;
  otApproved: boolean;
  breakdown: SlipBreakdown;
  overrides: SlipOverrides | null;
  user: { id: string; fullName: string; employeeId: string; avatarUrl?: string | null; department?: { name: string } | null; designation?: { name: string } | null };
}

export interface MySlip {
  id: string;
  year: number;
  month: number;
  status: string;
  disbursedAt?: string | null;
  netPayable: number;
  view: PayrollSettings["employeeView"];
  employee?: { fullName: string; employeeId: string; department?: string | null; designation?: string | null } | null;
  organization?: { name: string; address?: string | null } | null;
  structure?: SlipBreakdown["structure"] | null;
  earnings?: { earnedGross: number; totalEarnings: number };
  attendance?: (SlipBreakdown["attendance"] & { used: SlipBreakdown["used"] }) | null;
  deductions?: { absent: number; unpaidLeave: number; late: number; loan: number; pf: number; tax: number; other: number; total: number };
  overtime?: { minutes: number; amount: number; offDayAllowance: number };
  adjustments?: SlipBreakdown["adjustments"];
}

export const ADJUSTMENT_CATEGORIES: Array<{ value: string; label: string; kind: "EARNING" | "DEDUCTION" }> = [
  { value: "FESTIVAL_BONUS", label: "Festival Bonus", kind: "EARNING" },
  { value: "ATTENDANCE_BONUS", label: "Attendance Bonus", kind: "EARNING" },
  { value: "ARREAR", label: "Arrear", kind: "EARNING" },
  { value: "OT_HOLIDAY", label: "OT / Holiday Allowance", kind: "EARNING" },
  { value: "TIFFIN", label: "Tiffin Bill", kind: "EARNING" },
  { value: "TA_DA", label: "TA / DA", kind: "EARNING" },
  { value: "OTHER_ALLOWANCE", label: "Other Allowance", kind: "EARNING" },
  { value: "ADVANCE", label: "Salary Advance (recovery)", kind: "DEDUCTION" },
  { value: "INCOME_TAX", label: "Income Tax (one-off)", kind: "DEDUCTION" },
  { value: "OTHER_DEDUCTION", label: "Other Deduction", kind: "DEDUCTION" },
];

export const categoryLabel = (c: string) => ADJUSTMENT_CATEGORIES.find((x) => x.value === c)?.label || c;
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const money = (v: unknown) =>
  `৳${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const PayrollService = {
  getSettings: async () => (await apiClient.get<PayrollSettings>("/payroll/settings")).data,
  saveSettings: async (s: Partial<PayrollSettings>) => (await apiClient.put<PayrollSettings>("/payroll/settings", s)).data,

  getSalaries: async () => (await apiClient.get<SalaryRow[]>("/payroll/salaries")).data,
  getSalaryHistory: async (userId: string) => (await apiClient.get<SalaryHistoryRow[]>(`/payroll/salaries/${userId}/history`)).data,
  saveSalary: async (userId: string, body: Record<string, unknown>) => (await apiClient.put<SalaryStructure>(`/payroll/salaries/${userId}`, body)).data,

  getAdjustments: async (year: number, month: number) =>
    (await apiClient.get<PayrollAdjustment[]>("/payroll/adjustments", { params: { year, month } })).data,
  addAdjustment: async (body: Record<string, unknown>) => (await apiClient.post<PayrollAdjustment>("/payroll/adjustments", body)).data,
  deleteAdjustment: async (id: string) => (await apiClient.delete(`/payroll/adjustments/${id}`)).data,
  bulkBonus: async (body: Record<string, unknown>) =>
    (await apiClient.post<{ created: number; skippedService: number; skippedNoSalary: number; alreadyHad: number }>("/payroll/bonus/bulk", body)).data,

  getRuns: async () => (await apiClient.get<PayrollRun[]>("/payroll/runs")).data,
  getRun: async (year: number, month: number) =>
    (await apiClient.get<{ run: PayrollRun | null; slips: PayrollSlip[] }>(`/payroll/runs/${year}/${month}`)).data,
  generate: async (year: number, month: number) =>
    (await apiClient.post<{ message: string; missingSalary: Array<{ id: string; employeeId: string; fullName: string }>; monthIncomplete: boolean }>("/payroll/runs", { year, month })).data,
  updateSlip: async (id: string, body: Record<string, unknown>) => (await apiClient.patch<PayrollSlip>(`/payroll/slips/${id}`, body)).data,
  approveOvertime: async (runId: string, approved: boolean) => (await apiClient.post(`/payroll/runs/${runId}/approve-overtime`, { approved })).data,
  approve: async (runId: string) => (await apiClient.post<{ message: string }>(`/payroll/runs/${runId}/approve`)).data,
  revert: async (runId: string) => (await apiClient.post<{ message: string }>(`/payroll/runs/${runId}/revert`)).data,
  disburse: async (runId: string) => (await apiClient.post<{ message: string }>(`/payroll/runs/${runId}/disburse`)).data,

  /** hidden = company turned payslips off for employees */
  mySlips: async (): Promise<{ hidden: boolean; slips: MySlip[] }> => {
    const d = (await apiClient.get<MySlip[] | { hidden: boolean; slips: MySlip[] }>("/payroll/my-slips")).data;
    return Array.isArray(d) ? { hidden: false, slips: d } : { hidden: Boolean(d?.hidden), slips: d?.slips || [] };
  },
};
