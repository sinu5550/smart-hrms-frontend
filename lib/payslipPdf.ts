import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { MONTHS, categoryLabel, type SlipBreakdown } from "@/services/payroll.service";

const NAVY: [number, number, number] = [28, 47, 69];
const fmt = (v: unknown) => Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface PayslipPdfInput {
  organizationName: string;
  organizationAddress?: string | null;
  year: number;
  month: number;
  status: string;
  employee: { fullName: string; employeeId: string; department?: string | null; designation?: string | null };
  netPayable: number;
  /** Full breakdown (admin). When omitted only the parts given below are printed (employee view). */
  breakdown?: SlipBreakdown | null;
  earnings?: Array<[string, number]>;
  deductions?: Array<[string, number]>;
  attendance?: Array<[string, string | number]>;
}

// Builds earnings / deductions / attendance rows from a full breakdown
export function rowsFromBreakdown(b: SlipBreakdown) {
  const n = b.numbers;
  const earnings: Array<[string, number]> = [
    [b.joinedThisMonth ? `Gross salary (${b.earnedDays ?? b.attendance.eligibleCalendarDays}/${b.earnedOf ?? b.attendance.calendarDays} days)` : "Gross salary", n.earnedGross],
  ];
  if (n.otAmount) earnings.push([`Overtime (${(b.used.otMinutes / 60).toFixed(2)} h)`, n.otAmount]);
  if (n.offDayAllowance) earnings.push([`Off-day / holiday duty (${b.used.offDayDutyDays} d)`, n.offDayAllowance]);
  b.adjustments.filter((a) => a.kind === "EARNING").forEach((a) => earnings.push([a.title || categoryLabel(a.category), a.amount]));

  const deductions: Array<[string, number]> = [];
  if (n.absentDeduction) deductions.push([`Absent (${b.used.absentDays} d)`, n.absentDeduction]);
  if (n.unpaidLeaveDeduction) deductions.push([`Unpaid leave (${b.used.unpaidLeaveDays} d)`, n.unpaidLeaveDeduction]);
  if (n.lateDeduction) deductions.push([`Late (${b.used.lateDeductionDays} d for ${b.used.payrollLateDays} late)`, n.lateDeduction]);
  if (n.loanDeduction) deductions.push(["Loan installment", n.loanDeduction]);
  if (n.pfDeduction) deductions.push(["Provident fund", n.pfDeduction]);
  if (n.taxDeduction) deductions.push(["Income tax", n.taxDeduction]);
  b.adjustments.filter((a) => a.kind === "DEDUCTION").forEach((a) => deductions.push([a.title || categoryLabel(a.category), a.amount]));

  const a = b.attendance;
  const attendance: Array<[string, string | number]> = [
    ["Working days", a.workingDaysInMonth],
    ["Present", a.presentDays],
    ["Absent", b.used.absentDays],
    ["Leave (paid / unpaid)", `${a.paidLeaveDays} / ${b.used.unpaidLeaveDays}`],
    ["Late (salary rule)", b.used.payrollLateDays],
    ["Overtime hours", (b.used.otMinutes / 60).toFixed(2)],
  ];
  return { earnings, deductions, attendance };
}

function drawPayslip(doc: jsPDF, p: PayslipPdfInput) {
  const L = 14;
  const R = 196;
  let y = 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...NAVY);
  doc.text(p.organizationName.toUpperCase(), 105, y, { align: "center" });
  if (p.organizationAddress) {
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(p.organizationAddress, 105, y, { align: "center" });
  }
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`PAYSLIP — ${MONTHS[p.month - 1]} ${p.year}`, 105, y, { align: "center" });
  y += 3;
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.line(L, y, R, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 1.8 },
    body: [
      ["Employee", p.employee.fullName, "Employee ID", p.employee.employeeId],
      ["Department", p.employee.department || "-", "Designation", p.employee.designation || "-"],
      ["Status", p.status, "Payment", p.breakdown?.structure?.paymentMode || "-"],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 28 }, 2: { fontStyle: "bold", cellWidth: 28 } },
    margin: { left: L, right: 210 - R },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;

  const rows = p.breakdown ? rowsFromBreakdown(p.breakdown) : { earnings: p.earnings || [], deductions: p.deductions || [], attendance: p.attendance || [] };
  const max = Math.max(rows.earnings.length, rows.deductions.length);
  if (max > 0) {
    const body: string[][] = [];
    for (let i = 0; i < max; i++) {
      const e = rows.earnings[i];
      const d = rows.deductions[i];
      body.push([e ? e[0] : "", e ? fmt(e[1]) : "", d ? d[0] : "", d ? fmt(d[1]) : ""]);
    }
    const te = rows.earnings.reduce((s, x) => s + Number(x[1] || 0), 0);
    const td = rows.deductions.reduce((s, x) => s + Number(x[1] || 0), 0);
    body.push(["Total earnings", fmt(te), "Total deductions", fmt(td)]);
    autoTable(doc, {
      startY: y,
      theme: "grid",
      head: [["Earnings", "Amount (BDT)", "Deductions", "Amount (BDT)"]],
      headStyles: { fillColor: NAVY, fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 1.8 },
      columnStyles: { 1: { halign: "right", cellWidth: 30 }, 3: { halign: "right", cellWidth: 30 } },
      body,
      didParseCell: (d) => {
        if (d.section === "body" && d.row.index === body.length - 1) d.cell.styles.fontStyle = "bold";
      },
      margin: { left: L, right: 210 - R },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  }

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.rect(L, y, R - L, 10, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(6, 95, 70);
  doc.text("NET PAYABLE", L + 3, y + 6.6);
  doc.text(`BDT ${fmt(p.netPayable)}`, R - 3, y + 6.6, { align: "right" });
  y += 15;

  if (rows.attendance.length) {
    autoTable(doc, {
      startY: y,
      theme: "grid",
      head: [rows.attendance.map((a) => a[0])],
      headStyles: { fillColor: [226, 232, 240], textColor: [30, 41, 59], fontSize: 7.5 },
      styles: { fontSize: 8, halign: "center", cellPadding: 1.6 },
      body: [rows.attendance.map((a) => String(a[1]))],
      margin: { left: L, right: 210 - R },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  }

  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("This is a system generated payslip.", L, y + 4);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(30, 41, 59);
  doc.line(L, y + 22, L + 50, y + 22);
  doc.line(R - 50, y + 22, R, y + 22);
  doc.text("Employee signature", L, y + 26);
  doc.text("Authorized signature", R, y + 26, { align: "right" });
}

export function downloadPayslipPdf(p: PayslipPdfInput) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  drawPayslip(doc, p);
  doc.save(`Payslip_${p.employee.employeeId}_${p.year}-${String(p.month).padStart(2, "0")}.pdf`);
}

export function downloadAllPayslipsPdf(list: PayslipPdfInput[], fileName: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  list.forEach((p, i) => {
    if (i > 0) doc.addPage();
    drawPayslip(doc, p);
  });
  doc.save(fileName);
}
