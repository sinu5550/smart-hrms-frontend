'use client';

// Shared, presentation-only building blocks for a consistent, professional admin UI.
// No data fetching or business logic lives here.

import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

/* ---------- Page header ---------- */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-0.5 text-[13px] text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

/* ---------- Card ---------- */
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-xl border border-slate-200 bg-white shadow-xs", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  icon: Icon,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100", className)}>
      <div className="flex items-center gap-2.5 min-w-0">
        {Icon && (
          <span className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" strokeWidth={1.75} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-slate-900 truncate">{title}</h2>
          {subtitle && <p className="text-[12px] text-slate-500 truncate">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ---------- Stat card ---------- */
const TONES = {
  emerald: { icon: "bg-emerald-50 text-emerald-600", bar: "bg-emerald-500" },
  blue: { icon: "bg-sky-50 text-sky-600", bar: "bg-sky-500" },
  amber: { icon: "bg-amber-50 text-amber-600", bar: "bg-amber-500" },
  rose: { icon: "bg-rose-50 text-rose-600", bar: "bg-rose-500" },
  slate: { icon: "bg-slate-100 text-slate-600", bar: "bg-slate-500" },
  violet: { icon: "bg-violet-50 text-violet-600", bar: "bg-violet-500" },
} as const;
export type Tone = keyof typeof TONES;

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "slate",
  loading,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  loading?: boolean;
}) {
  const t = TONES[tone];
  return (
    <div className="h-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12.5px] font-medium text-slate-500">{label}</p>
        {Icon && (
          <span className={cx("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", t.icon)}>
            <Icon className="w-4 h-4" strokeWidth={1.75} />
          </span>
        )}
      </div>
      {loading ? (
        <div className="mt-2 h-7 w-16 rounded bg-slate-100 animate-pulse" />
      ) : (
        <p className="mt-1 text-[26px] leading-8 font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      )}
      {hint && <p className="mt-1.5 text-[11.5px] text-slate-500 line-clamp-1" title={typeof hint === "string" ? hint : undefined}>{hint}</p>}
    </div>
  );
}

/* ---------- Badge ---------- */
const BADGE = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
  slate: "bg-slate-50 text-slate-600 ring-slate-500/20",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
} as const;

export function Badge({ tone = "slate", dot, className, children }: { tone?: keyof typeof BADGE; dot?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap", BADGE[tone], className)}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

/* ---------- Empty state ---------- */
export function EmptyState({ icon: Icon, title, description }: { icon?: LucideIcon; title: string; description?: string }) {
  return (
    <div className="py-10 px-4 text-center">
      {Icon && (
        <span className="mx-auto mb-3 w-10 h-10 rounded-full bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center">
          <Icon className="w-5 h-5" strokeWidth={1.75} />
        </span>
      )}
      <p className="text-[13px] font-medium text-slate-700">{title}</p>
      {description && <p className="mt-0.5 text-[12px] text-slate-500">{description}</p>}
    </div>
  );
}

/* ---------- Pagination ---------- */
export function usePagination<T>(items: T[], pageSize = 10, resetKey?: unknown) {
  const [page, setPage] = useState(1);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  // Back to page 1 when the filter/search (resetKey) changes
  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  // Keep the page valid when rows disappear (e.g. after live updates)
  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const pageItems = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize]);
  return { page, setPage, pageCount, pageItems, total, pageSize };
}

export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPageChange,
  className,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPageChange: (p: number) => void;
  className?: string;
}) {
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  const pages: Array<number | "…"> = [];
  const push = (p: number | "…") => pages.push(p);
  const window = 1;
  for (let p = 1; p <= pageCount; p++) {
    if (p === 1 || p === pageCount || (p >= page - window && p <= page + window)) push(p);
    else if (pages[pages.length - 1] !== "…") push("…");
  }

  const btn = "h-8 min-w-8 px-2 inline-flex items-center justify-center rounded-md text-[12.5px] font-medium transition-colors";
  return (
    <div className={cx("flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-3 border-t border-slate-100", className)}>
      <p className="text-[12px] text-slate-500">
        Showing <span className="font-medium text-slate-700">{from}</span>–<span className="font-medium text-slate-700">{to}</span> of{" "}
        <span className="font-medium text-slate-700">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className={cx(btn, "border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none")}
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`e${i}`} className="px-1 text-slate-400 text-[12px]">…</span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={cx(btn, p === page ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100")}
              aria-current={p === page ? "page" : undefined}
            >
              {p}
            </button>
          )
        )}
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          className={cx(btn, "border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none")}
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/* ---------- Charts (lightweight SVG, no dependency) ---------- */
export type ChartDatum = { label: string; value: number; color: string };

export function DonutChart({
  data,
  size = 148,
  thickness = 16,
  centerLabel,
  centerValue,
}: {
  data: ChartDatum[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: React.ReactNode;
}) {
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = total > 0 && data.filter((d) => d.value > 0).length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" className="stroke-slate-100" strokeWidth={thickness} />
        {total > 0 &&
          data.map((d) => {
            if (d.value <= 0) return null;
            const len = (d.value / total) * c;
            const el = (
              <circle
                key={d.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={d.color}
                strokeWidth={thickness}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-offset}
                className="transition-[stroke-dasharray] duration-500"
              >
                <title>{`${d.label}: ${d.value}`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {centerValue !== undefined && <span className="text-xl font-semibold tracking-tight text-slate-900 tabular-nums">{centerValue}</span>}
        {centerLabel && <span className="text-[11px] text-slate-500">{centerLabel}</span>}
      </div>
    </div>
  );
}

export function ChartLegend({ data, total }: { data: ChartDatum[]; total?: number }) {
  const sum = total ?? data.reduce((s, d) => s + d.value, 0);
  return (
    <ul className="space-y-2.5 w-full">
      {data.map((d) => (
        <li key={d.label} className="flex items-center justify-between gap-3 text-[13px]">
          <span className="flex items-center gap-2 text-slate-600 min-w-0">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: d.color }} />
            <span className="truncate">{d.label}</span>
          </span>
          <span className="tabular-nums text-slate-900 font-medium">
            {d.value}
            <span className="ml-1.5 text-[11.5px] font-normal text-slate-400">{sum > 0 ? Math.round((d.value / sum) * 100) : 0}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Horizontal progress bars: label, value/total and a bar. */
export function BarList({
  rows,
  emptyText = "No data",
}: {
  rows: Array<{ id: string; label: string; value: number; total: number }>;
  emptyText?: string;
}) {
  if (rows.length === 0) return <p className="py-6 text-center text-[12px] text-slate-400">{emptyText}</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const pct = r.total > 0 ? Math.round((r.value / r.total) * 100) : 0;
        const color = pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-400" : "bg-rose-400";
        return (
          <li key={r.id}>
            <div className="flex items-center justify-between gap-3 text-[12.5px] mb-1.5">
              <span className="text-slate-700 font-medium truncate">{r.label}</span>
              <span className="tabular-nums text-slate-500 shrink-0">
                <span className="text-slate-900 font-medium">{r.value}</span>/{r.total}
                <span className="ml-2 inline-block w-9 text-right text-slate-400">{pct}%</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className={cx("h-full rounded-full transition-[width] duration-500", color)} style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Avatar ---------- */
export function Avatar({
  name,
  src,
  size = 32,
  shape = "circle",
  className,
}: {
  name?: string | null;
  src?: string | null;
  size?: number;
  shape?: "circle" | "rounded";
  /** Overrides the default colours / ring (e.g. "bg-emerald-600 text-white ring-0") */
  className?: string;
}) {
  // Remember which image failed, so a broken link shows initials instead of a broken picture
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initials = (name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const showImg = Boolean(src) && failedSrc !== src;
  return (
    <span
      className={`inline-flex items-center justify-center ${shape === "rounded" ? "rounded-lg" : "rounded-full"} font-semibold overflow-hidden shrink-0 ${
        className ?? "bg-slate-100 text-slate-600 ring-1 ring-slate-200"
      }`}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36) }}
    >
      {showImg ? (
        <img src={src as string} alt={name || ""} className="w-full h-full object-cover" onError={() => setFailedSrc(src as string)} />
      ) : (
        initials
      )}
    </span>
  );
}
