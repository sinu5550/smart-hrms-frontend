import jsPDF from "jspdf";

// Printable Leave Application Form (A4 portrait) following the official
// company "LEAVE APPLICATION FORM" layout: Employee Information, Leave Details,
// Employee Declaration, and "For Office Use" (Dept Head, HR & Admin, Final Approval).

export interface LeaveFormData {
  id: string;
  createdAt: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status?: string;
  deptHeadStatus?: string | null;
  deptHeadNote?: string | null;
  deptHeadActionedAt?: string | null;
  rejectionNote?: string | null;
  leaveDates?: string[] | null;
  handoverNote?: string | null;
  contactDuringLeave?: string | null;
  handoverTo?: { fullName: string; employeeId?: string; designation?: { name?: string } | null } | null;
  leaveType?: { name: string; isPaid?: boolean } | null;
  user?: {
    fullName?: string;
    employeeId?: string;
    phone?: string | null;
    department?: { name?: string } | null;
    designation?: { name?: string } | null;
  } | null;
}

export interface LeaveFormOptions {
  organizationName?: string;
  organizationAddress?: string;
  // Live balance for this leave type (from /leave/balance) used to fill HR section
  balance?: { allowed: number; used: number; remaining: number } | null;
}

const NAVY: [number, number, number] = [28, 47, 69];
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const LINE: [number, number, number] = [148, 163, 184];

const fmt = (d?: string | null) => {
  if (!d) return "";
  const s = String(d).slice(0, 10);
  const [y, m, day] = s.split("-");
  if (!y || !m || !day) return "";
  return `${day} / ${m} / ${y}`;
};

const addDays = (d: string, n: number) => {
  const dt = new Date(String(d).slice(0, 10) + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};

const shortDate = (d: string) => {
  const dt = new Date(String(d).slice(0, 10) + "T00:00:00Z");
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
};

// The form must always be ONE A4 page. It is rendered at full size first; when long text
// (reason / handover) does not fit, it is re-rendered with progressively smaller text and
// tighter rows until everything fits. Text is never cut unless it is extremely long.
export function generateLeaveApplicationPdf(item: LeaveFormData, opts: LeaveFormOptions = {}) {
  const scales = [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.65, 0.6];
  let result = renderLeaveForm(item, opts, scales[0], false);
  for (const k of scales.slice(1)) {
    if (result.fits) break;
    result = renderLeaveForm(item, opts, k, false);
  }
  if (!result.fits) result = renderLeaveForm(item, opts, scales[scales.length - 1], true);

  const safe = (item.user?.employeeId || "employee").replace(/[^a-zA-Z0-9_-]/g, "_");
  result.doc.save(`Leave_Application_${safe}_${String(item.startDate).slice(0, 10)}.pdf`);
}

function renderLeaveForm(item: LeaveFormData, opts: LeaveFormOptions, k: number, clampText: boolean) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const L = 14;
  const R = 196;
  const W = R - L;
  const MID = L + W / 2;
  const ROW = 6.8 * Math.max(k, 0.82); // fixed rows shrink a little
  const GAP = 3 * k;
  const VF = Math.max(5.5, 8.5 * k); // value / free-text font size
  const LINE_H = VF * 1.2 * 0.3528; // mm per line at lineHeightFactor 1.2
  const PAGE_BOTTOM = 288;
  let y = 14 * Math.max(k, 0.8);

  const setText = (size: number, style: "normal" | "bold" | "italic" = "normal", color = INK) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };

  // Single page: nothing is moved to a new page (overflow is detected and re-rendered smaller)
  const ensureSpace = (_h: number) => {};

  const sectionBar = (title: string, right?: string) => {
    ensureSpace(6.2 + ROW);
    doc.setFillColor(...NAVY);
    doc.rect(L, y, W, 6.2, "F");
    setText(8.5, "bold", [255, 255, 255]);
    doc.text(title, L + 2.5, y + 4.3);
    if (right) doc.text(right, R - 2.5, y + 4.3, { align: "right" });
    y += 6.2;
  };

  const subBar = (title: string, right?: string) => {
    ensureSpace(5.8 + ROW);
    doc.setFillColor(226, 232, 240);
    doc.rect(L, y, W, 5.8, "F");
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.rect(L, y, W, 5.8);
    setText(8, "bold");
    doc.text(title, L + 2.5, y + 4);
    if (right) {
      drawChecks(right.split("|"), R - 62, y + 4);
    }
    y += 5.8;
  };

  // Wrapped value lines for a "Label: value" cell (full text, never clipped)
  const fieldLines = (width: number, label: string, value?: string | number | null): string[] => {
    const v = value === undefined || value === null || value === "" ? "" : String(value).trim();
    if (!v) return [];
    setText(8, "bold");
    const lw = doc.getTextWidth(label) + 1.5;
    setText(VF, "normal");
    return doc.splitTextToSize(v, Math.max(20, width - lw - 5));
  };

  // Label: value with dotted placeholder when blank
  const field = (x: number, width: number, label: string, value?: string | number | null) => {
    const base = y + ROW * 0.68;
    setText(8, "bold");
    doc.text(label, x + 2.5, base);
    const lw = doc.getTextWidth(label) + 1.5;
    const vx = x + 2.5 + lw;
    const lines = fieldLines(width, label, value);
    if (lines.length) {
      setText(VF, "normal");
      doc.text(lines, vx, base, { lineHeightFactor: 1.2 });
    } else {
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.15);
      doc.line(vx, base + 0.6, x + width - 3, base + 0.6);
    }
  };

  // Row grows with its longest wrapped value so nothing is cut off
  const row = (cells: Array<[string, string | number | null | undefined]>, minH = ROW) => {
    const cw = cells.length === 2 ? W / 2 : W;
    const maxLines = Math.max(1, ...cells.map(([label, val]) => fieldLines(cw, label, val).length));
    const h = Math.max(minH, 2.6 + maxLines * LINE_H);
    ensureSpace(h);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.rect(L, y, W, h);
    if (cells.length === 2) doc.line(MID, y, MID, y + h);
    cells.forEach(([label, val], i) => field(L + i * cw, cw, label, val));
    y += h;
  };

  // Multi-line text box (reason / handover): prints the FULL text, continuing on the next page if needed
  const textBox = (label: string, value: string | null | undefined, minLines: number) => {
    const text = (value || "").replace(/\r\n/g, "\n").trim();
    setText(VF, "normal");
    let lines: string[] = text ? doc.splitTextToSize(text, W - 6) : [];
    // Last-resort only (extremely long text even at the smallest size): keep the page to one sheet
    if (clampText && lines.length > 14) {
      lines = lines.slice(0, 14);
      lines[13] = `${lines[13]} ...`;
    }
    const head = 5 * Math.max(k, 0.8);
    const blankLines = Math.max(minLines, 1);
    const h = head + Math.max(blankLines, lines.length) * LINE_H + 1.8;

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.rect(L, y, W, h);
    setText(8, "bold");
    doc.text(label, L + 2.5, y + head - 0.8);
    if (lines.length) {
      setText(VF, "normal");
      doc.text(lines, L + 2.5, y + head + LINE_H * 0.85, { lineHeightFactor: 1.2 });
    } else {
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.15);
      for (let i = 0; i < blankLines; i++) {
        const ly = y + head + (i + 1) * LINE_H;
        doc.line(L + 2.5, ly, R - 2.5, ly);
      }
    }
    y += h;
  };

  function drawChecks(items: string[], x: number, baseY: number) {
    let cx = x;
    items.forEach((raw) => {
      const checked = raw.startsWith("*");
      const label = checked ? raw.slice(1) : raw;
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.25);
      doc.rect(cx, baseY - 2.8, 3, 3);
      if (checked) {
        doc.setLineWidth(0.5);
        doc.line(cx + 0.5, baseY - 1.3, cx + 1.3, baseY - 0.4);
        doc.line(cx + 1.3, baseY - 0.4, cx + 2.6, baseY - 2.4);
      }
      setText(8, checked ? "bold" : "normal");
      doc.text(label, cx + 4.2, baseY);
      cx += 4.2 + doc.getTextWidth(label) + 4;
    });
  }

  // ---------- Header ----------
  const org = (opts.organizationName || "COMPANY").toUpperCase();
  setText(15, "bold", NAVY);
  doc.text(org, 105, y + 2, { align: "center" });
  y += 6;
  if (opts.organizationAddress) {
    setText(8, "normal", MUTED);
    doc.text(opts.organizationAddress, 105, y, { align: "center" });
    y += 4.5;
  }
  setText(11.5, "bold", INK);
  doc.text("LEAVE APPLICATION FORM", 105, y + 2, { align: "center" });
  y += 4;
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(L, y, R, y);
  y += 1.5;
  setText(7.5, "normal", MUTED);
  doc.text(`Ref: LEV-${item.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`, L, y + 3);
  if (item.status) doc.text(`Status: ${item.status}`, R, y + 3, { align: "right" });
  y += 5.5;

  // ---------- Employee Information ----------
  sectionBar("EMPLOYEE INFORMATION");
  row([
    ["Employee Name:", item.user?.fullName],
    ["Employee ID:", item.user?.employeeId],
  ]);
  row([
    ["Department:", item.user?.department?.name],
    ["Designation:", item.user?.designation?.name],
  ]);
  row([
    ["Date of Application:", fmt(item.createdAt)],
    ["Contact No:", item.user?.phone || ""],
  ]);
  y += GAP;

  // ---------- Leave Details ----------
  sectionBar("LEAVE DETAILS");
  const t = (item.leaveType?.name || "").toUpperCase();
  const mark = (cond: boolean, label: string) => (cond ? `*${label}` : label);
  {
    const h = ROW + 0.4;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.rect(L, y, W, h);
    setText(8, "bold");
    doc.text("Leave Type:", L + 2.5, y + h * 0.66);
    drawChecks(
      [
        mark(t === "CASUAL", "Casual"),
        mark(t === "SICK", "Sick"),
        mark(t === "ANNUAL", "Earned/Annual"),
        mark(t === "MATERNITY", "Maternity"),
        mark(t === "PATERNITY", "Paternity"),
        mark(t === "UNPAID", "Unpaid"),
        mark(!["CASUAL", "SICK", "ANNUAL", "MATERNITY", "PATERNITY", "UNPAID"].includes(t) && !!t, "Other"),
      ],
      L + 22,
      y + 4.6
    );
    y += h;
  }

  const specificDates = Array.isArray(item.leaveDates) && item.leaveDates.length > 0 ? item.leaveDates : null;
  row([
    ["Leave From:", fmt(item.startDate)],
    ["To:", fmt(item.endDate)],
  ]);
  row([
    ["Total Leave Days:", `${item.totalDays} day${Number(item.totalDays) === 1 ? "" : "s"}`],
    ["Expected Resumption:", fmt(addDays(item.endDate, 1))],
  ]);
  if (specificDates) {
    textBox(
      `Specific Leave Dates (${specificDates.length}):`,
      specificDates.map(shortDate).join(",  "),
      1
    );
  }
  textBox("Reason for Leave:", item.reason, 2);
  const handoverText = [
    item.handoverTo ? `Handed over to: ${item.handoverTo.fullName}${item.handoverTo.employeeId ? ` (${item.handoverTo.employeeId})` : ""}` : "",
    item.handoverNote || "",
  ]
    .filter(Boolean)
    .join("\n");
  textBox("Work Handover / Backup Arrangements:", handoverText, 2);
  row([["Contact During Leave:", item.contactDuringLeave || ""]]);
  y += GAP;

  // ---------- Declaration ----------
  sectionBar("EMPLOYEE DECLARATION");
  setText(8, "italic", [51, 65, 85]);
  const decl = doc.splitTextToSize(
    "I confirm that the information provided above is accurate. I will ensure that my assigned responsibilities are properly handed over before my leave, where applicable.",
    W - 5
  );
  const declH = 3.6 * Math.max(k, 0.85);
  doc.text(decl, L + 2.5, y + declH);
  y += declH * decl.length + 1.5;
  row([
    ["Employee Signature:", ""],
    ["Date:", ""],
  ]);
  y += GAP;

  // ---------- Office Use ----------
  sectionBar("FOR OFFICE USE");
  const dh = (item.deptHeadStatus || "").toUpperCase();
  subBar("Department Head / Line Manager", `${mark(dh === "APPROVED", "Approved")}|${mark(dh === "REJECTED", "Not Approved")}`);
  row([["Comments:", item.deptHeadNote || ""]]);
  row([
    ["Name:", ""],
    ["Signature:", ""],
  ]);
  row([["Date:", item.deptHeadActionedAt ? fmt(item.deptHeadActionedAt) : ""]]);

  subBar("HR & ADMIN");
  const bal = opts.balance;
  const days = Number(item.totalDays) || 0;
  const isApproved = (item.status || "").toUpperCase() === "APPROVED";
  const before = bal ? (isApproved ? bal.remaining + days : bal.remaining) : null;
  const after = bal && before !== null ? Math.max(0, before - days) : null;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  row([
    ["Leave Balance Before:", before !== null ? `${r2(before)} day(s)` : ""],
    ["Leave Days Approved:", isApproved ? `${days} day(s)` : ""],
  ]);
  row([
    ["Leave Balance After:", isApproved && after !== null ? `${r2(after)} day(s)` : ""],
    ["Paid / Unpaid:", item.leaveType ? (item.leaveType.isPaid === false ? "Unpaid" : "Paid") : ""],
  ]);
  row([["HR Remarks:", item.rejectionNote || ""]]);
  row([
    ["HR Representative:", ""],
    ["Signature:", ""],
  ]);
  row([["Date:", ""]]);

  const fin = (item.status || "").toUpperCase();
  subBar("FINAL APPROVAL (IF REQUIRED)", `${mark(fin === "APPROVED", "Approved")}|${mark(fin === "REJECTED", "Not Approved")}`);
  row([["Name / Designation:", ""]]);
  row([
    ["Signature:", ""],
    ["Date:", ""],
  ]);

  // ---------- Note ----------
  y += GAP;
  setText(7.2, "italic", MUTED);
  const note = doc.splitTextToSize(
    "Note: Leave approval is subject to company policy and applicable labour laws. Submission of this form does not mean the leave has been approved.",
    W
  );
  doc.text(note, L, y + 2.5);
  y += 2.5 + 3 * note.length;

  setText(6.5, "normal", [148, 163, 184]);
  doc.text(`Generated ${new Date().toLocaleString("en-GB")}`, R, 292, { align: "right" });

  return { doc, fits: y <= PAGE_BOTTOM };
}
