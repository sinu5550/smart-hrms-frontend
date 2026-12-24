"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from "lucide-react";
import { subscribeToasts, dismissToast, type ToastItem, type ToastType } from "@/lib/toast";

const STYLE: Record<ToastType, { icon: React.ElementType; iconClass: string; bar: string }> = {
  success: { icon: CheckCircle2, iconClass: "text-emerald-600", bar: "bg-emerald-500" },
  error: { icon: XCircle, iconClass: "text-rose-600", bar: "bg-rose-500" },
  info: { icon: Info, iconClass: "text-sky-600", bar: "bg-sky-500" },
  warning: { icon: AlertTriangle, iconClass: "text-amber-600", bar: "bg-amber-500" },
};

function ToastCard({ item }: { item: ToastItem }) {
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const remaining = useRef(item.duration);
  const startedAt = useRef(0);

  useEffect(() => {
    const r = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const close = () => {
    setVisible(false);
    setTimeout(() => dismissToast(item.id), 180);
  };

  // Auto-hide; hovering pauses the timer
  useEffect(() => {
    if (paused) return;
    startedAt.current = Date.now();
    const t = setTimeout(() => close(), remaining.current);
    return () => {
      clearTimeout(t);
      remaining.current = Math.max(800, remaining.current - (Date.now() - startedAt.current));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  const s = STYLE[item.type];
  const Icon = s.icon;

  return (
    <div
      role={item.type === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`pointer-events-auto relative w-full sm:w-[360px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg transition-all duration-200 ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
      }`}
    >
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${s.bar}`} />
      <div className="flex items-start gap-2.5 py-3 pl-4 pr-2.5">
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${s.iconClass}`} />
        <p className="flex-1 min-w-0 text-[13px] leading-snug font-medium text-slate-800 break-words">{item.message}</p>
        <button
          type="button"
          onClick={close}
          className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
          aria-label="Dismiss"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => subscribeToasts(setItems), []);
  if (items.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed z-[100] top-3 left-3 right-3 sm:left-auto sm:right-4 sm:top-4 flex flex-col gap-2 items-stretch sm:items-end pointer-events-none print:hidden"
    >
      {items.map((t) => (
        <ToastCard key={t.id} item={t} />
      ))}
    </div>
  );
}
