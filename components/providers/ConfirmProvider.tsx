"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

// App-wide confirmation dialog: `const confirm = useConfirm(); if (!(await confirm({...}))) return;`
// Used before any action that is hard to undo (cancel, approve, reject, delete, disburse...).

export type ConfirmTone = "danger" | "success" | "warning" | "info";

export interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: ConfirmTone;
  /** Show an optional note box (used with useConfirmWithNote) */
  note?: { label?: string; placeholder?: string; maxLength?: number; required?: boolean };
}

export interface ConfirmResult {
  ok: boolean;
  note: string;
}

type Pending = ConfirmOptions & { resolve: (r: ConfirmResult) => void };

const ConfirmContext = createContext<((o: ConfirmOptions) => Promise<ConfirmResult>) | null>(null);

const TONES: Record<ConfirmTone, { icon: React.ElementType; iconCls: string; btnCls: string }> = {
  danger: { icon: AlertTriangle, iconCls: "bg-rose-50 text-rose-600", btnCls: "bg-rose-600 hover:bg-rose-700" },
  warning: { icon: AlertTriangle, iconCls: "bg-amber-50 text-amber-600", btnCls: "bg-amber-600 hover:bg-amber-700" },
  success: { icon: CheckCircle2, iconCls: "bg-emerald-50 text-emerald-600", btnCls: "bg-emerald-600 hover:bg-emerald-700" },
  info: { icon: Info, iconCls: "bg-navy-50 text-navy-700", btnCls: "bg-navy-700 hover:bg-navy-800" },
};

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState("");
  const confirmBtn = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const confirm = useCallback(
    (o: ConfirmOptions) =>
      new Promise<ConfirmResult>((resolve) => {
        setNote("");
        setPending({ ...o, resolve });
      }),
    []
  );

  const close = useCallback(
    (ok: boolean) => {
      pending?.resolve({ ok, note: ok ? note.trim() : "" });
      setPending(null);
    },
    [pending, note]
  );

  useEffect(() => {
    if (!pending) return;
    if (pending.note) noteRef.current?.focus();
    else confirmBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, close]);

  const tone = TONES[pending?.tone || "danger"];
  const Icon = tone.icon;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <div
          className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close(false);
          }}
        >
          <div role="alertdialog" aria-modal="true" className="w-full max-w-sm bg-white rounded-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 flex items-start gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${tone.iconCls}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-slate-900">{pending.title}</h3>
                {pending.message && <div className="mt-1 text-xs text-slate-600 leading-relaxed">{pending.message}</div>}
                {pending.note && (
                  <div className="mt-3">
                    <label className="text-[11px] font-semibold text-slate-700">{pending.note.label || "Note (optional)"}</label>
                    <textarea
                      ref={noteRef}
                      value={note}
                      maxLength={pending.note.maxLength || 300}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={pending.note.placeholder}
                      rows={2}
                      className="mt-1 w-full px-2 py-1.5 rounded-md border border-slate-200 text-xs resize-none focus:outline-none focus:border-slate-400"
                    />
                  </div>
                )}
              </div>
              <button onClick={() => close(false)} className="p-1 -mt-1 -mr-1 text-slate-400 hover:text-slate-700" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex gap-2 justify-end">
              <button
                onClick={() => close(false)}
                className="px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {pending.cancelText || "No, go back"}
              </button>
              <button
                ref={confirmBtn}
                disabled={Boolean(pending.note?.required && !note.trim())}
                onClick={() => close(true)}
                className={`px-4 py-2 rounded-md text-xs font-bold text-white disabled:opacity-50 ${tone.btnCls}`}
              >
                {pending.confirmText || "Yes, continue"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

/** Returns true when the user confirms */
export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  return useCallback(
    async (o: ConfirmOptions) => {
      // Fallback keeps pages working even if rendered outside the provider
      if (!ctx) return window.confirm(o.title);
      return (await ctx(o)).ok;
    },
    [ctx]
  );
}

/** Same dialog with a note box: resolves { ok, note } */
export function useConfirmWithNote() {
  const ctx = useContext(ConfirmContext);
  return useCallback(
    async (o: ConfirmOptions): Promise<ConfirmResult> => {
      if (!ctx) {
        const input = window.prompt(o.title, "");
        return { ok: input !== null, note: (input || "").trim() };
      }
      return ctx({ note: {}, ...o });
    },
    [ctx]
  );
}
